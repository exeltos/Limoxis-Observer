import { binCloudRows,binLocalRow,describeDeleted } from '../../core/recycleBin/recycleBinService'
import { supabase, invokeAuthenticatedFunction } from '../../core/supabase/client'
import { hasSupabaseConfig } from '../../core/config/env'
import { isDemoDataEnvironment } from '../../core/data/dataEnvironment'
import { isOwnerPreview } from '../../core/preview/ownerPreview'
import { expectVersion, guardedSingle } from '../../core/data/recordVersion'
import { invalidateEmployeesCache } from './employeesCache'
import { selectAllPages } from '../../core/data/inChunks'
import { cloudClient } from '../../core/supabase/cloudContext'
import type { Employee, EmployeeDraft } from './employeeTypes'
import type { Tables, TablesInsert } from '../../core/supabase/database.types'
// The demo store (and its seed data) loads only in the demo workspace.
const localStore = () => import('./employeeStore')

// Frontend historically treats the human-entered employee code as the record's
// own `id` (used directly in routes like /employees/EMP-001). The real table has
// both a proper uuid primary key AND a separate `employee_code` text column with
// its own per-organization uniqueness constraint — map frontend `id` to
// `employee_code`, not to the uuid, so every existing consumer keeps working.
const EMPLOYEE_COLUMNS = 'id,user_id,employee_code,department_id,first_name,first_name_en,last_name,last_name_en,father_name,department_name,department_name_en,profession_name,profession_name_en,position_name,position_name_en,hr_department_name,directorate_name,employment_status,email,phone,hire_date,birth_date,photo_path,staff_category,created_at,updated_at'

type OrgId=string|null|undefined

// After it (outside the demo) Supabase is configured and an organization is chosen.
function productionContext(organizationId: OrgId,operation: string): asserts organizationId is string{
  if(isDemoDataEnvironment())return
  if(!hasSupabaseConfig||!supabase)throw new Error(`PRODUCTION_CLOUD_REQUIRED:${operation}`)
  if(!organizationId)throw new Error(`PRODUCTION_ORGANIZATION_REQUIRED:${operation}`)
}

