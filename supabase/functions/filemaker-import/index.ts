import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// FileMaker (ISOWISE) migration, step 1: reads the hospital's FileMaker tables
// through the FileMaker Server OData API into the fm_stage_* tables, as they are.
// Called by pg_cron (private.filemaker_import_dispatch) with the scheduler secret,
// never by a browser. Tasks:
//   probe   check the connection; for each table its record count and field names;
//   pull    read the next pages, smallest tables first, for about two minutes;
//   files   read the container (file) fields listed in fm_stage_file_sources into
//           the private bucket filemaker-staging and fm_stage_files;
//   files_attach  copy staged files whose record is in Limoxis into attachments;
//   files_photos  copy the staged People photos of employees linked in fm_stage_links
//           to <org>/employee_photo/<employee>/fm-<record>.<ext> in attachments and
//           mark them in fm_stage_files; employees.photo_path is set afterwards.
//   repetitions  for one table, the repetitions 1..count of given repeating fields
//           (OData returns only the first one): how $metadata declares them, which
//           $select form the server accepts, and, with store, every record's
//           repetitions kept in fm_stage_records.data.repetitions.
//           A server that names no repetition in $select still answers a field by
//           its path, record by record (form «property»).
// The FileMaker account is read-only and its password lives only in the
// function's secrets (FM_HOST, FM_DATABASE, FM_USER, FM_PASSWORD).

const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}})
const BUDGET_MS=110000
const MAX_TEXT=200000
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Admin=any

function source(){
  const host=Deno.env.get('FM_HOST'),database=Deno.env.get('FM_DATABASE'),user=Deno.env.get('FM_USER'),password=Deno.env.get('FM_PASSWORD')
  if(!host||!database||!user||!password)throw new Error('FILEMAKER_NOT_CONFIGURED')
  return {base:`https://${host}/fmi/odata/v4/${encodeURIComponent(database)}`,auth:'Basic '+btoa(unescape(encodeURIComponent(`${user}:${password}`)))}
}

async function odata(path:string,extra:Record<string,string>={}){
  const {base,auth}=source()
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),60000)
  try{
    const response=await fetch(`${base}${path}`,{signal:controller.signal,headers:{...extra,authorization:auth,accept:'application/json'}})
    const text=await response.text()
    if(!response.ok)throw new Error(`HTTP ${response.status}: ${text.slice(0,200)}`)
    return text
  }finally{clearTimeout(timer)}
}
const entity=(name:string)=>'/'+encodeURIComponent(name)

// FileMaker keeps some passwords as plain text (People, Departments): they are never copied.
const SECRET_FIELD=/pass|κωδικ.*(πρόσβ|προσβ|εισόδ|εισοδ)|pin\b/i
// A container (file) or a huge text is not kept in the staging copy: only its size.
function clean(row:Record<string,unknown>){
  const out:Record<string,unknown>={}
  for(const [key,value] of Object.entries(row)){
    if(key.startsWith('@'))continue
    if(SECRET_FIELD.test(key)){out[key]={omitted:true,reason:'password'};continue}
    // The database refuses a NUL character or half of a broken character pair inside a
    // text: FileMaker containers sometimes carry them.
    const text=typeof value==='string'?value.replace(/\u0000/g,'').replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g,'\uFFFD'):value
    out[key]=typeof text==='string'&&text.length>MAX_TEXT?{omitted:true,length:text.length}:text
  }
  return out
}
// FileMaker's own record id when OData gives it, else the record's place in the table
// (an ID field of the table itself is not trusted to be unique).
const idOf=(row:Record<string,unknown>,fallback:number)=>String(row.ROWID??fallback)

// FileMaker's record id (ROWID) is only returned when asked for by name, with the fields;
// a field name with spaces or other characters goes in double quotes.
const quoted=(name:string)=>(/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)?name:`"${name.replace(/"/g,'""')}"`)
const selectOf=(names:string[]|null)=>names?.length?`&$select=${['ROWID','ROWMODID',...names.filter(name=>name!=='ROWID'&&name!=='ROWMODID')].map(name=>encodeURIComponent(quoted(name))).join(',')}`:''

async function probe(admin:Admin){
  await odata('')
  const {data:tables,error}=await admin.from('fm_stage_tables').select('base_table,occurrence').order('expected')
  if(error)throw error
  let ok=0,failed=0
  for(const table of tables||[]){
    try{
      const count=Number((await odata(`${entity(table.occurrence)}/$count`)).trim())
      const first=JSON.parse(await odata(`${entity(table.occurrence)}?$top=1`))
      const names=Object.keys(first.value?.[0]||{}).filter(key=>!key.startsWith('@'))
      await admin.from('fm_stage_tables').update({remote_count:Number.isFinite(count)?count:null,field_names:names,last_error:null,updated_at:new Date().toISOString()}).eq('base_table',table.base_table)
      ok++
    }catch(error){
      await admin.from('fm_stage_tables').update({last_error:String((error as Error)?.message||error).slice(0,300),updated_at:new Date().toISOString()}).eq('base_table',table.base_table)
      failed++
    }
  }
  // Whether this server returns ROWID: tried on the smallest table that answered.
  const {data:small}=await admin.from('fm_stage_tables').select('occurrence,field_names').not('field_names','is',null).order('expected').limit(1).maybeSingle()
  let rowid=false
  if(small){
    try{rowid=JSON.parse(await odata(`${entity(small.occurrence)}?$top=1${selectOf(small.field_names)}`)).value?.[0]?.ROWID!=null}catch{rowid=false}
  }
  await admin.from('fm_stage_settings').update({rowid}).eq('id',true)
  return {tables:ok,failed,rowid}
}

