import { useEffect, useMemo, useState } from 'react'
import { ListChecks, Plus } from 'lucide-react'
import { ExportMenu } from '../../design-system/ExportMenu'
import { CheckboxField } from '../../design-system/CheckboxField'
import { PeriodStepper } from '../../design-system/PeriodStepper'
import { useDepartments } from '../management/useLibraries'
import { ChoiceField } from '../../design-system/ChoiceField'
import { Field } from '../../design-system/Field'
import { FormCard } from '../../design-system/FormCard'
import { SearchableSelect } from '../../design-system/SearchableSelect'
import { formatDay } from '../../core/i18n/formatDay'
import { loadControlProgramme } from '../controls/controlCloudService'
import { auditChecklistFromControl, auditChecklistFromText, auditCompliance, auditMatrix, checklistTemplates } from './qualityAudit'
import { standardShort } from './audits/auditStandards'
import { auditLeadName } from './audits/auditModel'
import { roleTitleText } from '../../core/i18n/roleTitles'
import { AuditRounds, roundOfHalf } from './audits/AuditRounds'
import { hospitalDate } from '../../core/dates/hospitalDate'
import type { AuditAnswer, ProgrammeCell, ProgrammeRow, QualityAudit } from './audits/auditTypes'
import type { ControlRecord } from '../controls/controlTypes'

// The controls that are checklists, offered as audit checklists.
function useChecklistTemplates(organizationId: string | null | undefined) {
  const [templates, setTemplates] = useState<ControlRecord[]>([])
  useEffect(() => {
    let active = true
    loadControlProgramme(organizationId, { summary: false }).then(controls => { if (active) setTemplates(checklistTemplates(controls)) }).catch(() => { if (active) setTemplates([]) })
    return () => { active = false }
  }, [organizationId])
  return templates
}

// New audit: the checklist from a control that is a checklist, or typed here.
export function AuditChecklistSource({ draft, setDraft, organizationId, language }: { draft: QualityAudit, setDraft: (update: (current: QualityAudit | null) => QualityAudit) => void, organizationId: string | null | undefined, language: string }) {
  const en = language === 'en'
  const templates = useChecklistTemplates(organizationId)
  const [mode, setMode] = useState(draft.checklistSource === 'manual' ? 'manual' : 'template')
  const [text, setText] = useState('')
  const templateId = String(draft.checklistSource || '').startsWith('control:') ? (draft.checklistSource as string).slice(8) : ''
  const options = useMemo(() => templates.map(control => ({ value: String(control.id), label: en ? control.titleEn || control.title : control.title, description: `${control.responseConfig.checklist!.length} ${en ? 'items' : 'σημεία'}` })), [templates, en])
  const chooseTemplate = (id: string) => {
    const control = templates.find(item => String(item.id) === id)
    setDraft(current => ({ ...current, checklistSource: control ? `control:${control.id}` : '', checklist: control ? auditChecklistFromControl(control) : [] }))
  }
  const typeItems = (value: string) => { setText(value); setDraft(current => ({ ...current, checklistSource: 'manual', checklist: auditChecklistFromText(value) })) }
  return <FormCard wide title={en ? 'Checklist' : 'Λίστα ελέγχου'} icon={ListChecks} hint={draft.checklist?.length ? (en ? `${draft.checklist.length} items` : `${draft.checklist.length} σημεία`) : en ? 'Optional; can be added later.' : 'Προαιρετικά· προστίθεται και αργότερα.'}>
    <ChoiceField label={en ? 'Items from' : 'Σημεία από'} value={mode} options={[{ value: 'template', label: en ? 'A checklist in Checks' : 'Λίστα ελέγχου των Ελέγχων' }, { value: 'manual', label: en ? 'Typed here' : 'Τα γράφω εδώ' }]} onChange={value => { setMode(value); setDraft(current => ({ ...current, checklistSource: '', checklist: [] })); setText('') }} />
    {mode === 'template'
      ? <SearchableSelect label={en ? 'Checklist' : 'Λίστα ελέγχου'} value={templateId} options={options} onChange={chooseTemplate} placeholder={templates.length ? (en ? 'Choose a checklist' : 'Επιλέξτε λίστα') : en ? 'No checklist in Checks yet' : 'Δεν υπάρχει ακόμη λίστα ελέγχου στους Ελέγχους'} emptyLabel={en ? 'No match' : 'Δεν βρέθηκε'} clearLabel={en ? 'Clear' : 'Καθαρισμός'} />
      : <Field label={en ? 'Items, one per line' : 'Σημεία, ένα ανά γραμμή'}><textarea rows={5} value={text} onChange={event => typeItems(event.target.value)} placeholder={en ? 'e.g. Hand rub available at the bedside' : 'π.χ. Διαθέσιμο αντισηπτικό δίπλα στην κλίνη'} /></Field>}
    {(draft.checklist?.length as number) > 0 && <ol className="quality-audit-preview">{(draft.checklist as AuditAnswer[]).slice(0, 6).map((row: AuditAnswer) => <li key={row.id}>{en ? row.itemEn || row.item : row.item}</li>)}{(draft.checklist as AuditAnswer[]).length > 6 && <li className="is-more">{en ? `and ${(draft.checklist as AuditAnswer[]).length - 6} more` : `και ${(draft.checklist as AuditAnswer[]).length - 6} ακόμη`}</li>}</ol>}
  </FormCard>
}

