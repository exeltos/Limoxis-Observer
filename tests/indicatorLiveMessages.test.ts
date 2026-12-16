import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'
import { demoLiveMessages, INDICATOR_ALERT_ROLES } from '../src/core/notifications/liveMessagesService'

describe('Indicator live messages (owner, 15/12/2026)', () => {
  const migration = readSource('supabase/migrations/20261231701800_indicator_live_messages.sql')

  it('the database computes the closed month in steps, once per hospital, department and month', () => {
    expect(migration).toContain('create or replace function public.indicator_alerts_step(p_organization_id uuid)')
    expect(migration).toContain('public.get_indicator_metric_snapshot(p_organization_id, v_period')
    expect(migration).toContain('unique nulls not distinct (organization_id, department_id, period_start)')
    expect(migration).toContain('if extract(day from v_today) < 5 then')
    expect(migration).toContain("revoke all on function public.indicator_alerts_step(uuid) from public, anon;")
  })

  it('only a crossing of the target since the month before sends a message', () => {
    expect(migration).toContain('continue when v_breach = v_was_breach;')
    expect(migration).toContain("case when v_breach then 'indicator_breach' else 'indicator_recovered' end")
    expect(migration).toContain("array['department_manager', 'infection_control_lead', 'infection_control_member', 'quality_manager']")
    expect(migration).toContain("array['infection_control_lead', 'infection_control_member', 'quality_manager', 'hospital_admin', 'hospital_director']")
  })

  it('the app starts the check for those roles and shows good news in green', () => {
    expect(INDICATOR_ALERT_ROLES).toContain('infection_control_lead')
    expect(INDICATOR_ALERT_ROLES).not.toContain('department_user')
    expect(readSource('src/core/notifications/NotificationContext.tsx')).toContain('runIndicatorAlerts(tenant.id,hospitalToday())')
    expect(readSource('src/core/notifications/LiveMessageCards.tsx')).toContain("const GOOD_NEWS = new Set(['indicator_recovered', 'capa_closed'])")
    const quality = demoLiveMessages('quality_manager', Date.parse('2026-12-15T10:00:00Z'))
    expect(quality.map(row => row.kind)).toContain('indicator_breach')
  })
})

describe('Report and corrective action live messages (owner, 15/12/2026)', () => {
  const migration = readSource('supabase/migrations/20261231701900_report_live_messages.sql')

  it('new infection reports, notifiable diseases and exposures reach the Infection Control team', () => {
    expect(migration).toContain("'infection_case', 'warning'")
    expect(migration).toContain("'notifiable_disease', 'danger'")
    expect(migration).toContain("array['occupational_physician', 'infection_control_lead', 'infection_control_member']")
    expect(migration).toContain('if (select auth.uid()) is null')
    expect(migration).not.toMatch(/^\s*(drop|revoke|delete)\b/im)
  })

  it('a corrective action tells whoever opened it, and the reporter when it closes', () => {
    expect(migration).toContain("'capa_verification', 'warning'")
    expect(migration).toContain("'capa_closed', 'info'")
    expect(migration).toContain('i.id::text = new.source_id::text')
    expect(readSource('src/core/notifications/LiveMessageCards.tsx')).toContain("'capa_closed'")
  })
})

describe('Quality Centre for the Division Director', () => {
  it('hides the Suppliers tab and falls back to the overview', () => {
    const page = readSource('src/features/quality/QualityPage.tsx')
    expect(page).toContain("const suppliersOn=moduleEnabled('suppliers')&&role!==ROLES.DIVISION_DIRECTOR")
    expect(page).toContain("(tabState==='resources'&&!EQUIPMENT_SHOWN&&!suppliersOn)?'overview'")
  })
})

describe('Department registers for the Division Director', () => {
  it('never gives the Division Director the patients’ names in the database', () => {
    const sql = readSource('supabase/migrations/20261231702000_register_identity_no_division_director.sql')
    expect(sql).toContain('create or replace function private.register_can_read_identity(p_register_id uuid)')
    expect(sql).toContain('and not private.current_user_is_division_director(r.organization_id)')
  })
})

describe('Lab proposals for the Division Director', () => {
  it('closes the «Πρόταση θετικού» rows (patient name, identifier, birth date) to the Division Director', () => {
    const sql = readSource('supabase/migrations/20261231702100_lab_proposals_no_division_director.sql')
    expect(sql).toContain('as restrictive for select to authenticated')
    expect(sql).toContain('using (not private.current_user_is_division_director(organization_id))')
  })
})