// Which ways of asking for ROWID this server accepts: key names and errors only, no values.
async function rowidCheck(admin:Admin){
  const {data:small}=await admin.from('fm_stage_tables').select('occurrence,field_names').not('field_names','is',null).order('expected').limit(1).maybeSingle()
  if(!small)return {rowidCheck:'no table'}
  const tries:Record<string,string>={only:'&$select=ROWID',both:'&$select=ROWID,ROWMODID',quoted:"&$select=%22ROWID%22",fields:selectOf(small.field_names),first:`&$select=ROWID,${encodeURIComponent(small.field_names?.[0]||'')}`}
  const out:Record<string,unknown>={table:small.occurrence}
  for(const [name,query] of Object.entries(tries)){
    try{out[name]=Object.keys(JSON.parse(await odata(`${entity(small.occurrence)}?$top=1${query}`)).value?.[0]||{}).slice(0,5)}catch(error){out[name]=String((error as Error)?.message||error).slice(0,200)}
  }
  return {rowidCheck:out}
}

// Whether this server hands out container (file) fields: for one small table, what a
// record carries in its container field and what the field's $value answers. Sizes,
// types and errors only, never the content.
async function filesProbe(){
  const {base,auth}=source()
  const out:Record<string,unknown>={}
  for(const [table,field] of [['ANNOUNCESMENTS','ANNOUNCEMENT ATTACH'],['Forms','Attachement']]){
    const r:Record<string,unknown>={}
    try{
      const page=JSON.parse(await odata(`${entity(table)}?$top=5${selectOf([field])}`))
      const rows=(page.value||[]) as Record<string,unknown>[]
      r.rows=rows.map(row=>({rowid:row.ROWID,kind:typeof row[field],length:typeof row[field]==='string'?(row[field] as string).length:null,start:typeof row[field]==='string'?(row[field] as string).slice(0,12):null}))
      const id=rows.find(row=>row[field])?.ROWID??rows[0]?.ROWID
      if(id!=null){
        const response=await fetch(`${base}${entity(table)}(${id})/${encodeURIComponent(quoted(field))}/$value`,{headers:{authorization:auth}})
        const bytes=new Uint8Array(await response.arrayBuffer())
        r.value={status:response.status,type:response.headers.get('content-type'),disposition:response.headers.get('content-disposition'),bytes:bytes.length}
      }
    }catch(error){r.error=String((error as Error)?.message||error).slice(0,200)}
    out[table]=r
  }
  return {filesProbe:out}
}

