import type { AuditActor } from '../../../core/audit/actor'
import type { FeedbackContextValue } from '../../../core/feedback/feedbackTypes'
import type { Dispatch, SetStateAction } from 'react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, Bug, CheckCircle2, ChevronRight, ClipboardCheck, FilePlus2, FileText, Globe, Info, LayoutGrid, MessageSquare, Paperclip, Pencil, Plus, SearchCheck, ShieldCheck, Users, Wrench } from 'lucide-react'
import { Button } from '../../../design-system/Button'
import { SaveButton } from '../../../design-system/SaveButton'
import { Field } from '../../../design-system/Field'
import { ChoiceField } from '../../../design-system/ChoiceField'
import { CheckboxField } from '../../../design-system/CheckboxField'
import { FormGrid } from '../../../design-system/FormCard'
import { ManualDateField } from '../../../design-system/ManualDateField'
import { SectionHeader } from '../../../design-system/SectionHeader'
import { OverflowMenu } from '../../../design-system/OverflowMenu'
import { StatusBadge } from '../../../design-system/StatusBadge'
import { AttachmentField } from '../../../design-system/AttachmentField'
import { meterTone } from '../../../design-system/MiniCharts'
import { formatDay } from '../../../core/i18n/formatDay'
import { useContextualNavigation } from '../../../core/navigation/useContextualNavigation'
import { isDemoDataEnvironment } from '../../../core/data/dataEnvironment'
import { createQualityRecord, saveQualityRecord } from '../qualityService'
import { AUDIT_RESULTS, FINDING_CLASSES, areaLabel, departmentArea, findingClassLabel, standardShort } from './auditStandards'
import { adHocRow, auditScore, awaitingFinding, capaDraftFromFinding, chapterKey, classesFor, findingDraftFromAnswer, needsClass, questionsForStandards, unclassified } from './auditModel'
import { useAuditTemplates } from './useAuditTemplates'
import { AuditFindingDialog } from './AuditFindingDialog'
import './audits.css'
import { hospitalToday } from '../../../core/dates/hospitalDate'
import type { AuditAnswer, AuditTemplate, FindingDialogValues, QualityAudit } from './auditTypes'
import type { ReactNode } from 'react'
import type { IconType } from '../../../design-system/types'

const L = (en: boolean, el: string, english: string) => (en ? english : el)
const pick = (pair: string[], en: boolean) => pair[en ? 1 : 0]
const RESULT_SHORT: Record<string, string[]> = { yes: ['Ναι', 'Yes'], partial: ['Μερική', 'Partial'], no: ['Όχι', 'No'], na: ['Δ/Ε', 'N/A'] }
const isUuid = (value: unknown) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value || ''))

