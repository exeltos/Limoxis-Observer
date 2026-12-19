import { describe, expect, it } from 'vitest'
import { demoRegisterEntries, demoRegisters } from '../src/features/registers/registerDemoData'
import { indicatorReport, periodOf } from '../src/features/registers/registerEngine'
import { registerFromTemplate } from '../src/features/registers/registerTemplates'
import { readSource } from './helpers/readSource'

describe('paediatrics: private insurance and referring paediatricians', () => {
  it('records both fields after the ED question and splits the indicators by referrer', () => {
    const template = registerFromTemplate('paediatrics')
    const keys = template.fields.map(field => field.key)
    expect(keys.slice(keys.indexOf('from_ed'), keys.indexOf('from_ed') + 3)).toEqual(['from_ed', 'private_insurance', 'referring_paediatrician'])
    expect(template.settings.breakdowns).toContain('referring_paediatrician')
    for (const id of ['patient_days_total', 'mean_age', 'admissions_insured', 'admissions_uninsured', 'insured_share']) expect(template.indicators.map(item => item.id)).toContain(id)
  })

  it('adds up in the demo: insured and uninsured make all the admissions', () => {
    const register = demoRegisters().find(item => item.templateKey === 'paediatrics')!
    const own = demoRegisterEntries('2026-10-16').entries.filter(item => item.registerId === register.id)
    const report = indicatorReport(register, own, periodOf('year', '2026-03-10'))
    const value = (id: string) => report.find(row => row.indicator.id === id)!.current.value as number
    expect(value('admissions_insured') + value('admissions_uninsured')).toBe(value('admissions'))
    expect(value('insured_share')).toBeGreaterThan(0)
    expect(value('patient_days_total')).toBeGreaterThan(value('admissions'))
    expect(value('mean_age')).toBeGreaterThan(0)
  })

  it('applies to the existing registers through a migration', () => {
    const sql = readSource('supabase/migrations/20261231703000_paediatrics_insurance_referrals.sql')
    expect(sql).toContain('perform private.register_add_paediatrics_referral(reg.id)')
    expect(sql).toContain("update public.department_register_fields set in_breakdown = true")
  })
})
