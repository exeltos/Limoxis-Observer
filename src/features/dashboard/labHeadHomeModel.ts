// The Laboratory head's home (owner 10/12/2026): a short row of four figures above «Για μένα σήμερα», in the tiles of
// the Department Manager's home (PeriodTiles). Only for the head: the worker has no critical results to communicate.
import { addDay } from '../calendar/calendarView'
import { hospitalDay } from '../../core/dates/hospitalDate'
import { numberText, type PeriodTile } from './homePeriodTiles'

// undefined: still loading («…»); null: not read (the tile shows «—», never the Demo's number).
export interface LabHeadFigures {
  samplesToday?: number | null
  positivesWeek?: number | null
  pendingProposals?: number | null
  criticalUncommunicated?: number | null
}
export interface LabSampleDates { requestedAt?: string | null, collectedAt?: string | null, resultedAt?: string | null, result?: string | null }

export const LAB_HEAD_WEEK_DAYS = 7
// The first day of «this week»: today and the six days before it (hospital days, Athens).
export const labHeadWeekStart = (today: string) => addDay(today, 1 - LAB_HEAD_WEEK_DAYS)
// A sample's day as the Laboratory screen counts «Δείγματα σήμερα»: requested, else collected (Athens).
const dayOf = (at: string | null | undefined) => at ? hospitalDay(at) : ''

// The Demo (and the empty hospital: no samples, all zero) counts its sample records the way the database counts.
// A positive counts on the day its result came out (as microbiology_results.resulted_at in the database).
export function labHeadDemoFigures(samples: readonly LabSampleDates[], today: string): Pick<LabHeadFigures, 'samplesToday' | 'positivesWeek'> {
  const from = labHeadWeekStart(today)
  return {
    samplesToday: samples.filter(sample => dayOf(sample.requestedAt || sample.collectedAt) === today).length,
    positivesWeek: samples.filter(sample => { const day = dayOf(sample.resultedAt || sample.collectedAt || sample.requestedAt); return sample.result === 'positive' && day >= from && day <= today }).length,
  }
}

export function labHeadTiles(figures: LabHeadFigures, language: string): PeriodTile[] {
  const en = language === 'en'
  const tr = (el: string, enText: string) => en ? enText : el
  const value = (count: number | null | undefined) => count === undefined ? '…' : numberText(count, en)
  const above = (count: number | null | undefined) => Number(count) > 0
  return [
    { key: 'samplesToday', label: tr('Δείγματα σήμερα', 'Samples today'), value: value(figures.samplesToday), tone: null, to: '/laboratory', change: null,
      detail: tr('αίτηση ή λήψη σήμερα', 'requested or collected today') },
    { key: 'positivesWeek', label: tr('Θετικά εβδομάδας', 'Positives this week'), value: value(figures.positivesWeek), tone: null, to: '/laboratory', change: null,
      detail: tr('τελευταίες 7 ημέρες', 'last 7 days') },
    { key: 'pendingProposals', label: tr('Προτάσεις σε αναμονή', 'Proposals waiting'), value: value(figures.pendingProposals), tone: above(figures.pendingProposals) ? 'warning' : null, to: '/laboratory?tab=proposals&status=pending', change: null,
      detail: tr('χωρίς απάντηση τμήματος', 'no answer from the department') },
    { key: 'criticalUncommunicated', label: tr('Κρίσιμα αποτελέσματα χωρίς επικοινωνία', 'Critical results not communicated'), value: value(figures.criticalUncommunicated), tone: above(figures.criticalUncommunicated) ? 'danger' : null, to: '/laboratory', change: null,
      detail: tr('προς ενημέρωση του τμήματος', 'to tell the department') },
  ]
}