// Running an audit: the opening meeting, the questionnaire by chapter (one
// select per question, a comment, the evidence seen and attachments, a class for
// every «Μερική» / «Μη συμμόρφωση»), the score per chapter and overall, the
// findings (and CAPA) the answers become, and the closing meeting. Laid out for
// a tablet: one question per card, large controls, the save bar in view.
export function AuditRunTab({ record, setRecord, organizationId, canManage, finalized, language, actor, notify, userId }: { record: QualityAudit, setRecord: Dispatch<SetStateAction<QualityAudit | null>>, organizationId: string | null | undefined, canManage: boolean, finalized: boolean, language: string, actor: AuditActor, notify: FeedbackContextValue['notify'], userId?: string }) {
  const en = language === 'en'
  const { goTo } = useContextualNavigation('/quality')
  const { templates } = useAuditTemplates(organizationId)
  const template = templates.find(item => item.id === record.templateId) || null
  // The other standards of the same audit: each one's questionnaire (the hospital's copy, else the library's).
  // Other questionnaires combined into the audit: the ones picked by name, then (older audits) one per extra standard.
  const others = useMemo(() => {
    const picked = (record.extraTemplateIds || []).map((id: string) => templates.find(item => item.id === id)).filter(Boolean) as AuditTemplate[]
    const byStandard = (record.standards || []).filter((value: string) => value !== record.standard && !picked.some((item: AuditTemplate) => item.standard === value)).map((standard: string) => templates.find(item => item.standard === standard && !item.isSystem && item.active !== false) || templates.find(item => item.standard === standard)).filter(Boolean) as AuditTemplate[]
    return [...picked, ...byStandard].filter(item => item.id !== record.templateId)
  }, [record.extraTemplateIds, record.standards, record.standard, record.templateId, templates])
  const [allAreas, setAllAreas] = useState(false)
  const stored = useMemo(() => record.checklist || [], [record.checklist])
  // A planned audit opens with its questionnaire for the department and the chapters in scope.
  const initial = useMemo(() => (stored.length || (!template && !others.length) ? stored : questionsForStandards([template, ...others], { department: record.department, scope: record.clausesScope, allAreas })), [stored, template, others, record.department, record.clausesScope, allAreas])
  const [rows, setRows] = useState<AuditAnswer[]>(initial)
  const [meetings, setMeetings] = useState(() => meetingState(record))
  // A questionnaire of several chapters opens on the first chapter still to answer, one chapter at a time.
  const [standardView, setStandardView] = useState(() => firstOpenView(initial).standard)
  const [chapter, setChapter] = useState(() => firstOpenView(initial).chapter)
  const [openOnly, setOpenOnly] = useState(false)
  const [attachmentsOf, setAttachmentsOf] = useState<string | null | undefined>(null)
  const [notesOpen, setNotesOpen] = useState(() => new Set())
  const [guideOpen, setGuideOpen] = useState(() => new Set())
  const [adHoc, setAdHoc] = useState('')
  const [saving, setSaving] = useState(false)
  const [findingFor, setFindingFor] = useState<AuditAnswer | null>(null)
  // A file or a finding asked for on a row that is not saved yet: the audit saves first, then it opens on the saved row.
  const [pendingOpen, setPendingOpen] = useState<{ kind: string, key: string } | null>(null)
  useEffect(() => { setRows(initial) }, [initial])
  useEffect(() => { setMeetings(meetingState(record)) }, [record])
  const open = canManage && !finalized && record.status !== 'cancelled'
  // A questionnaire that is fully answered and saved is locked until Edit is pressed.
  const [unlocked, setUnlocked] = useState(false)
  // Like every record: once answers are saved the questionnaire is locked; «⋯ → Edit» opens it.
  const lockedDone = open && !unlocked && stored.some((row: AuditAnswer) => row.answer)
  const editable = open && !lockedDone
  const dirty = JSON.stringify(rows) !== JSON.stringify(stored) || JSON.stringify(meetings) !== JSON.stringify(meetingState(record))
  const score = auditScore(rows)
  const toClassify = unclassified(rows)
  const toRaise = awaitingFinding(rows)
  const chapters = score.chapters
  const shownChapters = standardView === 'all' && score.standards.length > 1 ? [] : chapters.filter(item => standardView === 'all' || item.standard === standardView)
  const visible = rows.map((row: AuditAnswer, index: number) => ({ row, index })).filter(({ row }) => (standardView === 'all' || (row.standard || '') === standardView) && (chapter === 'all' || chapterKey(row) === chapter) && (!openOnly || !row.answer || (needsClass(row) && (!row.findingClass || !row.findingId))))
  const chapterAt = shownChapters.findIndex(item => item.key === chapter)
  const nextChapter = chapter !== 'all' && chapterAt >= 0 ? shownChapters[chapterAt + 1] : null
  const setRow = (index: number, next: Partial<AuditAnswer>) => setRows((current: AuditAnswer[]) => current.map((row: AuditAnswer, at) => (at === index ? { ...row, ...next, ...(next.answer !== undefined && !classesFor(next.answer).includes(row.findingClass as string) ? { findingClass: '' } : {}) } : row)))
  const rowKey = (row: AuditAnswer) => `${row.standard || ''}|${row.templateQuestionId || ''}|${row.position}`
  useEffect(() => {
    if (!pendingOpen) return
    const hit = rows.find((row: AuditAnswer) => isSavedRow(row, organizationId) && rowKey(row) === pendingOpen.key)
    if (!hit) return
    if (pendingOpen.kind === 'files') setAttachmentsOf(hit.id); else setFindingFor(hit)
    setPendingOpen(null)
  }, [rows, pendingOpen, organizationId])
  const complete = rows.length > 0 && score.overall.unanswered === 0 && toClassify.length === 0

  async function persist(next: QualityAudit, message: string) {
    setSaving(true)
    try {
      const saved = await saveQualityRecord('audits', organizationId, next)
      setRecord(saved as QualityAudit)
      setUnlocked(false)
      if (message) notify?.(message, 'success')
      return saved
    } catch (error) {
      console.error(error)
      notify?.(L(en, 'Δεν ήταν δυνατή η αποθήκευση της επιθεώρησης.', 'The audit could not be saved.'), 'error')
      return null
    } finally { setSaving(false) }
  }
  const openOnRow = async (row: AuditAnswer, kind: string) => {
    if (kind === 'files' && attachmentsOf === row.id) { setAttachmentsOf(null); return }
    if (isSavedRow(row, organizationId) && !dirty) { if (kind === 'files') setAttachmentsOf(row.id); else setFindingFor(row); return }
    // Unsaved: save the audit (the answers so far), then open on the saved row.
    const key = rowKey(row)
    const saved = await save()
    if (saved) setPendingOpen({ kind, key })
  }
  const history = (action: string, extra: Record<string, unknown> = {}) => [{ at: new Date().toISOString(), action, actor: actor?.name || '', ...extra }, ...(record.history || [])]
  const withMeetings = (base: QualityAudit) => ({ ...base, openingMeeting: meetings.opening, closingMeeting: meetings.closing, conclusion: meetings.conclusion, auditeeRepresentative: meetings.representative })
  // «⋯» on the questionnaire card: edit, and complete once every answer is in (as on every record).
  const menuItems = lockedDone ? [
    { id: 'edit', label: L(en, 'Επεξεργασία', 'Edit'), icon: Pencil, onClick: () => setUnlocked(true) },
    { id: 'finish', label: L(en, 'Ολοκλήρωση επιθεώρησης', 'Complete audit'), icon: CheckCircle2, disabled: !complete || saving, onClick: () => finish() },
  ] : []
  const save = () => persist(withMeetings({ ...record, checklist: rows, status: record.status === 'planned' && (rows.some((row: AuditAnswer) => row.answer) || meetings.opening.date) ? 'inProgress' : record.status, history: history('recordUpdated') }), L(en, 'Η επιθεώρηση αποθηκεύτηκε.', 'Audit saved.'))
  const finish = () => persist(withMeetings({ ...record, checklist: rows, status: 'completed', completedDate: meetings.closing.date || record.completedDate || hospitalToday(), history: history('auditCompleted') }), L(en, 'Η επιθεώρηση ολοκληρώθηκε.', 'Audit completed.'))
  const addQuestion = () => {
    const text = adHoc.trim()
    if (!text) return
    const picked = chapters.find(item => item.key === chapter)
    const ref = picked?.ref || ''
    setRows(current => [...current, { ...adHocRow(text, { chapterRef: ref, clauseRef: ref, chapterTitle: picked?.title || '', position: current.length + 1 }), standard: picked?.standard || (standardView !== 'all' ? standardView : record.standard || '') }])
    setAdHoc('')
  }

  // One answer becomes a finding (and, when asked, its CAPA); the answer keeps the finding's code.
  async function raise(row: AuditAnswer, { owner, dueDate, findingClass, withCapa, capaOwner, capaDueDate }: FindingDialogValues) {
    setSaving(true)
    try {
      const draft = findingDraftFromAnswer(record, { ...row, findingClass }, { language, owner, dueDate })
      const finding = await createQualityRecord('findings', organizationId, { ...draft, reportedByLabel: actor?.name || '', history: [{ at: new Date().toISOString(), action: 'findingCreated', actor: actor?.name || '' }] }, userId)
      let capa = null
      if (withCapa) capa = await createQualityRecord('capas', organizationId, { ...capaDraftFromFinding(finding, { owner: capaOwner || owner, dueDate: capaDueDate || dueDate, language }), history: [{ at: new Date().toISOString(), action: 'capaAssigned', actor: actor?.name || '' }] }, userId)
      const next = rows.map((item: AuditAnswer) => (item.id === row.id ? { ...item, findingClass, findingId: finding.id } : item))
      setRows(next)
      await persist(withMeetings({ ...record, checklist: next, history: history('findingCreated') }), capa ? L(en, `Δημιουργήθηκαν το εύρημα ${finding.id} και η διορθωτική ενέργεια ${capa.id}.`, `Finding ${finding.id} and corrective action ${capa.id} created.`) : L(en, `Δημιουργήθηκε το εύρημα ${finding.id}.`, `Finding ${finding.id} created.`))
      setFindingFor(null)
    } catch (error) {
      console.error(error)
      notify?.(L(en, 'Δεν ήταν δυνατή η δημιουργία του ευρήματος.', 'The finding could not be created.'), 'error')
    } finally { setSaving(false) }
  }
  // Every classified answer without a finding becomes one, with the class's due date.
  async function raiseAll() {
    if (!toRaise.length || saving) return
    setSaving(true)
    try {
      const codes = new Map()
      for (const row of toRaise) {
        const finding = await createQualityRecord('findings', organizationId, { ...findingDraftFromAnswer(record, row, { language }), reportedByLabel: actor?.name || '', history: [{ at: new Date().toISOString(), action: 'findingCreated', actor: actor?.name || '' }] }, userId)
        codes.set(row.id, finding.id)
      }
      const next = rows.map((item: AuditAnswer) => (codes.has(item.id) ? { ...item, findingId: codes.get(item.id) } : item))
      setRows(next)
      await persist(withMeetings({ ...record, checklist: next, history: history('findingCreated') }), L(en, `Δημιουργήθηκαν ${codes.size} ευρήματα.`, `${codes.size} findings created.`))
    } catch (error) {
      console.error(error)
      notify?.(L(en, 'Δεν ήταν δυνατή η δημιουργία των ευρημάτων.', 'The findings could not be created.'), 'error')
    } finally { setSaving(false) }
  }

  if (!rows.length && !editable) return <div className="record-section"><SectionHeader title={L(en, 'Ερωτηματολόγιο', 'Questionnaire')} /><div className="inline-empty">{L(en, 'Η επιθεώρηση δεν έχει ερωτήσεις.', 'This audit has no questions.')}</div></div>
  const area = record.department ? departmentArea(record.department) : ''
  return <div className="record-section audit-run">
    <p className="quality-summary-line quality-record-line">
      <span className={score.overall.rate != null && score.overall.rate < 70 ? 'is-late' : undefined}>{L(en, 'Συμμόρφωση', 'Compliance')} <b>{score.overall.rate == null ? '—' : `${score.overall.rate}%`}</b></span>
      <span><b>{score.overall.answered}/{score.overall.total}</b> {L(en, 'απαντήθηκαν', 'answered')}</span>
      <span><b>{score.overall.partial}</b> {L(en, 'μερική', 'partial')}</span>
      <span className={score.overall.no ? 'is-late' : undefined}><b>{score.overall.no}</b> {L(en, 'μη συμμόρφωση', 'nonconformity')}</span>
      <span><b>{score.overall.na}</b> {L(en, 'δεν εφαρμόζεται', 'not applicable')}</span>
      {score.criticalFailed > 0 && <span className="is-late"><b>{score.criticalFailed}</b> {L(en, 'κρίσιμες σε μη συμμόρφωση', 'critical not met')}</span>}
    </p>
    {score.standards.length > 1 && <div className="audit-chapter-strip audit-standard-strip" role="group" aria-label={L(en, 'Πρότυπα', 'Standards')}>
      <button type="button" className={standardView === 'all' ? 'is-active' : ''} onClick={() => { setStandardView('all'); setChapter('all') }}><strong>{L(en, 'Όλα τα πρότυπα', 'All standards')}</strong><small>{score.overall.rate == null ? '—' : `${score.overall.rate}%`}</small></button>
      {score.standards.map(item => <button type="button" key={item.standard || 'none'} className={`${standardView === item.standard ? 'is-active' : ''} is-${item.rate == null ? 'neutral' : meterTone(item.rate)}`} onClick={() => { setStandardView(item.standard); setChapter('all') }}><strong>{standardShort(item.standard) || '—'}</strong><small>{item.rate == null ? `${item.answered}/${item.total}` : `${item.rate}%`}</small></button>)}
    </div>}
    {shownChapters.length > 1 && <div className="audit-chapter-strip" role="group" aria-label={L(en, 'Κεφάλαια', 'Chapters')}>
      <button type="button" className={chapter === 'all' ? 'is-active' : ''} onClick={() => setChapter('all')}><LayoutGrid size={16} aria-hidden="true" /><span><strong>{L(en, 'Όλα', 'All')}</strong><small>{score.overall.rate == null ? '—' : `${score.overall.rate}%`}</small></span></button>
      {shownChapters.map(item => <button type="button" key={item.key} className={`${chapter === item.key ? 'is-active' : ''} is-${item.rate == null ? 'neutral' : meterTone(item.rate)}`} title={item.title} onClick={() => setChapter(item.key)}>{chapterIcon(item.ref)}<span><strong>{item.title || item.ref || '—'}</strong><small>{item.rate == null ? `${item.answered}/${item.total}` : `${item.rate}%`}</small></span></button>)}
    </div>}

    <MeetingLine title={L(en, 'Εναρκτήρια σύσκεψη', 'Opening meeting')} summary={[meetings.opening.date && formatDay(meetings.opening.date, language), meetings.representative, meetings.opening.attendees].filter(Boolean).join(' · ')} language={language}>
      <FormGrid columns={3}>
        <ManualDateField label={L(en, 'Ημερομηνία', 'Date')} value={meetings.opening.date} onChange={date => setMeetings(current => ({ ...current, opening: { ...current.opening, date } }))} disabled={!editable} />
        <Field label={L(en, 'Εκπρόσωπος του τμήματος', 'Auditee representative')}><input value={meetings.representative} disabled={!editable} onChange={event => setMeetings(current => ({ ...current, representative: event.target.value }))} /></Field>
        <Field label={L(en, 'Παρόντες', 'Attendees')}><input value={meetings.opening.attendees} disabled={!editable} onChange={event => setMeetings(current => ({ ...current, opening: { ...current.opening, attendees: event.target.value } }))} /></Field>
      </FormGrid>
    </MeetingLine>

    <SectionHeader title={L(en, `Ερωτηματολόγιο${record.templateTitle ? ` · ${record.templateTitle}` : ''}`, `Questionnaire${record.templateTitle ? ` · ${record.templateTitle}` : ''}`)}
      subtitle={!stored.length && template ? L(en, `${rows.length} ερωτήσεις για ${area ? `την περιοχή «${areaLabel(area, language)}»` : 'όλο τον οργανισμό'}${record.clausesScope?.length ? ` και τα κεφάλαια ${record.clausesScope.join(', ')}` : ''}. Αποθηκεύονται με την πρώτη αποθήκευση.`, `${rows.length} questions for ${area ? `the «${areaLabel(area, language)}» area` : 'the whole organization'}${record.clausesScope?.length ? ` and chapters ${record.clausesScope.join(', ')}` : ''}. Kept on the first save.`) : undefined}
      actions={<div className="audit-run-filters">
        {menuItems.length > 0 && <OverflowMenu items={menuItems} />}
        {!stored.length && template && area && <CheckboxField label={L(en, 'Και οι ερωτήσεις άλλων περιοχών', 'Include other areas')} checked={allAreas} onChange={setAllAreas} />}
        <CheckboxField label={L(en, 'Μόνο ό,τι εκκρεμεί', 'Only what is open')} checked={openOnly} onChange={setOpenOnly} />
      </div>} />
    {!rows.length && <div className="inline-empty">{template ? L(en, 'Καμία ερώτηση για αυτό το πεδίο.', 'No question for this scope.') : L(en, 'Η επιθεώρηση δεν έχει ερωτηματολόγιο· ορίστε το στον «Σχεδιασμό» ή προσθέστε ερωτήσεις εδώ.', 'This audit has no questionnaire; set one in «Planning» or add questions here.')}</div>}
    <ol className="audit-questions">
      {visible.map(({ row, index }) => {
        const classes = classesFor(row.answer as string)
        const first = index === 0 || chapterKey(rows[index - 1]) !== chapterKey(row)
        return <li key={row.id || index} className={`audit-question is-${row.answer || 'open'}`}>
          {first && chapter === 'all' && row.chapterRef && <h4 className="audit-chapter-title">{score.standards.length > 1 && row.standard ? `${standardShort(row.standard)} · ` : ''}{row.chapterRef}{row.chapterTitle ? ` · ${row.chapterTitle}` : ''}</h4>}
          <div className="audit-question-head">
            {row.clauseRef && <span className="audit-clause">{row.clauseRef}</span>}
            <strong>{en ? row.itemEn || row.item : row.item}</strong>
            {row.findingId && <button type="button" className="audit-finding-chip" disabled={dirty} title={dirty ? L(en, 'Αποθηκεύστε πρώτα', 'Save first') : L(en, 'Άνοιγμα ευρήματος', 'Open the finding')} onClick={() => goTo(`/quality/findings/${row.findingId}`, { tab: 'checklist' })}><SearchCheck size={12} /> {L(en, 'Εύρημα', 'Finding')}</button>}
            {row.critical && <StatusBadge tone="danger">{L(en, 'Κρίσιμη', 'Critical')}</StatusBadge>}
            {row.adHoc && <StatusBadge tone="neutral">{L(en, 'Επιπλέον ερώτηση', 'Added question')}</StatusBadge>}
            {Number(row.weight) > 1 && <StatusBadge tone="info">{L(en, `βάρος ${row.weight}`, `weight ${row.weight}`)}</StatusBadge>}
            {(row.guidance || row.evidenceRequired) && <button type="button" className="audit-info" aria-expanded={guideOpen.has(row.id)} title={L(en, 'Οδηγία και τεκμήρια', 'Guidance and evidence')} onClick={() => setGuideOpen(current => { const next = new Set(current); if (next.has(row.id)) next.delete(row.id); else next.add(row.id); return next })}><Info size={14} /></button>}
          </div>
          {(row.guidance || row.evidenceRequired) && guideOpen.has(row.id) && <p className="audit-question-guide">{row.guidance && <span>{row.guidance}</span>}{row.evidenceRequired && <span><b>{L(en, 'Τεκμήρια:', 'Evidence:')}</b> {row.evidenceRequired}</span>}</p>}
          <div className="audit-answer-buttons" role="radiogroup" aria-label={L(en, 'Αποτέλεσμα', 'Result')}>
            {AUDIT_RESULTS.map(item => <button key={item.value} type="button" role="radio" aria-checked={row.answer === item.value} className={`is-${item.tone}${row.answer === item.value ? ' is-on' : ''}`} disabled={!editable} title={pick(item.label, en)}
              onClick={() => setRow(index, { answer: row.answer === item.value ? '' : item.value })}>{pick(RESULT_SHORT[item.value], en)}</button>)}
          </div>
          <div className="audit-answer-tools">
            {!(needsClass(row) || row.note || row.evidence) && <button type="button" className="audit-answer-link" aria-expanded={notesOpen.has(row.id)} title={L(en, 'Σχόλιο', 'Comment')} aria-label={L(en, 'Σχόλιο', 'Comment')} onClick={() => setNotesOpen(current => { const next = new Set(current); if (next.has(row.id)) next.delete(row.id); else next.add(row.id); return next })}><MessageSquare size={15} /></button>}
            <button type="button" className={`audit-answer-link${row.attachments?.length ? ' has-content' : ''}`} title={L(en, 'Αρχεία', 'Files')} aria-label={L(en, 'Αρχεία', 'Files')} onClick={() => openOnRow(row, 'files')} aria-expanded={attachmentsOf === row.id}><Paperclip size={15} />{row.attachments?.length ? row.attachments.length : null}</button>
          </div>
          {(needsClass(row) || row.findingClass || row.findingId) && <FormGrid columns={3} className="audit-answer-grid">
            <ChoiceField label={needsClass(row) ? L(en, 'Κατάταξη ευρήματος *', 'Finding class *') : L(en, 'Κατάταξη (προαιρετικά)', 'Class (optional)')} value={row.findingClass || ''} disabled={!editable || !classes.length || Boolean(row.findingId)} placeholder={classes.length ? L(en, 'Επιλέξτε', 'Choose') : '—'} options={FINDING_CLASSES.filter(item => classes.includes(item.value)).map(item => ({ value: item.value, label: pick(item.label, en) }))} onChange={findingClass => setRow(index, { findingClass })} />
            <div className="audit-answer-actions">
              {row.findingId
                ? <button type="button" className="quality-audit-finding-link" disabled={dirty} title={dirty ? L(en, 'Αποθηκεύστε πρώτα', 'Save first') : undefined} onClick={() => goTo(`/quality/findings/${row.findingId}`, { tab: 'checklist' })}>{L(en, 'Εύρημα', 'Finding')} {row.findingId}<ChevronRight size={13} /></button>
                : editable && row.findingClass && <Button variant="secondary" disabled={saving} onClick={() => openOnRow(row, 'finding')}><SearchCheck size={15} /> {L(en, 'Εύρημα / διορθωτική ενέργεια', 'Finding / corrective action')}</Button>}
            </div>
          </FormGrid>}
          {(needsClass(row) || row.note || row.evidence || notesOpen.has(row.id)) && <FormGrid columns={2} className="audit-answer-grid">
            <Field label={needsClass(row) ? L(en, 'Διαπίστωση *', 'What was found *') : L(en, 'Σχόλιο', 'Comment')}><textarea rows={2} value={row.note || ''} disabled={!editable} onChange={event => setRow(index, { note: event.target.value })} /></Field>
            <Field label={L(en, 'Τεκμήρια που εξετάστηκαν', 'Evidence examined')}><textarea rows={2} value={row.evidence || ''} disabled={!editable} onChange={event => setRow(index, { evidence: event.target.value })} placeholder={row.evidenceRequired || ''} /></Field>
          </FormGrid>}
          {attachmentsOf === row.id && <div className="audit-question-attachments">
            {isSavedRow(row, organizationId)
              ? <AttachmentField disabled={!editable} value={row.attachments || []} onChange={attachments => setRow(index, { attachments })} organizationId={organizationId} entityType="quality_audit_answer" entityId={row.id} accept="image/*,application/pdf" />
              : <p className="inline-empty">{L(en, 'Αποθηκεύστε πρώτα την επιθεώρηση για να επισυνάψετε φωτογραφίες και έγγραφα.', 'Save the audit first to attach photos and documents.')}</p>}
          </div>}
        </li>
      })}
    </ol>
    {nextChapter && <div className="audit-next-chapter"><Button variant="secondary" onClick={() => { setChapter(nextChapter.key); document.querySelector('.audit-run')?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }}>{L(en, 'Επόμενο κεφάλαιο', 'Next chapter')}: {nextChapter.ref}{nextChapter.title ? ` · ${nextChapter.title}` : ''} <ChevronRight size={15} /></Button></div>}
    {editable && <div className="audit-adhoc">
      <input aria-label={L(en, 'Επιπλέον ερώτηση (εκτός ερωτηματολογίου)', 'Additional question (not in the questionnaire)')} placeholder={L(en, 'Επιπλέον ερώτηση, εκτός ερωτηματολογίου…', 'Additional question, outside the questionnaire…')} value={adHoc} onChange={event => setAdHoc(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); addQuestion() } }} />
      <button type="button" className="audit-answer-link" disabled={!adHoc.trim()} onClick={addQuestion}><Plus size={15} /> {L(en, 'Προσθήκη', 'Add')}</button>
    </div>}

    {(toClassify.length > 0 || toRaise.length > 0 || rows.some((row: AuditAnswer) => row.findingId)) && <div className={`governance-banner ${toClassify.length || toRaise.length ? 'warning' : 'success'} quality-audit-findings`}><ClipboardCheck size={17} aria-hidden="true" /><span>{toClassify.length
      ? L(en, `${toClassify.length} απαντήσεις «Μερική» ή «Μη συμμόρφωση» χωρίς κατάταξη (Μείζον, Έλασσον, Παρατήρηση, Ευκαιρία βελτίωσης).`, `${toClassify.length} «Partial» or «Nonconformity» answers without a class.`)
      : toRaise.length ? L(en, `${toRaise.length} κατατεταγμένες απαντήσεις χωρίς εύρημα: ${[...new Set(toRaise.map(row => findingClassLabel(row.findingClass, language)))].join(', ')}.`, `${toRaise.length} classified answers without a finding.`)
      : L(en, 'Κάθε κατατεταγμένη απάντηση έχει το εύρημά της.', 'Every classified answer has its finding.')}</span>{canManage && !finalized && toRaise.length > 0 && !dirty && <Button disabled={saving} onClick={raiseAll}><FilePlus2 size={15} /> {L(en, 'Δημιουργία ευρημάτων', 'Create findings')}</Button>}</div>}

    <MeetingLine title={L(en, 'Καταληκτική σύσκεψη', 'Closing meeting')} summary={[meetings.closing.date && formatDay(meetings.closing.date, language), meetings.closing.attendees, meetings.conclusion].filter(Boolean).join(' · ')} language={language} defaultOpen={complete}>
      <FormGrid columns={3}>
        <ManualDateField label={L(en, 'Ημερομηνία', 'Date')} value={meetings.closing.date} onChange={date => setMeetings(current => ({ ...current, closing: { ...current.closing, date } }))} disabled={!editable} />
        <Field label={L(en, 'Παρόντες', 'Attendees')}><input value={meetings.closing.attendees} disabled={!editable} onChange={event => setMeetings(current => ({ ...current, closing: { ...current.closing, attendees: event.target.value } }))} /></Field>
        <Field label={L(en, 'Συμπέρασμα επιθεώρησης', 'Audit conclusion')}><textarea rows={2} value={meetings.conclusion} disabled={!editable} onChange={event => setMeetings(current => ({ ...current, conclusion: event.target.value }))} /></Field>
      </FormGrid>
    </MeetingLine>

    {editable && <div className="inline-edit-footer">
      {stored.some((row: AuditAnswer) => row.answer) && <Button variant="secondary" disabled={saving} onClick={() => { setRows(stored); setMeetings(meetingState(record)); setUnlocked(false) }}>{L(en, 'Ακύρωση', 'Cancel')}</Button>}
      <SaveButton loading={saving} disabled={!dirty || saving} onClick={save}>{L(en, 'Αποθήκευση', 'Save')}</SaveButton>
    </div>}
    {findingFor && <AuditFindingDialog row={findingFor} audit={record} language={language} saving={saving} onClose={() => setFindingFor(null)} onCreate={(values: FindingDialogValues) => raise(findingFor, values)} />}
  </div>
}

