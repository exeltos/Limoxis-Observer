import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'

// Ο Εργαζόμενος εργαστηρίου δεν διαβάζει το προσωπικό· ο Προϊστάμενος εργαστηρίου βλέπει τα τμήματά του.
const migration = readSource('supabase/migrations/20261231670200_lab_worker_no_staff.sql')
const owner = readSource('docs/sql/lab_worker_no_staff.sql')
const POLICIES = [
  ['employees', 'employees_select_authorized'],
  ['employee_evaluations', 'employee_evaluations_select_authorized'],
  ['employee_certificates', 'employee_certificates_select_authorized'],
  ['employee_training_summary', 'employee_training_summary_select_authorized'],
]
const statement = (sql: string, policy: string) => { const start = sql.indexOf(`alter policy ${policy} `); return sql.slice(start, sql.indexOf(');\n', start)) }

describe('laboratory worker without staff records (20261231670200)', () => {
  it('replaces laboratory with laboratory_head in the four staff read policies, keeping the department scope', () => {
    for (const [table, policy] of POLICIES) {
      const body = statement(migration, policy)
      expect(body, policy).toContain(`on public.${table} using (`)
      expect(body, policy).toMatch(/'laboratory_head'/)
      expect(body, policy).not.toMatch(/'laboratory'(::public\.app_role)?[,\]]/)
      expect(body, policy).toContain('current_user_has_department_scope(')
    }
  })
  it('the owner file holds the same statements and ends with a read-only check', () => {
    for (const [, policy] of POLICIES) expect(statement(owner, policy)).toBe(statement(migration, policy))
    expect(owner).toContain('revoke all on function private.current_user_acts_as_blood_bank_manager(uuid) from public, anon;')
    const check = owner.slice(owner.lastIndexOf('-- Έλεγχος'))
    expect(check).toMatch(/^-- Έλεγχος[^\n]*\nselect [\s\S]*from pg_policies p[\s\S]*;\n$/)
    expect(check).not.toMatch(/\b(alter|revoke|grant|update|delete|insert|drop)\b/i)
  })
})