const STATE_LABELS: Record<string, string[]> = { done: ['Ολοκληρώθηκε', 'Completed'], running: ['Σε εξέλιξη', 'In progress'], late: ['Εκπρόθεσμη', 'Overdue'], planned: ['Προγραμματισμένη', 'Planned'], cancelled: ['Ακυρώθηκε', 'Cancelled'] }
const STATE_ORDER = ['done', 'running', 'late', 'planned', 'cancelled']

// The year's programme (ISO 9001 §9.2): departments down, months across. Each
// audit is a chip coloured by where it stands (done with its compliance, late,
// planned); a department without an audit this year is flagged; an empty cell
// plans a new audit for that department and month.
export function AuditProgramme({ audits = [], language, onOpen, onPlan = null, onRound = null, onPrint = null }: { audits?: QualityAudit[], language: string, onOpen: (audit: QualityAudit) => void, onPlan?: ((source: QualityAudit) => void) | null, onRound?: (() => void) | null, onPrint?: ((list: QualityAudit[]) => void) | null }) {
  const en = language === 'en'
  const { departments } = useDepartments()
  const now = new Date()
  const todayIso = hospitalDate(now)
  const [year, setYear] = useState(() => String(now.getFullYear()))
  const [scope, setScope] = useState('audited')
  // The round picked above the table (spring / autumn): its months are marked and a department opens on that round's audit.
  const [cycle, setCycle] = useState<number | null>(null)
  const [picked, setPicked] = useState<string[]>([])
  const pickYear = (next: string) => { setCycle(null); setPicked([]); setYear(next) }
  const matrix = useMemo(() => auditMatrix(audits, Number(year), departments, todayIso), [audits, year, departments, todayIso])
  const monthName = (month: number, style: 'short' | 'long' | 'narrow') => new Intl.DateTimeFormat(en ? 'en-GB' : 'el-GR', { month: style }).format(new Date(Date.UTC(2026, month, 15)))
  const currentMonth = String(now.getFullYear()) === year ? now.getMonth() : -1
  const uncovered = matrix.rows.filter(row => row.key && !row.covered)
  // The departments without an audit are not in the table until «Όλα τα τμήματα»: the banner names them (all of them on hover).
  const uncoveredNames = uncovered.map(row => (en ? row.nameEn : row.name))
  const rows = scope === 'all' ? matrix.rows : matrix.rows.filter(row => row.covered)
  const done = matrix.totals.done, active = matrix.total - matrix.totals.cancelled
  const plan = (row: ProgrammeRow, month: number) => onPlan?.({ department: row.name, departmentEn: row.nameEn, departmentId: row.id, plannedDate: `${year}-${String(month + 1).padStart(2, '0')}-15` })
  const cycleAudits = useMemo(() => (cycle === null ? [] : roundOfHalf(audits, Number(year), cycle)), [audits, year, cycle])
  const cycleIds = useMemo(() => new Set(cycleAudits.map((audit: QualityAudit) => audit.id)), [cycleAudits])
  const cycleMonths = useMemo(() => new Set(cycleAudits.map((audit: QualityAudit) => Number(String(audit.plannedDate).slice(5, 7)) - 1)), [cycleAudits])
  // What the print menu prints: the audits done in the year, in the spring or the autumn round, for the ticked departments or all.
  const printOf = (half: number | null) => audits.filter(audit => audit.status === 'completed' && (audit.checklist || []).length && String(audit.completedDate || audit.plannedDate).startsWith(String(year)) && (half === null || (Number(String(audit.completedDate || audit.plannedDate).slice(5, 7)) <= 6) === (half === 0)) && (!picked.length || picked.includes(String(audit.department || '').trim())))
  const printItems = ([[null, en ? `Whole ${year}` : `Όλο το ${year}`], [0, `${en ? 'Spring' : 'Άνοιξη'} ${year}`], [1, `${en ? 'Autumn' : 'Φθινόπωρο'} ${year}`]] as [number | null, string][]).map(([half, name]) => { const list = printOf(half); return { id: `print-${half}`, kind: 'print', label: `${name} · ${list.length} ${en ? 'audits' : 'επιθεωρήσεις'}`, disabled: !list.length, onClick: () => onPrint?.(list) } })
  const byDepartment = useMemo(() => {
    const map = new Map<string, QualityAudit[]>()
    audits.forEach(audit => { const key = String(audit.department || '').trim(); if (key) map.set(key, [...(map.get(key) || []), audit]) })
    return map
  }, [audits])
  const detail = (row: ProgrammeRow) => {
    const list = (byDepartment.get(row.key) || []).filter((audit: QualityAudit) => audit.status !== 'cancelled' && audit.lifecycleStatus !== 'voided')
    const last = list.filter((audit: QualityAudit) => audit.status === 'completed').sort((a: QualityAudit, b: QualityAudit) => String(b.completedDate || b.plannedDate).localeCompare(String(a.completedDate || a.plannedDate)))[0]
    const next = list.filter((audit: QualityAudit) => ['planned', 'in_progress', 'inProgress'].includes(audit.status as string)).sort((a: QualityAudit, b: QualityAudit) => String(a.plannedDate).localeCompare(String(b.plannedDate)))[0]
    return { last, next, inCycle: list.find((audit: QualityAudit) => cycleIds.has(audit.id)), inYear: row.months.flat().filter((cell: ProgrammeCell) => cell.state === 'done').length }
  }
  const when = (audit: QualityAudit) => (audit.plannedMonthOnly ? new Intl.DateTimeFormat(en ? 'en-GB' : 'el-GR', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${String(audit.plannedDate).slice(0, 7)}-15T12:00:00Z`)) : formatDay(audit.plannedDate, language))
  return <div className="quality-programme">
    <div className="quality-programme-summary">
     {/* Back to any earlier year; forward up to next year, to plan it. */}
     <PeriodStepper label={year} onPrevious={() => pickYear(String(Number(year) - 1))} onNext={() => pickYear(String(Number(year) + 1))} nextDisabled={Number(year) >= now.getFullYear() + 1} />
     <span className="quality-programme-progress"><span><strong>{done}</strong> {en ? `of ${active} completed` : `από ${active} ολοκληρώθηκαν`}</span><span className="quality-programme-bar" aria-hidden="true"><i style={{ width: `${active ? Math.round(done * 100 / active) : 0}%` }} /></span></span>
     <ul className="quality-programme-legend">{STATE_ORDER.filter(state => matrix.totals[state] > 0).map(state => <li key={state}><span className={`quality-programme-dot is-${state}`} aria-hidden="true" />{STATE_LABELS[state][en ? 1 : 0]}<strong>{matrix.totals[state]}</strong></li>)}</ul>
     {departments.length > 0 && <button type="button" className={`quality-programme-coverage${uncovered.length ? ' is-gap' : ''}`} onClick={() => setScope(scope === 'all' ? 'audited' : 'all')} aria-pressed={scope === 'all'} title={uncoveredNames.length ? uncoveredNames.join(', ') : undefined}>
      {/* The names go on a tablet (they stay in the title), so the line keeps to the controls' row. */}
      {uncovered.length ? <span>{uncovered.length === 1 ? (en ? `1 department without an audit in ${year}` : `1 τμήμα χωρίς επιθεώρηση το ${year}`) : (en ? `${uncovered.length} departments without an audit in ${year}` : `${uncovered.length} τμήματα χωρίς επιθεώρηση το ${year}`)}<span className="quality-programme-coverage-names">: {uncoveredNames.slice(0, 3).join(', ')}{uncoveredNames.length > 3 ? ` +${uncoveredNames.length - 3}` : ''}</span></span> : <span>{en ? `Every department has an audit in ${year}` : `Όλα τα τμήματα έχουν επιθεώρηση το ${year}`}</span>}
      <small>{scope === 'all' ? (en ? 'Show audited only' : 'Μόνο με επιθεώρηση') : (en ? 'Show all departments' : 'Όλα τα τμήματα')}</small>
     </button>}
    </div>
    <div className="quality-programme-printbar">
     <AuditRounds audits={audits} year={Number(year)} language={language} onRound={onRound} onSelect={setCycle} />
     {onPrint && <span className="quality-programme-print"><ExportMenu buttonLabel={picked.length ? (en ? `Print · ${picked.length} departments` : `Εκτύπωση · ${picked.length} τμήματα`) : (en ? 'Print summary' : 'Εκτύπωση συγκεντρωτικής')} items={printItems} menuWidth={280} /></span>}
    </div>
    <div className="quality-programme-scroll">
     <table className="quality-programme-table">
      <thead><tr>
       {onPrint && <th scope="col" className="quality-programme-pick"><CheckboxField ariaLabel={en ? 'Select every department shown' : 'Επιλογή όλων των τμημάτων'} label="" checked={rows.some(row => row.key) && rows.filter(row => row.key).every(row => picked.includes(row.key))} onChange={on => setPicked(on ? rows.filter(row => row.key).map(row => row.key) : [])} /></th>}
       <th scope="col">{en ? 'Department' : 'Τμήμα'}</th>
       <th scope="col">{en ? 'Last audit' : 'Τελευταία'}</th>
       <th scope="col">{en ? 'Next audit' : 'Επόμενη'}</th>
       <th scope="col">{year}</th>
       <th scope="col"><span className="quality-programme-months is-head" aria-label={en ? 'Months' : 'Μήνες'}>{Array.from({ length: 12 }, (_, month) => <span key={month} className={`${month === currentMonth ? 'is-now ' : ''}${cycleMonths.has(month) ? 'is-cycle' : ''}`.trim() || undefined}>{monthName(month, 'narrow')}</span>)}</span></th>
       <th scope="col">{en ? 'Lead auditor' : 'Επικεφαλής'}</th>
      </tr></thead>
      <tbody>
       {rows.map(row => {
        const { last, next, inCycle, inYear } = detail(row)
        const open = inCycle || next || last
        const late = next && !next.plannedMonthOnly && (next.plannedDate as string) < todayIso
        const score = last ? auditCompliance(last) : null
        return <tr key={row.key || 'org'} className={`${row.key && !row.covered ? 'is-gap' : ''}${open ? ' is-clickable' : ''}`.trim()} onClick={open ? () => onOpen?.(open) : undefined}>
         {onPrint && <td className="quality-programme-pick" onClick={event => event.stopPropagation()}>{row.key ? <CheckboxField ariaLabel={`${en ? 'Select' : 'Επιλογή'} ${en ? row.nameEn : row.name}`} label="" checked={picked.includes(row.key)} onChange={on => setPicked(on ? [...picked, row.key] : picked.filter(key => key !== row.key))} /> : null}</td>}
         <th scope="row"><span>{row.key ? (en ? row.nameEn : row.name) : (en ? 'Whole organization' : 'Όλος ο οργανισμός')}</span>{open?.standard && <small>{standardShort(open.standard)}</small>}</th>
         <td className={`nowrap-cell${last ? ' is-link' : ''}`} onClick={last ? event => { event.stopPropagation(); onOpen?.(last) } : undefined}>{last ? <span className="quality-programme-last">{formatDay(last.completedDate || last.plannedDate, language)}{score?.rate != null && <small className={`quality-programme-rate is-${score.rate >= 90 ? 'success' : score.rate >= 75 ? 'warning' : 'danger'}`}>{score.rate}%</small>}</span> : '—'}</td>
         <td className={`nowrap-cell${late ? ' quality-overdue' : ''}`}>{next ? <>{when(next)}{late && <small>{en ? 'Overdue' : 'Εκπρόθεσμη'}</small>}</> : (onPlan && row.key ? <button type="button" className="quality-programme-plan" onClick={event => { event.stopPropagation(); plan(row, Number(year) === now.getFullYear() ? Math.min(11, now.getMonth() + 1) : 0) }}><Plus size={13} aria-hidden="true" />{en ? 'Plan' : 'Προγραμματισμός'}</button> : <span className="quality-overdue-text">{en ? 'none planned' : 'δεν υπάρχει'}</span>)}</td>
         <td className={inYear >= 2 ? '' : 'quality-overdue-text'}><span className="quality-programme-count">{[0, 1].map(at => <i key={at} className={at < inYear ? 'is-on' : undefined} aria-hidden="true" />)}<strong>{inYear > 2 ? (en ? `${inYear} (plan 2)` : `${inYear} (πρόγραμμα 2)`) : `${inYear}/2`}</strong></span></td>
         <td><span className="quality-programme-months">{row.months.map((cell: ProgrammeCell[], month: number) => <span key={month} role={cell.length ? 'button' : undefined} tabIndex={cell.length ? 0 : undefined} aria-label={cell.length ? `${monthName(month, 'long')} · ${STATE_LABELS[cell[0].state][en ? 1 : 0]}` : undefined} onClick={cell.length ? event => { event.stopPropagation(); onOpen?.(cell[0].audit) } : undefined} onKeyDown={cell.length ? event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); onOpen?.(cell[0].audit) } } : undefined} className={`quality-programme-dot${cell.length ? ` is-${cell[0].state}` : ' is-empty'}${month === currentMonth ? ' is-now' : ''}${cycleMonths.has(month) && cell.some((item: ProgrammeCell) => cycleIds.has(item.audit.id)) ? ' is-cycle' : ''}`} title={`${monthName(month, 'long')}${cell.length ? ` · ${STATE_LABELS[cell[0].state][en ? 1 : 0]}` : ''}`} />)}</span></td>
         <td className="nowrap-cell">{String(roleTitleText(auditLeadName(open), language) || '—')}</td>
        </tr>
       })}
       {!rows.length && <tr><td colSpan={onPrint ? 8 : 7} className="quality-programme-empty">{en ? `No audit in ${year} yet.` : `Καμία επιθεώρηση το ${year} ακόμη.`}{onPlan && (en ? ' Show all departments to plan one.' : ' Δείτε όλα τα τμήματα για να προγραμματίσετε.')}</td></tr>}
      </tbody>
     </table>
    </div>
  </div>
}
