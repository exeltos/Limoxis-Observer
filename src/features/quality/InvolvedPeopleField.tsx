import { useMemo } from 'react'
import { UserRound, X } from 'lucide-react'
import { SearchableSelect } from '../../design-system/SearchableSelect'
import type { Employee } from '../employees/employeeTypes'

// «Εμπλεκόμενοι» (owner, 12/12/2026): people picked from the hospital's staff (name and role filled in) or written by
// hand (a patient, a relative, someone from outside). Stored as text as before, one person per line, so earlier reports
// read the same and the printed form needs nothing new. The whole active staff (and those on leave) is listed, with a
// scroll, from the first click (owner, 16/12/2026).
export const involvedPeopleList = (value: string | null | undefined) => String(value || '').split('\n').map(line => line.trim()).filter(Boolean)
export const involvedPeopleText = (people: string[]) => people.map(person => person.trim()).filter(Boolean).join('\n')

const staffLine = (employee: Employee, en: boolean) => {
  const name = en ? [employee.firstNameEn || employee.firstName, employee.lastNameEn || employee.lastName] : [employee.firstName, employee.lastName]
  const role = en ? employee.positionEn || employee.position || employee.professionEn || employee.profession : employee.position || employee.profession
  return [name.filter(Boolean).join(' '), role].filter(Boolean).join(' · ')
}

export function InvolvedPeopleField({ value, onChange, employees = [], en, label, hint }: { value: string | null | undefined, onChange: (next: string) => void, employees?: Employee[], en: boolean, label: string, hint?: string }) {
  const people = involvedPeopleList(value)
  const options = useMemo(() => employees
    .filter(employee => !employee.employmentStatus || employee.employmentStatus === 'active' || employee.employmentStatus === 'leave')
    .map(employee => ({ value: staffLine(employee, en), label: staffLine(employee, en), description: en ? employee.departmentEn || employee.department : employee.department, keywords: [employee.department, employee.departmentEn, employee.profession].filter(Boolean).join(' ') }))
    .filter(option => option.value && !people.includes(option.value))
    .sort((a, b) => a.label.localeCompare(b.label, 'el')), [employees, en, people])
  const add = (person: string) => { const text = String(person || '').trim(); if (text && !people.includes(text)) onChange(involvedPeopleText([...people, text])) }
  return <div className="quality-involved">
    <SearchableSelect label={label} hint={hint} value="" options={options} allowCustom onChange={choice => add(String(choice))}
      placeholder={en ? 'Search the staff or type a name and role' : 'Αναζήτηση στο προσωπικό ή γράψτε όνομα και ιδιότητα'}
      emptyLabel={en ? 'Not in the staff list: type it and use it' : 'Δεν είναι στο προσωπικό: γράψτε το και επιλέξτε το'}
      customLabel={(text: string) => en ? `Use «${text}»` : `Χρήση «${text}»`} />
    {people.length > 0 && <ul className="quality-involved-list">{people.map((person, index) => <li key={`${person}-${index}`}>
      <UserRound size={14} aria-hidden="true" /><span>{person}</span>
      <button type="button" aria-label={en ? `Remove ${person}` : `Αφαίρεση ${person}`} onClick={() => onChange(involvedPeopleText(people.filter((_, at) => at !== index)))}><X size={14} /></button>
    </li>)}</ul>}
  </div>
}