// A small symbol for the chapters of the basic questionnaire (any other chapter gets the list symbol).
const CHAPTER_ICONS: Record<string, IconType> = { ΑΣΦ: ShieldCheck, ΛΟΙ: Bug, ΕΞΟ: Wrench, ΤΕΚ: FileText, ΠΡΟ: Users, ΣΥΜ: AlertTriangle, ΠΑΡ: MessageSquare, ΔΙΕ: Globe }
const chapterIcon = (ref: string) => {
  const Icon = CHAPTER_ICONS[String(ref || '').trim().toUpperCase()]
  return Icon ? <Icon size={16} aria-hidden="true" /> : null
}

// What to open on: the first standard still to answer and its first chapter with an answer missing
// (one standard and one chapter at a time), or everything when nothing is open or there is one chapter.
const firstOpenView = (rows: AuditAnswer[]) => {
  const score = auditScore(rows)
  const standard = score.standards.length > 1 ? (score.standards.find(item => item.unanswered > 0)?.standard ?? 'all') : 'all'
  const chapters = score.chapters.filter(item => standard === 'all' || item.standard === standard)
  if (chapters.length < 2) return { standard, chapter: 'all' }
  return { standard, chapter: chapters.find(item => item.unanswered > 0)?.key || 'all' }
}

