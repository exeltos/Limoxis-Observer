import { hospitalDate } from '../../../core/dates/hospitalDate'
import { isEmptyPreview } from '../../../core/preview/emptyPreview'

// The rounds of the Demo's self-assessments (owner, 9/11/2026: the last two years, counted from today): the clinical departments
// answered the ward checklist in the three previous half-years (submitted, then closed after the audit),
// and this half-year's round is under way (in progress, one not answered yet, one still a draft). Kept apart from
// the service, so the Demo dashboard counts the same rounds before the list has opened (no client, no questionnaire).
export const DEMO_SELF_DEPARTMENTS = ['ΜΕΘ', 'Παθολογική', 'Χειρουργική', 'Καρδιολογική', 'Ορθοπαιδική', 'Νεογνολογική / ΜΕΝΝ']
const isoDay = (days: number) => { const date = new Date(`${hospitalDate()}T12:00:00Z`); date.setUTCDate(date.getUTCDate() + days); return date.toISOString().slice(0, 10) }

// [round, title, released on, due on, departments, status of each, share answered when in progress, quality]
export type DemoSelfRound = [string, string, string, string, string[], (index: number) => string, number, number]
// A finished round of an earlier half-year: spring (March) or autumn (October).
const pastRound = (year: number, second: boolean): [string, string, string, string] => (second
  ? [`${year}b`, `Αυτοαξιολόγηση φθινοπώρου ${year}`, `${year}-10-01`, `${year}-10-31`]
  : [`${year}a`, `Αυτοαξιολόγηση άνοιξης ${year}`, `${year}-03-02`, `${year}-03-31`])
export function demoSelfRounds(): DemoSelfRound[] {
  // The years follow today: the round under way is this half-year's, the three before it are closed.
  const recent = isoDay(-12)
  const year = Number(recent.slice(0, 4)), second = Number(recent.slice(5, 7)) > 6
  const back = (halves: number) => { const index = year * 2 + (second ? 1 : 0) - halves; return pastRound(Math.floor(index / 2), index % 2 === 1) }
  return [
    [...back(3), DEMO_SELF_DEPARTMENTS, () => 'closed', 1, 0.78],
    [...back(2), DEMO_SELF_DEPARTMENTS.slice(0, 4), () => 'closed', 1, 0.84],
    [...back(1), DEMO_SELF_DEPARTMENTS, index => (index < 4 ? 'closed' : 'submitted'), 1, 0.88],
    [`${year}${second ? 'b' : 'a'}`, `Αυτοαξιολόγηση ${second ? 'Β΄' : 'Α΄'} εξαμήνου ${year}`, recent, isoDay(18), DEMO_SELF_DEPARTMENTS.slice(0, 4), index => ['submitted', 'released', 'released', 'draft'][index], 0.55, 0.9],
  ]
}

// The department and status of each Demo self-assessment, as the seed makes them (none in the empty hospital).
export const demoSelfStatuses = (): { departmentName: string, status: string }[] => (isEmptyPreview() ? [] : demoSelfRounds().flatMap(([, , , , departments, statusOf]) => departments.map((departmentName, index) => ({ departmentName, status: statusOf(index) }))))