// Container (file) fields, step 4 of the migration. OData hands a container's content
// inline as base64 when the field is asked for by name; FileMaker gives no file name,
// so the type is read from the first bytes and the name from the record's title.
// Files go to the private bucket filemaker-staging (service role only) and are listed
// in fm_stage_files; one record's identical files (same sha256) are kept once.
const STAGING_BUCKET='filemaker-staging'
const latin=(bytes:Uint8Array,from=0,to=bytes.length)=>{let text='';for(let i=from;i<Math.min(to,bytes.length);i+=8192)text+=String.fromCharCode(...bytes.subarray(i,Math.min(i+8192,to,bytes.length)));return text}
function fileType(bytes:Uint8Array):{ext:string,mime:string}{
  const head=latin(bytes,0,16),hex=[...bytes.subarray(0,4)].map(b=>b.toString(16).padStart(2,'0')).join('')
  if(head.startsWith('%PDF'))return {ext:'pdf',mime:'application/pdf'}
  if(hex.startsWith('ffd8ff'))return {ext:'jpg',mime:'image/jpeg'}
  if(hex==='89504e47')return {ext:'png',mime:'image/png'}
  if(head.startsWith('GIF8'))return {ext:'gif',mime:'image/gif'}
  if(head.startsWith('BM'))return {ext:'bmp',mime:'image/bmp'}
  if(hex==='49492a00'||hex==='4d4d002a')return {ext:'tif',mime:'image/tiff'}
  if(head.startsWith('RIFF')&&head.slice(8,12)==='WEBP')return {ext:'webp',mime:'image/webp'}
  if(head.slice(4,8)==='ftyp'){const brand=head.slice(8,12);return /hei|mif1/.test(brand)?{ext:'heic',mime:'image/heic'}:brand==='qt  '?{ext:'mov',mime:'video/quicktime'}:{ext:'mp4',mime:'video/mp4'}}
  if(head.startsWith('{\\rtf'))return {ext:'rtf',mime:'application/rtf'}
  if(head.startsWith('ID3')||hex.startsWith('fffb'))return {ext:'mp3',mime:'audio/mpeg'}
  if(hex==='504b0304'){
    // Office files are zip archives: their part names are plain text in the archive.
    const names=latin(bytes,0,Math.min(bytes.length,4*1024*1024))
    if(names.includes('word/'))return {ext:'docx',mime:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}
    if(names.includes('xl/'))return {ext:'xlsx',mime:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}
    if(names.includes('ppt/'))return {ext:'pptx',mime:'application/vnd.openxmlformats-officedocument.presentationml.presentation'}
    if(names.includes('[Content_Types].xml'))return {ext:'docx',mime:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}
    return {ext:'zip',mime:'application/zip'}
  }
  if(hex==='d0cf11e0'){
    // Old Office files: the stream names are UTF-16 inside the file.
    const text=latin(bytes).replace(/\u0000/g,'')
    if(text.includes('WordDocument'))return {ext:'doc',mime:'application/msword'}
    if(text.includes('Workbook')||text.includes('Book'))return {ext:'xls',mime:'application/vnd.ms-excel'}
    if(text.includes('PowerPoint Document'))return {ext:'ppt',mime:'application/vnd.ms-powerpoint'}
    if(text.includes('__substg1.0_'))return {ext:'msg',mime:'application/vnd.ms-outlook'}
    return {ext:'bin',mime:'application/octet-stream'}
  }
  const sample=latin(bytes,0,512)
  if(sample.length&&!/[\u0000-\u0008\u000e-\u001f]/.test(sample))return {ext:'txt',mime:'text/plain'}
  return {ext:'bin',mime:'application/octet-stream'}
}
const slug=(text:string)=>text.replace(/[^A-Za-z0-9._-]+/g,'_').replace(/^_+|_+$/g,'')
const fileTitle=(text:unknown)=>typeof text==='string'?text.replace(/[\u0000-\u001f\\/:*?"<>|]+/g,' ').replace(/\s+/g,' ').trim().slice(0,120):''
// A large file does not fit in memory several times over (response text, parsed JSON,
// decoded copy), so the response is kept as bytes: each container value is cut out of
// it by position and decoded from there, and only the rest is parsed as JSON.
const B64=new Int16Array(128).fill(-1)
'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'.split('').forEach((c,i)=>{B64[c.charCodeAt(0)]=i})
function decodeRange(bytes:Uint8Array,from:number,to:number){
  const out=new Uint8Array(Math.floor((to-from)*3/4)+3)
  let size=0,acc=0,bits=0
  for(let i=from;i<to;i++){
    let c=bytes[i]
    // JSON escapes inside the value: a line break is skipped, an escaped slash kept.
    if(c===92){i++;c=bytes[i];if(c!==47)continue}
    const v=c<128?B64[c]:-1
    if(v<0){if(c===61)break;if(c===32||c===9||c===10||c===13)continue;return null}
    acc=(acc<<6)|v;bits+=6
    if(bits>=8){bits-=8;out[size++]=(acc>>bits)&255}
  }
  return size?out.subarray(0,size):null
}
function cutValues(bytes:Uint8Array,field:string){
  const key=new TextEncoder().encode(JSON.stringify(field)+':')
  const ranges:[number,number][]=[],parts:Uint8Array[]=[]
  let last=0
  // indexOf runs natively and jumps over a whole base64 value (it holds no quote).
  for(let i=bytes.indexOf(34);i>=0&&i<=bytes.length-key.length;i=bytes.indexOf(34,i+1)){
    let k=1
    while(k<key.length&&bytes[i+k]===key[k])k++
    if(k<key.length)continue
    let start=i+key.length
    while(bytes[start]===32)start++
    if(bytes[start]!==34)continue
    let end=bytes.indexOf(34,start+1)
    while(end>0&&bytes[end-1]===92)end=bytes.indexOf(34,end+1)
    if(end<0)throw new Error('BAD_RESPONSE')
    parts.push(bytes.subarray(last,start),new TextEncoder().encode(JSON.stringify(`#${ranges.length}`)))
    ranges.push([start+1,end])
    last=end+1;i=end
  }
  parts.push(bytes.subarray(last))
  const rest=new Uint8Array(parts.reduce((n,part)=>n+part.length,0))
  let at=0
  for(const part of parts){rest.set(part,at);at+=part.length}
  return {ranges,rest:JSON.parse(new TextDecoder().decode(rest))}
}
async function odataBytes(path:string){
  const {base,auth}=source()
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),90000)
  try{
    const response=await fetch(`${base}${path}`,{signal:controller.signal,headers:{authorization:auth,accept:'application/json'}})
    if(!response.ok)throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0,200)}`)
    return new Uint8Array(await response.arrayBuffer())
  }finally{clearTimeout(timer)}
}
const hexOf=(buffer:ArrayBuffer)=>[...new Uint8Array(buffer)].map(b=>b.toString(16).padStart(2,'0')).join('')

// One record per request (a page of large files does not fit in the function's memory,
// and a record whose file FileMaker has lost fails the whole request), a few requests at
// once: FileMaker takes seconds to hand out one file.
const PARALLEL=2

async function files(admin:Admin,started:number){
  const {data:settings}=await admin.from('fm_stage_settings').select('rowid').eq('id',true).single()
  let read=0,stored=0,finished=0
  while(Date.now()-started<BUDGET_MS){
    const {data:source}=await admin.from('fm_stage_file_sources').select('*').in('status',['running','pending']).order('status',{ascending:false}).order('position').limit(1).maybeSingle()
    if(!source)break
    const {data:table}=await admin.from('fm_stage_tables').select('occurrence,use_rowid').eq('base_table',source.base_table).single()
    const now=new Date().toISOString()
    const where={base_table:source.base_table,field:source.field}
    const save=(values:Record<string,unknown>)=>admin.from('fm_stage_file_sources').update({...values,updated_at:now}).match(where)
    // A call that died on this page (a file too large for the function's memory) is not
    // retried for ever: the page is read again one record at a time (inflight_skip is then
    // stored as -(skip+1)), and if that dies too, the record is passed over as a failure.
    const skip=source.next_skip
    if(source.inflight_skip===-(skip+1)){
      await save({next_skip:skip+1,records_seen:source.records_seen+1,failures:source.failures+1,inflight_skip:null,last_error:`record at ${skip}: too large to read`})
      continue
    }
    const width=source.inflight_skip===skip?1:PARALLEL
    await save({inflight_skip:width===1?-(skip+1):skip})
    try{
      // Only the records whose container holds something, when the server can filter on it.
      const filterOf=(mode:string)=>{const parts=[mode==='container'?`${quoted(source.field)} ne null`:'',source.extra_filter||''].filter(Boolean);return parts.length?`&$filter=${encodeURIComponent(parts.join(' and '))}`:''}
      const ask=(mode:string,at:number)=>odataBytes(`${entity(table.occurrence)}?$top=1&$skip=${at}${filterOf(mode)}${selectOf([source.field,...(source.title_field?[source.title_field]:[])])}`)
      // A table read without ROWID (too many fields) numbers its records by place, in
      // the same order as the staged copy: it is read whole, without the filter.
      const byPlace=!settings?.rowid||table.use_rowid===false
      let mode=byPlace?'plain':source.filter_mode
      if(mode==='container'&&skip===0){
        // Only a refused filter (HTTP 400) makes the field be read without it.
        try{await odata(`${entity(table.occurrence)}?$top=1&$select=ROWID${filterOf(mode)}`)}
        catch(error){
          if(!String((error as Error)?.message||error).startsWith('HTTP 400'))throw error
          mode='plain'
          await save({filter_mode:mode})
        }
      }
      // One record: how many rows it took (0 at the end), the file kept, or why not.
      const readOne=async(at:number)=>{
        let body
        try{body=await ask(mode,at)}
        catch(error){
          const message=String((error as Error)?.message||error)
          // FileMaker answers <File Missing> for a container whose external file is gone.
          if(message.includes('File Missing'))return {rows:1,count:0,bytes:0,failure:`record at ${at}: file missing in FileMaker`}
          throw error
        }
        const {ranges,rest}=cutValues(body,source.field)
        const row=((rest.value||[]) as Record<string,unknown>[])[0]
        if(!row)return {rows:0,count:0,bytes:0,failure:null}
        const value=row[source.field]
        const range=typeof value==='string'&&value.startsWith('#')?ranges[Number(value.slice(1))]:null
        if(!range||range[1]-range[0]<4)return {rows:1,count:0,bytes:0,failure:null}
        const recordId=byPlace?String(at+1):idOf(row,at+1)
        try{
          const content=decodeRange(body,range[0],range[1])
          if(!content)throw new Error('NOT_BASE64')
          const sha256=hexOf(await crypto.subtle.digest('SHA-256',content))
          const {ext,mime}=fileType(content)
          const title=fileTitle(source.title_field?row[source.title_field]:null)
          const fileName=`${title||`${source.base_table} ${recordId}`}.${ext}`
          const {data:same}=await admin.from('fm_stage_files').select('field,storage_path,sha256').eq('base_table',source.base_table).eq('record_id',recordId)
          const existing=(same||[]).find((file:Record<string,string>)=>file.field===source.field)
          if(existing?.sha256===sha256)return {rows:1,count:0,bytes:0,failure:null}
          const twin=(same||[]).find((file:Record<string,string>)=>file.field!==source.field&&file.sha256===sha256)
          const storagePath=twin?twin.storage_path:`fm/${slug(source.base_table)}/${slug(source.field)}/${slug(recordId)}.${ext}`
          if(!twin){
            const {error}=await admin.storage.from(STAGING_BUCKET).upload(storagePath,content,{contentType:mime,upsert:true})
            if(error)throw error
          }
          const {error}=await admin.from('fm_stage_files').upsert({base_table:source.base_table,field:source.field,record_id:recordId,fm_rowid:row.ROWID==null?null:String(row.ROWID),storage_path:storagePath,mime_type:mime,size_bytes:content.length,sha256,file_name:fileName,duplicate_of:twin?twin.field:null,fetched_at:now},{onConflict:'base_table,field,record_id'})
          if(error)throw error
          return {rows:1,count:1,bytes:twin?0:content.length,failure:null}
        }catch(error){
          return {rows:1,count:0,bytes:0,failure:`${recordId}: ${String((error as Error)?.message||error).slice(0,200)}`}
        }
      }
      const results=await Promise.all(Array.from({length:width},(_,i)=>readOne(skip+i)))
      // Rows past the end come back empty: the field is done.
      const taken=results.findIndex(result=>result.rows===0)
      const used=taken<0?results:results.slice(0,taken)
      const failures=used.filter(result=>result.failure)
      const done=taken>=0
      await save({status:done?'done':'running',inflight_skip:null,next_skip:skip+used.length,records_seen:source.records_seen+used.length,files:source.files+used.reduce((n,result)=>n+result.count,0),bytes:Number(source.bytes)+used.reduce((n,result)=>n+result.bytes,0),failures:source.failures+failures.length,last_error:failures.at(-1)?.failure??source.last_error,started_at:source.started_at||now,finished_at:done?now:null})
      read+=used.length;stored+=used.reduce((n,result)=>n+result.count,0)
      if(done)finished++
    }catch(error){
      const message=String((error as Error)?.message||error)
      // The whole FileMaker database unavailable (closed for a backup, restarted): the
      // field keeps its place and the call stops, to try again on the next one. A request
      // that timed out counts as a page that died (a file too large to hand out in time).
      if(/not defined in database|HTTP 5\d\d|abort/i.test(message)){
        await save({...(/abort/i.test(message)?{}:{inflight_skip:null}),last_error:message.slice(0,300)})
        return {read,stored,finished,unavailable:message.slice(0,120)}
      }
      await save({status:'error',last_error:message.slice(0,300)})
    }
  }
  return {read,stored,finished}
}

// Puts each staged file whose record now lives in Limoxis (fm_stage_files.attach_*,
// filled from fm_stage_links by public.fm_stage_files_resolve_targets() first) where
// the app keeps attachments, as the app names them:
// attachments/<organization>/<entity type>/<entity id>/<time>-<file name>.
async function filesAttach(admin:Admin,started:number){
  let attached=0,failed=0
  const {data:resolved,error:resolveError}=await admin.rpc('fm_stage_files_resolve_targets')
  if(resolveError)throw resolveError
  while(Date.now()-started<BUDGET_MS){
    const {data:rows}=await admin.from('fm_stage_files').select('*').not('attach_entity_type','is',null).is('attachment_id',null).is('attach_error',null).is('duplicate_of',null).limit(20)
    if(!rows?.length)break
    for(const file of rows){
      if(Date.now()-started>=BUDGET_MS)break
      try{
        const safeName=String(file.file_name).replace(/[^\w.-]+/g,'_')
        const target=`${file.organization_id}/${file.attach_entity_type}/${file.attach_entity_id}/${Date.now()}-${safeName}`
        const {data:blob,error:readError}=await admin.storage.from(STAGING_BUCKET).download(file.storage_path)
        if(readError)throw readError
        const {error:uploadError}=await admin.storage.from('attachments').upload(target,blob,{contentType:file.mime_type||undefined})
        if(uploadError)throw uploadError
        const {data:row,error}=await admin.from('attachments').insert({organization_id:file.organization_id,entity_type:file.attach_entity_type,entity_id:file.attach_entity_id,file_name:file.file_name,storage_path:target,mime_type:file.mime_type,size_bytes:file.size_bytes,uploaded_by:null,metadata:{category:file.attach_category||'generalDocument',description:'',source:'filemaker',fm_table:file.base_table,fm_field:file.field,fm_record_id:file.record_id}}).select('id').single()
        if(error){await admin.storage.from('attachments').remove([target]).catch(()=>{});throw error}
        const {error:markError}=await admin.from('fm_stage_files').update({attachment_id:row.id,attached_at:new Date().toISOString()}).eq('base_table',file.base_table).eq('field',file.field).eq('record_id',file.record_id)
        if(markError)throw markError
        attached++
      }catch(error){
        await admin.from('fm_stage_files').update({attach_error:String((error as Error)?.message||error).slice(0,300)}).eq('base_table',file.base_table).eq('field',file.field).eq('record_id',file.record_id)
        failed++
      }
    }
  }
  return {resolved:Number(resolved||0),attached,failed}
}

// People photos become the employee's photo (employees.photo_path), not an attachment:
// the object is copied to a fixed path per FileMaker record, so a rerun overwrites it.
// The employee row itself is updated afterwards in SQL, as a named user (audit).
// A photo whose person is not linked to an employee is marked attach_error
// 'no employee link' and left out from then on (clear it to try again once linked).
const PHOTO_EXT:Record<string,string>={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}
async function filesPhotos(admin:Admin,started:number){
  let copied=0,failed=0,unlinked=0
  const seen=new Set<string>()
  while(Date.now()-started<BUDGET_MS){
    const {data:rows}=await admin.from('fm_stage_files').select('base_table,field,record_id,storage_path,mime_type,file_name').eq('base_table','People').eq('field','People_Photo').is('attached_at',null).is('attach_error',null).is('duplicate_of',null).limit(20)
    const pending=(rows||[]).filter((row:{record_id:string})=>!seen.has(row.record_id))
    if(!pending.length)break
    for(const file of pending){
      if(Date.now()-started>=BUDGET_MS)break
      seen.add(file.record_id)
      try{
        const {data:link}=await admin.from('fm_stage_links').select('target_id').eq('base_table','People').eq('target_table','employees').eq('record_id',file.record_id).maybeSingle()
        if(!link?.target_id){
          await admin.from('fm_stage_files').update({attach_error:'no employee link'}).eq('base_table',file.base_table).eq('field',file.field).eq('record_id',file.record_id)
          unlinked++;continue
        }
        const {data:employee,error:employeeError}=await admin.from('employees').select('id,organization_id').eq('id',link.target_id).single()
        if(employeeError)throw employeeError
        const ext=PHOTO_EXT[String(file.mime_type)]||String(file.file_name||'').split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g,'')||'jpg'
        const target=`${employee.organization_id}/employee_photo/${employee.id}/fm-${String(file.record_id).replace(/[^\w.-]+/g,'_')}.${ext}`
        const {data:blob,error:readError}=await admin.storage.from(STAGING_BUCKET).download(file.storage_path)
        if(readError)throw readError
        const {error:uploadError}=await admin.storage.from('attachments').upload(target,blob,{contentType:file.mime_type||undefined,upsert:true,metadata:{source:'filemaker',fm_table:file.base_table,fm_field:file.field,fm_record_id:file.record_id}})
        if(uploadError)throw uploadError
        const {error:markError}=await admin.from('fm_stage_files').update({organization_id:employee.organization_id,attached_at:new Date().toISOString()}).eq('base_table',file.base_table).eq('field',file.field).eq('record_id',file.record_id)
        if(markError)throw markError
        copied++
      }catch(error){
        await admin.from('fm_stage_files').update({attach_error:String((error as Error)?.message||error).slice(0,300)}).eq('base_table',file.base_table).eq('field',file.field).eq('record_id',file.record_id)
        failed++
      }
    }
  }
  return {copied,failed,unlinked}
}

// Repeating fields. FileMaker's OData answers a plain field with its first repetition;
// the others are asked for by number. The forms tried, in order, are reported with the
// keys they returned (values cut to 80 characters), so a failed form names its error.
// raw: further $select items (or, starting with «&», whole query parts) to try as they
// are (already URL-encoded, «{n}» = 2);
// prefer: a Prefer header sent with every try; template: with store, the raw $select of
// one repetition per field, «{n}» standing for its number.
type RepetitionsParams={table?:string,fields?:string[],count?:number,store?:boolean,raw?:string[],prefer?:string,template?:Record<string,string>}
// A repetition's brackets reach the server as they are (encoded, they are a syntax error).
const encodeSelect=(item:string)=>encodeURIComponent(item).replace(/%5B/g,'[').replace(/%5D/g,']')
const REPETITION_FORMS:Record<string,(field:string,n:number)=>string>={
  quoted_index:(field,n)=>`${quoted(field)}[${n}]`,
  inner_index:(field,n)=>`"${field.replace(/"/g,'""')}[${n}]"`,
  bare_index:(field,n)=>`${field}[${n}]`,
}
async function repetitions(admin:Admin,started:number,params:RepetitionsParams){
  const table=String(params.table||''),fields=(params.fields||[]).map(String).filter(Boolean),count=Math.min(Math.max(Number(params.count)||10,2),40)
  if(!table||!fields.length)throw new Error('REPETITIONS_NEEDS_TABLE_AND_FIELDS')
  const {data:staged,error:stagedError}=await admin.from('fm_stage_tables').select('base_table,occurrence').eq('base_table',table).single()
  if(stagedError)throw stagedError
  const out:Record<string,unknown>={table,fields,count}
  // How $metadata declares the fields: the text around each field's declaration
  // (XML or JSON, whichever the server answers), cut to 400 characters.
  try{
    const meta=await odata('/$metadata')
    out.metadataKind=meta.trimStart().startsWith('<')?'xml':'json'
    out.metadata=Object.fromEntries(fields.map(field=>{
      const at=[`Name="${field}"`,`"${field}":`].map(needle=>meta.indexOf(needle)).find(index=>index>=0)
      return [field,at==null?null:meta.slice(Math.max(0,at-60),at+340)]
    }))
  }catch(error){out.metadata=String((error as Error)?.message||error).slice(0,200)}
  // Which form of $select the server accepts. The field itself first: $metadata declares
  // a repeating field as a Collection, which may come back whole as an array.
  const tries:Record<string,unknown>={}
  let form:string|null=null
  const extra:Record<string,string>=params.prefer?{prefer:String(params.prefer)}:{}
  const cut=(row:Record<string,unknown>)=>Object.fromEntries(Object.entries(row).filter(([key])=>!key.startsWith('@')).map(([key,value])=>[key,typeof value==='string'?value.slice(0,80):Array.isArray(value)?value.map(item=>typeof item==='string'?item.slice(0,80):item):value]))
  try{
    const row=JSON.parse(await odata(`${entity(staged.occurrence)}?$top=1&$select=${['ROWID',...fields.map(quoted)].map(encodeSelect).join(',')}`,extra)).value?.[0]||{}
    tries.plain=cut(row)
    if(fields.some(field=>Array.isArray(row[field])))form='plain'
    // One field of one record by its path, the way OData reads a collection property.
    if(row.ROWID!=null){
      try{tries.property=JSON.parse(await odata(`${entity(staged.occurrence)}(${row.ROWID})/${encodeURIComponent(fields[0])}`));if(!form&&Array.isArray((tries.property as {value?:unknown}).value))form='property'}catch(error){tries.property=String((error as Error)?.message||error).slice(0,200)}
    }
  }catch(error){tries.plain=String((error as Error)?.message||error).slice(0,200)}
  for(const [name,make] of Object.entries(REPETITION_FORMS)){
    try{
      const select=['ROWID',...fields.map(field=>make(field,2))].map(encodeSelect).join(',')
      const row=JSON.parse(await odata(`${entity(staged.occurrence)}?$top=1&$select=${select}`,extra)).value?.[0]||{}
      tries[name]=cut(row)
      if(!form&&Object.keys(row).some(key=>key!=='ROWID'&&!key.startsWith('@')))form=name
    }catch(error){tries[name]=String((error as Error)?.message||error).slice(0,200)}
  }
  for(const [index,raw] of (params.raw||[]).entries()){
    // A raw value starting with «&» is the rest of the query; any other is a $select item.
    const query=String(raw).replace(/\{n\}/g,'2')
    try{tries[`raw_${index}`]=cut(JSON.parse(await odata(`${entity(staged.occurrence)}?$top=1${query.startsWith('&')?query:`&$select=ROWID,${query}`}`,extra)).value?.[0]||{})}
    catch(error){tries[`raw_${index}`]=String((error as Error)?.message||error).slice(0,200)}
  }
  out.tries=tries;out.form=form
  if(params.template)form='template'
  if(!params.store||!form)return {repetitions:out}
  // The server that answers only a field by its path: every staged record of the table, one
  // request per field, all repetitions at once. Records that already hold them are skipped, so
  // a call that runs out of time goes on where it stopped.
  if(form==='property'){
    const {data:records,error:recordsError}=await admin.from('fm_stage_records').select('record_id,data').eq('base_table',table)
    if(recordsError)throw recordsError
    let stored=0,failed=0,left=0
    for(const record of records||[]){
      const held=(record.data?.repetitions||{}) as Record<string,unknown>
      if(fields.every(field=>Array.isArray(held[field])))continue
      if(Date.now()-started>=BUDGET_MS){left++;continue}
      try{
        const values=Object.fromEntries(await Promise.all(fields.map(async field=>{
          const answer=JSON.parse(await odata(`${entity(staged.occurrence)}(${record.record_id})/${encodeURIComponent(field)}`))
          const all=Array.isArray(answer.value)?answer.value:[answer.value]
          return [field,Array.from({length:count},(_,i)=>all[i]??null)]
        })))
        const {error}=await admin.from('fm_stage_records').update({data:{...record.data,repetitions:{...held,...values}}}).eq('base_table',table).eq('record_id',record.record_id)
        if(error)throw error
        stored++
      }catch{failed++}
    }
    out.stored=stored;out.failed=failed;out.left=left
    return {repetitions:out}
  }
  // Every record's repetitions 1..count, kept with the staged record.
  const make=form==='plain'||form==='template'?null:REPETITION_FORMS[form]
  const select=form==='template'
    ?['ROWID',...fields.flatMap(field=>Array.from({length:count},(_,i)=>String(params.template?.[field]||'').replace(/\{n\}/g,String(i+1))))].join(',')
    :['ROWID',...fields.flatMap(field=>make?Array.from({length:count},(_,i)=>make(field,i+1)):[quoted(field)])].map(encodeSelect).join(',')
  let stored=0,missing=0
  for(let skip=0;Date.now()-started<BUDGET_MS;skip+=100){
    const rows=(JSON.parse(await odata(`${entity(staged.occurrence)}?$top=100&$skip=${skip}&$select=${select}`,extra)).value||[]) as Record<string,unknown>[]
    for(const row of rows){
      const keys=Object.keys(row).filter(key=>!key.startsWith('@')&&key!=='ROWID')
      // The server names a repetition «Field[n]» (or returns them in the order asked).
      const values=Object.fromEntries(fields.map((field,f)=>[field,Array.from({length:count},(_,i)=>{if(form==='template')return row[keys[f*count+i]]??null;if(!make){const all=row[field];return Array.isArray(all)?all[i]??null:i===0?all??null:null}const named=row[`${field}[${i+1}]`];return named!==undefined?named:row[keys[f*count+i]]??null})]))
      const {data:record}=await admin.from('fm_stage_records').select('data').eq('base_table',table).eq('record_id',String(row.ROWID)).maybeSingle()
      if(!record){missing++;continue}
      const {error}=await admin.from('fm_stage_records').update({data:{...record.data,repetitions:{...(record.data?.repetitions||{}),...values}}}).eq('base_table',table).eq('record_id',String(row.ROWID))
      if(error)throw error
      stored++
    }
    if(rows.length<100)break
  }
  out.stored=stored;out.missing=missing
  return {repetitions:out}
}