// A meeting on one line: its title and what was recorded, opening the fields on a click.
function MeetingLine({ title, summary, language, defaultOpen = false, children }: { title: string, summary: string, language: string, defaultOpen?: boolean, children: ReactNode }) {
  const en = language === 'en'
  const [open, setOpen] = useState(defaultOpen)
  const box = useRef<HTMLDivElement>(null)
  // The fields open under the line, often below the edge of the screen: bring them into view.
  useEffect(() => { if (open && !defaultOpen) box.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }, [open, defaultOpen])
  return <div className="audit-meeting" ref={box}>
    <button type="button" className="audit-meeting-line" aria-expanded={open} onClick={() => setOpen(!open)}><Users size={15} aria-hidden="true" /><strong>{title}</strong><span>{summary || L(en, 'δεν έχει καταγραφεί', 'not recorded')}</span><ChevronRight size={14} aria-hidden="true" /></button>
    {open && <div className="audit-meeting-fields">{children}</div>}
  </div>
}

const meetingState = (record: QualityAudit) => ({
  opening: { date: record.openingMeeting?.date || '', attendees: record.openingMeeting?.attendees || '' },
  closing: { date: record.closingMeeting?.date || '', attendees: record.closingMeeting?.attendees || '' },
  conclusion: record.conclusion || '',
  representative: record.auditeeRepresentative || '',
})
// In the cloud an answer can carry a finding or a file once it is saved (its id is the row's).
const isSavedRow = (row: AuditAnswer, organizationId: string | null | undefined) => !organizationId || isDemoDataEnvironment() || isUuid(row.id)
