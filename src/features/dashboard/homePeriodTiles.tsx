import type { DepartmentHomeOverview } from './departmentHomeModel'
import { delta } from './departmentHomeModel'
import { inDepartmentsText } from '../controls/controlOverdue'

// The figures of a period with their change from the comparison period: «Το τμήμα μου» of the Department Manager and,
// for the whole hospital, the administrator's home (owner, 24/11/2026). A figure of a module the hospital has locked is
// not shown. Split out of DepartmentHome (24/11/2026).
export type TileTone = 'danger' | 'warning' | 'success' | null
// The change of a tile: its value and whether more is worse (positives, episodes, late controls) or better (hand hygiene).
// second: a tile of two figures («3 / 3») shows each one's change, «▲ +3 / +3», never their sum (owner, 16/12/2026).
export interface TileChangeValue { value: number | null, worseUp: boolean, percentOf?: number | null, points?: boolean, second?: number | null }
export interface PeriodTile { key: string, label: string, value: string, detail: string, tone: TileTone, to: string, change: TileChangeValue | null }

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`
export const numberText = (value: number | null | undefined, en: boolean) => value == null ? '—' : new Intl.NumberFormat(en ? 'en-GB' : 'el-GR', { maximumFractionDigits: 1 }).format(value)
export const percentText = (value: number | null | undefined, en: boolean) => value == null ? '—' : `${new Intl.NumberFormat(en ? 'en-GB' : 'el-GR', { maximumFractionDigits: 0 }).format(Math.round(value))}%`

// wholeHospital: the administrator's home, where the overdue checks read «σε Ν τμήματα».
export function periodTiles(o: DepartmentHomeOverview | null, { language, moduleEnabled, wholeHospital = false }: { language: string, moduleEnabled: (module: string) => boolean, wholeHospital?: boolean }): PeriodTile[] {
  const en = language === 'en'
  const tr = (el: string, enText: string) => en ? enText : el
  const c = o?.compare
  const n = (value: number | null | undefined) => Number(value) || 0
  const tiles: PeriodTile[] = []
  // No inpatients tile (owner, 20/11/2026): the figures that need attention only, for the period chosen.
  if (moduleEnabled('laboratory')) tiles.push({
    key: 'positives', label: tr('Θετικά δείγματα', 'Positive samples'), value: numberText(o?.positives, en), tone: n(o?.positivesMdr) > 0 ? 'danger' : null, to: o?.from && o?.to ? `/laboratory?positive=1&from=${o.from}&to=${o.to}` : '/laboratory',
    detail: `${n(o?.positivesMdr)} MDR/XDR · ${tr(`${n(o?.positivesAwaiting)} προς έλεγχο`, `${n(o?.positivesAwaiting)} to review`)}`,
    change: { value: delta(o?.positives, c?.positives), worseUp: true, percentOf: c?.positives },
  })
  if (moduleEnabled('surveillance')) tiles.push({
    key: 'surveillance', label: tr('Νέα επεισόδια / απομονώσεις', 'New episodes / isolations'), value: `${numberText(o?.newSurveillance, en)} / ${numberText(o?.newIsolation, en)}`, tone: null, to: o?.from && o?.to ? `/surveillance?tab=episodes&from=${o.from}&to=${o.to}` : '/surveillance?tab=episodes',
    detail: en ? plural(n(o?.reassessmentsDueToday), 'reassessment today', 'reassessments today') : plural(n(o?.reassessmentsDueToday), 'επανεκτίμηση σήμερα', 'επανεκτιμήσεις σήμερα'),
    change: { value: delta(o?.newSurveillance, c?.newSurveillance), second: delta(o?.newIsolation, c?.newIsolation), worseUp: true },
  })
  const target = o?.handHygieneTarget ?? 80
  if (moduleEnabled('prevention')) tiles.push({
    key: 'handHygiene', label: tr('Υγιεινή χεριών', 'Hand hygiene'), value: percentText(o?.handHygienePct, en), to: '/prevention?tab=handHygiene',
    tone: o?.handHygienePct == null ? null : o.handHygienePct >= target ? 'success' : 'warning',
    detail: `${tr('στόχος', 'target')} ${target}% · ${en ? plural(n(o?.handHygieneObservations), 'observation', 'observations') : plural(n(o?.handHygieneObservations), 'παρατήρηση', 'παρατηρήσεις')}`,
    change: { value: delta(o?.handHygienePct == null ? null : Math.round(o.handHygienePct), c?.handHygienePct == null ? null : Math.round(c.handHygienePct)), worseUp: false, points: true },
  })
  // «Καθυστερημένες καταχωρίσεις» (owner 26/11/2026): entries of the period done outside ±1 hour of their time; the
  // small line keeps the controls overdue now.
  if (moduleEnabled('controls')) tiles.push({
    key: 'controls', label: tr('Καθυστερημένες καταχωρίσεις', 'Late entries'), value: numberText(o?.lateControls, en), tone: n(o?.lateControls) > 0 ? 'danger' : null, to: '/controls',
    detail: `${tr(`σήμερα: ${n(o?.overdueControls)} ${n(o?.overdueControls) === 1 ? 'εκπρόθεσμος' : 'εκπρόθεσμοι'}`, `today: ${n(o?.overdueControls)} overdue`)}${wholeHospital && n(o?.overdueControls) > 0 && o?.overdueControlDepartments != null ? ` ${inDepartmentsText(o.overdueControlDepartments, language)}` : ''}`,
    change: { value: delta(o?.lateControls, c?.lateControls), worseUp: true },
  })
  return tiles
}

// The row of figures: each opens its screen when the user may open it; «…» while the period loads.
export function PeriodTiles({ tiles, loading, comparing, language, compareText, canOpen, onOpen }: { tiles: PeriodTile[], loading: boolean, comparing: boolean, language: string, compareText: string, canOpen: (to: string) => boolean, onOpen: (to: string) => void }) {
  const en = language === 'en'
  return <div className="dephome-tiles" style={{ '--dephome-tiles': tiles.length }}>
    {tiles.map(tile => <button type="button" key={tile.key} className={`dephome-tile${tile.tone ? ` is-${tile.tone}` : ''}`} disabled={!canOpen(tile.to)} onClick={() => canOpen(tile.to) && onOpen(tile.to)} aria-busy={loading || undefined}>
      <span className="dephome-tile-label">{tile.label}</span>
      <span className="dephome-tile-figure"><strong className="dephome-tile-value">{loading ? '…' : tile.value}</strong>{!loading && comparing && tile.change && <TileChange change={tile.change} en={en} compareText={compareText}/>}</span>
      <small className="dephome-tile-detail">{loading ? '' : tile.detail}</small>
    </button>)}
  </div>
}

// «▲ +3 (+38%)», «▼ −1», «▲ +5 μον.»: the change from the comparison period, red when worse and green when better.
export function TileChange({ change, en, compareText }: { change: TileChangeValue, en: boolean, compareText: string }) {
  const { value, worseUp, percentOf, points, second } = change
  if (value == null && second == null) return null
  const format = (number: number) => new Intl.NumberFormat(en ? 'en-GB' : 'el-GR', { maximumFractionDigits: 1 }).format(number)
  const signOf = (number: number) => number > 0 ? '+' : number < 0 ? '−' : '±'
  const part = (number: number | null | undefined) => number == null ? '—' : `${signOf(number)}${format(Math.abs(number))}`
  // The arrow and the colour follow the whole (both figures together); the numbers stay apart.
  const total = (value ?? 0) + (second ?? 0)
  const share = second === undefined && percentOf && value ? ` (${signOf(total)}${format(Math.round(Math.abs(total) / percentOf * 100))}%)` : ''
  const tone = total === 0 ? '' : (total > 0) === worseUp ? ' is-worse' : ' is-better'
  return <span className={`dephome-tile-change${tone}`} title={en ? `Compared with ${compareText}` : `Σε σύγκριση με ${compareText}`}>
    {total > 0 ? '▲ ' : total < 0 ? '▼ ' : ''}{second === undefined ? part(value) : `${part(value)} / ${part(second)}`}{points ? (en ? ' pts' : ' μον.') : ''}{share}
  </span>
}
