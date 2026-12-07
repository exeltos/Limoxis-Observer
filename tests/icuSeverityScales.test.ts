// Μητρώο ΜΕΘ: «Κλίμακα βαρύτητας» (ιδιοκτήτης 01/12/2026). Κάθε περιστατικό διαλέγει APACHE II, EuroSCORE II ή και τα δύο,
// ανεξάρτητα από την κατηγορία ασθενούς.
import { describe, expect, it } from 'vitest'
import { templateByKey } from '../src/features/registers/registerTemplates'
import { fieldVisible } from '../src/features/registers/registerEngine'
import { readSource } from './helpers/readSource'

const fields = templateByKey('icu')!.fields
const field = (key: string) => fields.find(item => item.key === key)!
const shown = (values: Record<string, unknown>) => ['apache_score', 'apache_postop', 'apache_mortality', 'euroscore'].filter(key => fieldVisible(field(key), values as never))

describe('ICU register severity score', () => {
  it('shows the fields of the chosen score, whatever the patient category', () => {
    expect(field('severity_scales').type).toBe('multiChoice')
    expect(field('severity_scales').options!.map(option => option.value)).toEqual(['apache', 'euroscore'])
    expect(shown({ category: 'general', severity_scales: ['euroscore'] })).toEqual(['euroscore'])
    expect(shown({ category: 'cardiac', severity_scales: ['apache'] })).toEqual(['apache_score', 'apache_postop', 'apache_mortality'])
    expect(shown({ category: 'general', severity_scales: ['apache', 'euroscore'] })).toEqual(['apache_score', 'apache_postop', 'apache_mortality', 'euroscore'])
    expect(shown({ category: 'cardiac' })).toEqual([])
  })
  it('fills the score of the older cases from their values and the Demo reset alike', () => {
    const sql = readSource('supabase/migrations/20261231647000_icu_register_severity_scales.sql')
    expect(sql).toContain("case when apache_score is not null or apache_postop is true then 'apache' end")
    expect(sql).toContain("case when euroscore is not null then 'euroscore' end")
    expect(sql).toContain('perform private.register_add_severity_scales(p_register_id);')
  })
})