async function pull(admin:Admin,started:number){
  const {data:settings}=await admin.from('fm_stage_settings').select('page_size,rowid').eq('id',true).single()
  const size=Number(settings?.page_size||500)
  let read=0,finished=0
  while(Date.now()-started<BUDGET_MS){
    const {data:table}=await admin.from('fm_stage_tables').select('*').in('status',['running','pending']).order('status',{ascending:false}).order('expected').limit(1).maybeSingle()
    if(!table)break
    const now=new Date().toISOString()
    try{
      const plain=`${entity(table.occurrence)}?$top=${size}&$skip=${table.next_skip}`
      const useRowid=Boolean(settings?.rowid)&&table.use_rowid!==false
      let page
      try{page=JSON.parse(await odata(useRowid?plain+selectOf(table.field_names):plain))}
      catch(error){
        // A table with very many fields can make the request too long: it is read
        // without ROWID from its first page on, its records numbered by place.
        if(!useRowid||table.next_skip>0)throw error
        await admin.from('fm_stage_tables').update({use_rowid:false}).eq('base_table',table.base_table)
        page=JSON.parse(await odata(plain))
      }
      const rows=(page.value||[]) as Record<string,unknown>[]
      if(rows.length){
        const records=rows.map((row,index)=>({base_table:table.base_table,record_id:idOf(row,table.next_skip+index+1),mod_id:row.ROWMODID==null?null:String(row.ROWMODID),data:clean(row),fetched_at:now}))
        const {error}=await admin.from('fm_stage_records').upsert(records,{onConflict:'base_table,record_id'})
        if(error)throw error
      }
      const done=rows.length<size
      await admin.from('fm_stage_tables').update({status:done?'done':'running',next_skip:table.next_skip+rows.length,fetched:table.fetched+rows.length,last_error:null,started_at:table.started_at||now,finished_at:done?now:null,updated_at:now}).eq('base_table',table.base_table)
      read+=rows.length
      if(done)finished++
    }catch(error){
      await admin.from('fm_stage_tables').update({status:'error',last_error:String((error as Error)?.message||error).slice(0,300),updated_at:now}).eq('base_table',table.base_table)
    }
  }
  return {read,finished}
}

