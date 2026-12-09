// Where a controlled document applies, in the screen's language: the department from the hospital's
// list (Management › Libraries, with its English name), or «Όλο το νοσοκομείο» / «Whole hospital».
// The record keeps the Greek text it was saved with (the Demo's «Όλο το νοσοκομείο», the
// database's department id); this only chooses what the screen shows.
import type { DocumentRecord } from './documentTypes'

export interface DocumentDepartmentRef { id: string, name: string, nameEn?: string }

const HOSPITAL_WIDE = new Set(['όλο το νοσοκομείο', 'whole hospital'])
const key = (value: unknown) => String(value ?? '').trim().toLocaleLowerCase('el')

export const isHospitalWideDocument = (record: Pick<DocumentRecord, 'departmentId' | 'department'> | null | undefined) =>
  (!record?.departmentId && !key(record?.department)) || HOSPITAL_WIDE.has(key(record?.department))

export function documentDepartmentLabel(record: Pick<DocumentRecord, 'departmentId' | 'department'> | null | undefined, departments: readonly DocumentDepartmentRef[] = [], language = 'el') {
  const en = language === 'en'
  if (isHospitalWideDocument(record)) return en ? 'Whole hospital' : 'Όλο το νοσοκομείο'
  const found = departments.find(row => record?.departmentId && row.id === record.departmentId) || departments.find(row => key(row.name) === key(record?.department) || key(row.nameEn) === key(record?.department))
  if (found) return en ? found.nameEn || found.name : found.name
  // A department the list no longer has: the database row only says «Τμήμα».
  if (key(record?.department) === 'τμήμα') return en ? 'Department' : 'Τμήμα'
  return String(record?.department || '')
}
