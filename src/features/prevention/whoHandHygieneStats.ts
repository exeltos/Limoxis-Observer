// WHO hand hygiene: opportunities, compliance and the WHO "moments" of each
// observation. One observation row can cover several professionals observed
// together (professionalsCount); each one is a separate opportunity.
import type { HandHygieneSession, WhoObservation, WhoStats } from './preventionTypes'

export function observationWeight(item: Pick<Partial<WhoObservation>, 'professionalsCount'> | null | undefined) {
  return Math.max(1, Number(item?.professionalsCount) || 1)
}

// The WHO moments of an observation, without duplicates; older rows stored a
// single `moment`.
export function normalizeWhoMoments(item: Pick<WhoObservation, 'moment' | 'moments'> | null | undefined): string[] {
  const values = Array.isArray(item?.moments) ? item!.moments.filter(Boolean) : []
  if (values.length) return [...new Set(values)]
  return item?.moment ? [item.moment] : []
}

// Compliance = hand rub (HR) or hand wash (HW) opportunities over all
// opportunities, as a percentage with one decimal.
export function whoStatsFromObservations(items: Pick<Partial<WhoObservation>, 'action' | 'professionalsCount'>[] = []): WhoStats {
  const weighted = (action: string) =>
    items.reduce((sum, item) => sum + (item.action === action ? observationWeight(item) : 0), 0)
  const opportunities = items.reduce((sum, item) => sum + observationWeight(item), 0)
  const handRub = weighted('HR')
  const handWash = weighted('HW')
  const missed = weighted('MISSED')
  const compliant = handRub + handWash
  return {
    opportunities,
    handRub,
    handWash,
    missed,
    professionals: opportunities,
    compliant,
    compliance: opportunities ? Number(((compliant / opportunities) * 100).toFixed(1)) : 0,
  }
}

// The statistics shown on a saved session: the stored ones, or computed from
// its observations; a session saved without observations falls back to its
// stored totals and rate.
export function sessionHandHygieneStats(record: Pick<Partial<HandHygieneSession>, 'whoStats' | 'observations' | 'compliant' | 'rate'> & { whoObservations?: Pick<Partial<WhoObservation>, 'action' | 'professionalsCount'>[] }): WhoStats {
  if (record.whoStats) return record.whoStats
  const stats = whoStatsFromObservations(record.whoObservations || [])
  const opportunities = stats.opportunities || record.observations || 0
  const compliant = stats.compliant || record.compliant || 0
  return {
    ...stats,
    opportunities,
    compliant,
    compliance: opportunities
      ? Number(((compliant / opportunities) * 100).toFixed(1))
      : record.rate || 0,
  }
}

// The hospital's hand-hygiene compliance over a period, the one calculation of
// Home, Prevention, Indicators and the Executive view (WHO): hand-hygiene actions
// performed (HR or HW) over the opportunities observed, pooled over the
// sessions of the period. A session's `observations` are its opportunities and
// `compliant` its actions; voided sessions do not count. from/to: YYYY-MM-DD,
// both included; without one the period is open on that side (a session
// without a date counts only when there is no period at all).
export interface HandHygienePeriod { from?: string | null, to?: string | null }
export interface HandHygieneComplianceRow { date?: string | null, observations?: number | string | null, compliant?: number | string | null, lifecycleStatus?: string | null }
export function handHygieneCompliance(rows: HandHygieneComplianceRow[] = [], { from = null, to = null }: HandHygienePeriod = {}) {
  const counted = rows.filter(row => {
    const day = String(row.date || '').slice(0, 10)
    return row.lifecycleStatus !== 'voided' && ((!from && !to) || (Boolean(day) && (!from || day >= from) && (!to || day <= to)))
  })
  const opportunities = counted.reduce((sum, row) => sum + (Number(row.observations) || 0), 0)
  const compliant = counted.reduce((sum, row) => sum + (Number(row.compliant) || 0), 0)
  return {
    sessions: counted.length,
    opportunities,
    compliant,
    compliance: opportunities ? Number(((compliant / opportunities) * 100).toFixed(1)) : null,
  }
}