Deno.serve(async(req)=>{
  if(req.method!=='POST')return reply({error:'Method not allowed'},405)
  const url=Deno.env.get('SUPABASE_URL'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if(!url||!service)return reply({error:'Function is not configured'},500)
  const admin=createClient(url,service,{auth:{autoRefreshToken:false,persistSession:false}})
  const {data:valid,error:secretError}=await admin.rpc('platform_scheduler_secret_valid',{p_secret:req.headers.get('x-limoxis-scheduler')||''})
  if(secretError||valid!==true)return reply({error:'Unauthorized'},401)

  const body=await req.json().catch(()=>({}))
  const {task='pull'}=body
  const started=Date.now()
  // One reading at a time: a minute's call while the last one still runs returns at once.
  const until=new Date(started+BUDGET_MS+20000).toISOString()
  const {data:claimed}=await admin.from('fm_stage_settings').update({running_until:until}).eq('id',true).or(`running_until.is.null,running_until.lt.${new Date(started).toISOString()}`).select('id')
  if(!claimed?.length)return reply({ok:true,task,skipped:'busy'})
  let result:Record<string,unknown>={task}
  try{
    result={...result,...(task==='probe'?await probe(admin):task==='rowid'?await rowidCheck(admin):task==='filesprobe'?await filesProbe():task==='files'?await files(admin,started):task==='files_attach'?await filesAttach(admin,started):task==='files_photos'?await filesPhotos(admin,started):task==='repetitions'?await repetitions(admin,started,body):await pull(admin,started))}
  }catch(error){
    result={...result,error:String((error as Error)?.message||error).slice(0,300)}
  }
  await admin.from('fm_stage_settings').update({running_until:null,last_run_at:new Date().toISOString(),last_result:result}).eq('id',true)
  return reply({ok:!result.error,...result},result.error?500:200)
})