function fromRow(row: Partial<Tables<'employees'>>): Employee {
  return {
    id: row.employee_code as string,
    dbId: row.id,
    userId: row.user_id || null,
    accountLinked: Boolean(row.user_id),
    departmentId: row.department_id || null,
    organizationId: row.organization_id || null,
    firstName: row.first_name as string,
    firstNameEn: (row.first_name_en || row.first_name) as string,
    lastName: row.last_name as string,
    lastNameEn: (row.last_name_en || row.last_name) as string,
    fatherName: row.father_name || '',
    fatherNameEn: row.father_name || '',
    department: row.department_name || '',
    departmentEn: row.department_name_en || row.department_name || '',
    profession: row.profession_name || '',
    professionEn: row.profession_name_en || row.profession_name || '',
    position: row.position_name || '',
    positionEn: row.position_name_en || row.position_name || '',
    hrDepartment: row.hr_department_name || '',
    directorate: row.directorate_name || '',
    employmentStatus: row.employment_status as string,
    staffCategory: row.staff_category || 'employee',
    email: row.email || '',
    phone: row.phone || '',
    hireDate: row.hire_date || '',
    birthDate: row.birth_date || '',
    photoPath: row.photo_path || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function toWriteRow(organizationId: OrgId, v: EmployeeDraft): Partial<TablesInsert<'employees'>> {
  return {
    organization_id: organizationId as string,
    employee_code: String(v.id||v.employeeCode||'').trim(),
    department_id: v.departmentId || null,
    first_name: v.firstName,
    first_name_en: v.firstNameEn || v.firstName,
    last_name: v.lastName,
    last_name_en: v.lastNameEn || v.lastName,
    father_name: v.fatherName || null,
    department_name: v.department || null,
    department_name_en: v.departmentEn || v.department || null,
    profession_name: v.profession || null,
    profession_name_en: v.professionEn || v.profession || null,
    position_name: v.position || null,
    position_name_en: v.positionEn || v.position || null,
    employment_status: v.employmentStatus,
    email: v.email || null,
    phone: v.phone || null,
    hire_date: v.hireDate || null,
    birth_date: v.birthDate || null,
    ...(v.hrDepartment!==undefined?{hr_department_name:v.hrDepartment||null}:{}),
    ...(v.directorate!==undefined?{directorate_name:v.directorate||null}:{}),
    ...(v.staffCategory!==undefined?{staff_category:v.staffCategory||'employee'}:{}),
  }
}

export function cloudEnabled() {
  return hasSupabaseConfig && Boolean(supabase) && !isDemoDataEnvironment()
}

// The HR department and directorate values this hospital already uses (a hospital without them has no such fields).
export async function loadEmployeeHrOptionsAsync(organizationId: OrgId) {
  const rows = await loadEmployeesAsync(organizationId)
  const unique = (key: 'hrDepartment' | 'directorate') => [...new Set(rows.map(row => String(row[key] || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'el'))
  return { hrDepartments: unique('hrDepartment'), directorates: unique('directorate') }
}

// The job positions the hospital's employees already have (owner, 10/12/2026): the record page loads one employee,
// so a hospital without its own list of positions still gets them in «Θέση εργασίας». Two columns only.
export async function loadEmployeePositionsInUseAsync(organizationId: OrgId): Promise<Partial<Employee>[]> {
  if(isDemoDataEnvironment()||isOwnerPreview())return []
  productionContext(organizationId,'employees.positions')
  const data = await selectAllPages(() => cloudClient()
    .from('employees')
    .select('id,position_name,position_name_en')
    .eq('organization_id', organizationId)
    .not('position_name', 'is', null)
    .order('id'))
  return data.map(row => ({ position: row.position_name || '', positionEn: row.position_name_en || row.position_name || '' }))
}

export async function loadEmployeesAsync(organizationId: OrgId): Promise<Employee[]> {
  if(isDemoDataEnvironment())return (await localStore()).loadEmployees()
  if(isOwnerPreview())return []
  productionContext(organizationId,'employees.load')
  // Page by page: past 1,000 employees the API cut the list silently.
  const data = await selectAllPages(() => cloudClient()
    .from('employees')
    .select(`${EMPLOYEE_COLUMNS},organization_id`)
    .eq('organization_id', organizationId)
    .order('last_name')
    .order('id'))
  return data.map(fromRow)
}

// One employee record (the record page), not the register: by employee code,
// or by database id once the record is open (a code change keeps finding it).
export async function loadEmployeeRecordAsync(organizationId: OrgId, { code = null, dbId = null }: { code?: string | null, dbId?: string | null } = {}): Promise<Employee[]> {
  productionContext(organizationId,'employees.load_one')
  if (!code && !dbId) return []
  let query = cloudClient().from('employees').select(`${EMPLOYEE_COLUMNS},organization_id`).eq('organization_id', organizationId)
  query = dbId ? query.eq('id', dbId) : query.eq('employee_code', code as string)
  const { data, error } = await query.limit(1)
  if (error) throw error
  return (data || []).map(fromRow)
}

// The candidates for "My profile" (employee code, linked account or sign-in
// e-mail, case-insensitive: a stray % or _ only widens the candidates);
// resolveSelfEmployee picks among them in its own order.
export async function loadSelfEmployeeCandidatesAsync(organizationId: OrgId, { employeeCode = null, userId = null, email = null }: { employeeCode?: string | null, userId?: string | null, email?: string | null } = {}): Promise<Employee[]> {
  productionContext(organizationId,'employees.load_self')
  const quoted = (value: unknown) => `"${String(value).replace(/["\\]/g, '')}"`
  const matches = [employeeCode && `employee_code.eq.${quoted(employeeCode)}`, userId && `user_id.eq.${userId}`, email && String(email).trim() && `email.ilike.${quoted(String(email).trim())}`].filter(Boolean)
  if (!matches.length) return []
  const { data, error } = await cloudClient()
    .from('employees')
    .select(`${EMPLOYEE_COLUMNS},organization_id`)
    .eq('organization_id', organizationId)
    .or(matches.join(','))
    .order('last_name')
  if (error) throw error
  return (data || []).map(fromRow)
}

// The birthday greeting needs names and birth dates of active employees only,
// not the register (the bell used to read the whole employees table for it).
const BIRTHDAY_COLUMNS = 'id,employee_code,first_name,first_name_en,last_name,last_name_en,employment_status,birth_date'
export async function loadBirthdayEmployeesAsync(organizationId: OrgId): Promise<Employee[]> {
  if(isDemoDataEnvironment())return (await localStore()).loadEmployees().filter(row=>row.employmentStatus==='active'&&row.birthDate)
  if(isOwnerPreview())return []
  productionContext(organizationId,'employees.birthdays')
  const { data, error } = await cloudClient()
    .from('employees')
    .select(BIRTHDAY_COLUMNS)
    .eq('organization_id', organizationId)
    .eq('employment_status', 'active')
    .not('birth_date', 'is', null)
  if (error) throw error
  return (data || []).map(fromRow)
}

export async function createEmployeeAsync(organizationId: OrgId, v: EmployeeDraft): Promise<Employee> {
  if(isDemoDataEnvironment()){
    const code=String(v.id||v.employeeCode||'').trim()
    const { loadEmployees: loadEmployeesLocal, saveEmployees: saveEmployeesLocal } = await localStore()
    const rows=loadEmployeesLocal()
    if(rows.some(row=>String(row.id||row.employeeCode||'').trim().toLowerCase()===code.toLowerCase()))throw new Error('DUPLICATE_EMPLOYEE_CODE')
    const next=[{...v,id:code,employeeCode:code},...rows]
    saveEmployeesLocal(next)
    return next[0]
  }
  productionContext(organizationId,'employees.create')
  const { data, error } = await cloudClient()
    .from('employees')
    .insert(toWriteRow(organizationId, v) as TablesInsert<'employees'>)
    .select(`${EMPLOYEE_COLUMNS},organization_id`)
    .single()
  if (error) {
    if (error.code === '23505') throw new Error('DUPLICATE_EMPLOYEE_CODE')
    throw error
  }
  invalidateEmployeesCache(organizationId)
  return fromRow(data)
}

export async function updateEmployeeAsync(organizationId: OrgId, employeeDbId: string | null | undefined, v: EmployeeDraft, previousEmployeeCode: string | null=null): Promise<Employee> {
  const nextCode=String(v.id||v.employeeCode||'').trim()
  if(!nextCode)throw new Error('EMPLOYEE_CODE_REQUIRED')
  if(isDemoDataEnvironment()){
    const { loadEmployees: loadEmployeesLocal, saveEmployees: saveEmployeesLocal } = await localStore()
    const rows=loadEmployeesLocal()
    const currentCode=String(previousEmployeeCode||v.previousEmployeeCode||v.id||'').trim()
    if(rows.some(row=>String(row.id||row.employeeCode||'').trim().toLowerCase()===nextCode.toLowerCase()&&String(row.id||row.employeeCode||'').trim().toLowerCase()!==currentCode.toLowerCase()))throw new Error('DUPLICATE_EMPLOYEE_CODE')
    const next=rows.map(row=>String(row.id||row.employeeCode||'').trim()===currentCode?{...row,...v,id:nextCode,employeeCode:nextCode}:row)
    saveEmployeesLocal(next)
    return {...v,id:nextCode,employeeCode:nextCode} as Employee
  }
  productionContext(organizationId,'employees.update')
  if(!employeeDbId)throw new Error('PRODUCTION_EMPLOYEE_DB_ID_REQUIRED:employees.update')
  const payload=toWriteRow(organizationId,{...v,id:nextCode})
  delete payload.organization_id
  // Refused when someone else saved the employee after it was loaded (src/core/data/recordVersion.js).
  const loadedVersion=v.updatedAt||null
  try{
    const data=await guardedSingle(expectVersion(cloudClient()
      .from('employees')
      .update({...payload,updated_at:new Date().toISOString()})
      .eq('organization_id',organizationId)
      .eq('id',employeeDbId),loadedVersion)
      .select(`${EMPLOYEE_COLUMNS},organization_id`)
      .single(),{table:'employees',updatedAt:loadedVersion})
    invalidateEmployeesCache(organizationId)
    return fromRow(data as Partial<Tables<'employees'>>)
  }catch(error){
    if((error as { code?: string } | null)?.code==='23505')throw new Error('DUPLICATE_EMPLOYEE_CODE')
    throw error
  }
}

export async function createEmployeeAccountAsync(organizationId: OrgId,employee: Employee,{role,departmentId=null,email,phone,jobTitle}: {role?: string,departmentId?: string|null,email?: string,phone?: string,jobTitle?: string}={}){
  if(isDemoDataEnvironment())throw new Error('DEMO_EMPLOYEE_ACCOUNT_NOT_AVAILABLE')
  productionContext(organizationId,'employees.account.create')
  if(!employee?.dbId)throw new Error('EMPLOYEE_DB_ID_REQUIRED')
  if(employee.userId)throw new Error('EMPLOYEE_ACCOUNT_ALREADY_LINKED')
  if(!role)throw new Error('EMPLOYEE_ACCOUNT_ROLE_REQUIRED')
  const accountEmail=String(email||employee.email||'').trim()
  if(!accountEmail)throw new Error('EMPLOYEE_EMAIL_REQUIRED')
  // The new account is linked to the employee row (user_id).
  const result=await invokeAuthenticatedFunction('create-organization-user',{
    organizationId,
    fullName:`${employee.firstName||''} ${employee.lastName||''}`.trim(),
    role,
    email:accountEmail,
    phone:phone??employee.phone??'',
    jobTitle:jobTitle??employee.profession??'',
    employeeDbId:employee.dbId,
    departmentId,
  })
  invalidateEmployeesCache(organizationId)
  return result
}

export async function deleteEmployeeAsync(organizationId: OrgId, employeeDbId: string | null | undefined, employeeId: string) {
  if(isDemoDataEnvironment()){
    const { loadEmployees: loadEmployeesLocal, saveEmployees: saveEmployeesLocal } = await localStore()
    const all=loadEmployeesLocal(),row=all.find(item=>item.id===employeeId)
    await binLocalRow(organizationId,{module:'administration',kind:'employees',...describeDeleted('Εργαζόμενος',{...row,name:[row?.lastName,row?.firstName].filter(Boolean).join(' ')}),table:'employees',row})
    saveEmployeesLocal(all.filter(item=>item.id!==employeeId))
    return true
  }
  productionContext(organizationId,'employees.delete')
  if(!employeeDbId)throw new Error('PRODUCTION_EMPLOYEE_DB_ID_REQUIRED:employees.delete')
  const {data:deleted}=await cloudClient().from('employees').select('*').eq('organization_id',organizationId).eq('id',employeeDbId).maybeSingle()
  await binCloudRows(organizationId,{module:'administration',kind:'employees',...describeDeleted('Εργαζόμενος',{name:[deleted?.last_name,deleted?.first_name].filter(Boolean).join(' ')}),parts:[{table:'employees',match:{id:employeeDbId}}]})
  const {error}=await cloudClient().from('employees').delete().eq('organization_id',organizationId).eq('id',employeeDbId)
  invalidateEmployeesCache(organizationId)
  if(error)throw error
  return true
}