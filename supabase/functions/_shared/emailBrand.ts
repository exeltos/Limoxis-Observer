// Όνομα και διεύθυνση της εφαρμογής στα email, ανά νοσοκομείο. Το ΙΑΣΩ ανοίγει την εφαρμογή μόνο από τη
// δική του διεύθυνση (organization_network_policies.app_origin = https://isowise-iaso.limoxis.gr) και εκεί
// το προϊόν λέγεται «ISOWISE Limoxis»: τα email του γράφουν αυτό το όνομα και οι σύνδεσμοί τους ανοίγουν
// εκεί. Όλα τα άλλα νοσοκομεία μένουν «Limoxis Observer» με τη συνηθισμένη διεύθυνση (APP_URL).
// Ίδια αντιστοίχιση με το src/core/brand/brand.ts της εφαρμογής.
export type EmailBrand={name:string,appUrl:string}

export const DEFAULT_APP_URL='https://www.limoxis.com'
export const EMAIL_BRAND:EmailBrand={name:'Limoxis Observer',appUrl:DEFAULT_APP_URL}

const HOST_NAMES:Record<string,string>={'isowise-iaso.limoxis.gr':'ISOWISE Limoxis'}

// «www.limoxis.com» στο κείμενο των οδηγιών σύνδεσης· αλλάζει μόνο για νοσοκομείο με δική του διεύθυνση
// (όχι με το APP_URL, που μπορεί να είναι διεύθυνση δοκιμών).
export const appHost=(brand:EmailBrand)=>brand.name===EMAIL_BRAND.name?'www.limoxis.com':brand.appUrl.replace(/^https?:\/\//,'').replace(/\/$/,'')

// Μόνο γνωστή διεύθυνση αλλάζει όνομα και σύνδεσμο· οτιδήποτε άλλο κρατά το προεπιλεγμένο.
export function emailBrandForOrigin(origin:string|null|undefined,defaultAppUrl:string=DEFAULT_APP_URL):EmailBrand{
  const fallback={name:EMAIL_BRAND.name,appUrl:String(defaultAppUrl||DEFAULT_APP_URL).replace(/\/$/,'')}
  let host=''
  try{host=new URL(String(origin||'')).hostname.toLowerCase()}catch{return fallback}
  const name=HOST_NAMES[host]
  return name?{name,appUrl:`https://${host}`}:fallback
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Admin=any

// Το brand του νοσοκομείου του παραλήπτη: διαβάζει το app_origin του (service role). Σφάλμα ή χωρίς
// νοσοκομείο: το προεπιλεγμένο, ώστε ένα email να μη χαθεί ποτέ εξαιτίας του brand.
export async function emailBrandFor(admin:Admin,organizationId:string|null|undefined,defaultAppUrl:string=DEFAULT_APP_URL):Promise<EmailBrand>{
  if(!organizationId)return emailBrandForOrigin(null,defaultAppUrl)
  try{
    const {data}=await admin.from('organization_network_policies').select('app_origin').eq('organization_id',organizationId).maybeSingle()
    return emailBrandForOrigin(data?.app_origin,defaultAppUrl)
  }catch{
    return emailBrandForOrigin(null,defaultAppUrl)
  }
}

// Πολλές γραμμές του outbox (διαφορετικά νοσοκομεία): μία ανάγνωση ανά νοσοκομείο.
export function emailBrandCache(admin:Admin,defaultAppUrl:string=DEFAULT_APP_URL){
  const cache=new Map<string,Promise<EmailBrand>>()
  return (organizationId:string|null|undefined)=>{
    const key=String(organizationId||'')
    if(!cache.has(key))cache.set(key,emailBrandFor(admin,key||null,defaultAppUrl))
    return cache.get(key) as Promise<EmailBrand>
  }
}
