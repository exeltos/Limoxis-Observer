import { useMemo } from 'react'
import { AlertTriangle, CalendarDays, ClipboardCheck, ShieldAlert, Trash2, Users } from 'lucide-react'
import { FormCard, FormGrid } from '../../../design-system/FormCard'
import { Field } from '../../../design-system/Field'
import { ChoiceField } from '../../../design-system/ChoiceField'
import { SearchableSelect } from '../../../design-system/SearchableSelect'
import { MultiSelect } from '../../../design-system/MultiSelect'
import { CheckboxField } from '../../../design-system/CheckboxField'
import { ManualDateField } from '../../../design-system/ManualDateField'
import { MonthField } from '../../../design-system/MonthField'
import { MoreSection } from '../../../design-system/MoreSection'
import { IconButton } from '../../../design-system/IconButton'
import { StatusBadge } from '../../../design-system/StatusBadge'
import { useEmployeesData } from '../../employees/useEmployeesData'
import { employeeName, employeeOptions } from '../../employees/peopleOptions'
import { QualityDepartmentField, departmentRef } from '../QualityFields'
import { AUDIT_BODIES, AUDIT_KINDS, AUDIT_STANDARDS, RISK_LEVELS, TEAM_ROLES, areaLabel, departmentArea, riskMonths, standardShort } from './auditStandards'
import { competenceWarnings, independenceIssues, templateChapters } from './auditModel'
import type { AuditDepartment, AuditTeamMember, AuditTemplate, AuditorCompetence, QualityAudit } from './auditTypes'
import type { ReactNode } from 'react'
import type { IconType } from '../../../design-system/types'

// The same titled group without the card: a heading over its fields, for fields inside a dialog.
function FlatSection({ title, hint, icon: Icon, children }: { title?: ReactNode, hint?: ReactNode, icon?: IconType, wide?: boolean, children?: ReactNode }) {
  return <section className="audit-flat-section">
    {(title || hint) && <header><strong>{Icon && <Icon size={15} aria-hidden="true" />}{title}</strong>{hint && <span>{hint}</span>}</header>}
    {children}
  </section>
}

const L = (en: boolean, el: string, english: string) => (en ? english : el)
const pick = (pair: string[], en: boolean) => pair[en ? 1 : 0]
const select = (en: boolean) => ({ emptyLabel: L(en, 'Δεν βρέθηκε', 'No match'), clearLabel: L(en, 'Καθαρισμός', 'Clear') })

// The audit's place in the programme: what is audited (department, standard,
// questionnaire, chapters in scope), when (a day, or a month still to fix),
// how often (by risk) and by whom (the team, with the independence and
// competence checks). The new-audit form and the planning dialog share it.
export function AuditPlanFields({ draft, setDraft, templates = [], competence, language, titleField = true, flat = false }: { draft: QualityAudit, setDraft: (update: (current: QualityAudit | null) => QualityAudit) => void, templates?: AuditTemplate[], competence: AuditorCompetence, language: string, titleField?: boolean, flat?: boolean }) {
  const Card = flat ? FlatSection : FormCard
  const en = language === 'en'
  const patch = (next: Partial<QualityAudit>) => setDraft(current => ({ ...current, ...next }))
  // Every active questionnaire: choosing one sets the standard (the basic one first, the library after it).
  const forStandard = templates.filter(item => item.active !== false).sort((a, b) => Number(b.key === 'core') - Number(a.key === 'core'))
  const questionnaire = templates.find(item => item.id === draft.templateId) || null
  const chapters = useMemo(() => templateChapters(questionnaire), [questionnaire])
  const chooseTemplate = (id: string) => {
    const chosen = templates.find(item => item.id === id)
    if (!chosen) return patch({ templateId: null, templateTitle: '', templateVersion: null, clausesScope: [] })
    patch({ templateId: chosen.id, templateTitle: chosen.title, templateVersion: chosen.version, standard: chosen.standard, clausesScope: [], scope: draft.scope || chosen.scope, checklistSource: `template:${chosen.id}`,
      title: draft.title || `${L(en, 'Επιθεώρηση', 'Audit')} ${standardShort(chosen.standard)}${draft.department ? ` — ${draft.department}` : ''}` })
  }
  const month = String(draft.plannedDate || '').slice(0, 7)
  // An audit whose questions did not come from the library (or from a questionnaire no longer in it) shows what it has, not «Choose».
  const ownQuestions = (draft.checklist || []).length
  const current = !questionnaire && (draft.templateTitle || ownQuestions) ? (draft.templateTitle || L(en, `Δικές της ερωτήσεις · ${ownQuestions}`, `Its own questions · ${ownQuestions}`)) : ''
  return <>
    <Card title={L(en, 'Επιθεώρηση', 'Audit')} icon={ClipboardCheck}>
      <FormGrid columns={3}>
        {titleField && <Field label={L(en, 'Τίτλος *', 'Title *')}><input value={en ? draft.titleEn || draft.title : draft.title} onChange={event => patch(en ? { titleEn: event.target.value } : { title: event.target.value })} /></Field>}
        <QualityDepartmentField value={departmentRef(draft)} onChange={patch} />
        <ChoiceField label={L(en, 'Είδος επιθεώρησης', 'Kind of audit')} value={draft.auditType || 'internal'} options={AUDIT_KINDS.map(item => ({ value: item.value, label: pick(item.label, en) }))} onChange={value => patch({ auditType: value })} />
      </FormGrid>
    </Card>
    <Card title={L(en, 'Ερωτηματολόγιο', 'Questionnaire')} icon={ShieldAlert} hint={questionnaire ? L(en, `${questionnaire.questions.length} ερωτήσεις · περιοχή τμήματος: ${areaLabel(draft.department ? departmentArea(draft.department) : '', language) || 'όλες'}`, `${questionnaire.questions.length} questions · department area: ${areaLabel(draft.department ? departmentArea(draft.department) : '', language) || 'all'}`) : undefined}>
      <FormGrid columns={2}>
        <SearchableSelect label={L(en, 'Ερωτηματολόγιο', 'Questionnaire')} value={draft.templateId || ''} onChange={chooseTemplate} placeholder={current || (forStandard.length ? L(en, 'Επιλέξτε ερωτηματολόγιο', 'Choose a questionnaire') : L(en, 'Κανένα για αυτό το πρότυπο', 'None for this standard'))}
          options={forStandard.map(item => ({ value: item.id, label: item.title, description: `${item.isSystem ? L(en, 'Βιβλιοθήκη πλατφόρμας', 'Platform library') : L(en, 'Του νοσοκομείου', 'Hospital copy')} · ${L(en, 'έκδοση', 'version')} ${item.version} · ${item.questions.length} ${L(en, 'ερωτήσεις', 'questions')}` }))} {...select(en)} />
        <MultiSelect label={L(en, 'Επιπλέον ερωτηματολόγια', 'More questionnaires')} tags options={forStandard.filter(item => item.id !== draft.templateId).map(item => ({ value: item.id, label: item.title }))} selected={draft.extraTemplateIds || []} onChange={value => patch({ extraTemplateIds: value })}
          placeholder={L(en, 'Μόνο το κύριο ερωτηματολόγιο', 'The main questionnaire only')} searchPlaceholder={L(en, 'Αναζήτηση ερωτηματολογίου', 'Search questionnaire')} emptyLabel={L(en, 'Δεν βρέθηκε', 'No match')} selectAllLabel={L(en, 'Επιλογή όλων', 'Select all')} clearAllLabel={L(en, 'Καθαρισμός', 'Clear')} countLabel={count => L(en, `${count} ερωτηματολόγια`, `${count} questionnaires`)} />
      </FormGrid>
      <MoreSection moreLabel={L(en, 'Πρότυπο και κεφάλαια', 'Standard and chapters')} lessLabel={L(en, 'Λιγότερα', 'Less')}>
        <FormGrid columns={3}>
        <ChoiceField label={L(en, 'Πρότυπο', 'Standard')} value={draft.standard || ''} options={AUDIT_STANDARDS.map(item => ({ value: item.value, label: pick(item.label, en) }))} onChange={value => patch({ standard: value, ...(questionnaire && questionnaire.standard !== value ? { templateId: null, templateTitle: '', templateVersion: null, clausesScope: [] } : {}) })} />
        <MultiSelect label={L(en, 'Κεφάλαια στο πεδίο', 'Chapters in scope')} disabled={!chapters.length} tags options={chapters.map(chapter => ({ value: chapter.ref, label: `${chapter.ref} · ${chapter.title}` }))} selected={draft.clausesScope || []} onChange={value => patch({ clausesScope: value })}
          placeholder={L(en, 'Όλο το ερωτηματολόγιο', 'The whole questionnaire')} searchPlaceholder={L(en, 'Αναζήτηση κεφαλαίου', 'Search chapter')} emptyLabel={L(en, 'Δεν βρέθηκε', 'No match')} selectAllLabel={L(en, 'Επιλογή όλων', 'Select all')} clearAllLabel={L(en, 'Καθαρισμός', 'Clear')} countLabel={count => L(en, `${count} κεφάλαια`, `${count} chapters`)} />

        </FormGrid>
      </MoreSection>
    </Card>
    <Card title={L(en, 'Προγραμματισμός', 'Planning')} icon={CalendarDays} hint={L(en, `Συχνότητα κατά τον κίνδυνο: κάθε ${riskMonths(draft.riskLevel || 'medium')} μήνες`, `Frequency by risk: every ${riskMonths(draft.riskLevel || 'medium')} months`)}>
      <FormGrid columns={3}>
        {draft.plannedMonthOnly
          ? <MonthField label={L(en, 'Προγραμματισμένος μήνας', 'Planned month')} value={month} years={3} onChange={value => patch({ plannedDate: value ? `${value}-01` : '' })} />
          : <ManualDateField label={L(en, 'Προγραμματισμένη ημερομηνία', 'Planned date')} value={draft.plannedDate || ''} onChange={value => patch({ plannedDate: value })} />}
        <CheckboxField label={L(en, 'Μόνο μήνας (η ημέρα ορίζεται αργότερα)', 'Month only (day fixed later)')} checked={Boolean(draft.plannedMonthOnly)} onChange={value => patch({ plannedMonthOnly: value, plannedDate: value && draft.plannedDate ? `${String(draft.plannedDate).slice(0, 7)}-01` : draft.plannedDate })} />
      </FormGrid>
    </Card>
    <div className="audit-plan-more"><MoreSection moreLabel={L(en, 'Περισσότερα: κίνδυνος, φορέας, διάρκεια, αναφορά, σημειώσεις', 'More: risk, carried out by, duration, report, notes')} lessLabel={L(en, 'Λιγότερα', 'Less')}>
    <Card title={L(en, 'Εκτέλεση και αναφορά', 'Execution and report')} icon={ClipboardCheck}>
      <FormGrid columns={3}>
        <ChoiceField label={L(en, 'Κίνδυνος (συχνότητα)', 'Risk (frequency)')} value={draft.riskLevel || 'medium'} options={RISK_LEVELS.map(item => ({ value: item.value, label: `${pick(item.label, en)} · ${L(en, `κάθε ${item.months} μήνες`, `every ${item.months} months`)}` }))} onChange={value => patch({ riskLevel: value, frequencyMonths: riskMonths(value) })} />
        <ChoiceField label={L(en, 'Φορέας', 'Carried out by')} value={draft.auditBody || ''} placeholder={L(en, 'Επιλέξτε', 'Choose')} options={AUDIT_BODIES.map(item => ({ value: item.value, label: pick(item.label, en) }))} onChange={value => patch({ auditBody: value })} />
        <Field label={L(en, 'Διάρκεια (ημέρες)', 'Duration (days)')}><input type="number" min="0" max="60" value={draft.durationDays ?? ''} onChange={event => patch({ durationDays: event.target.value === '' ? null : Number(event.target.value) })} /></Field>
        <ManualDateField label={L(en, 'Η αναφορά στάλθηκε στο τμήμα', 'Report sent to the department')} value={draft.reportSentOn || ''} onChange={value => patch({ reportSentOn: value })} />
        <ManualDateField label={L(en, 'Προθεσμία διορθώσεων', 'Deadline for corrections')} value={draft.correctionsDueOn || ''} onChange={value => patch({ correctionsDueOn: value })} />
        <Field label={L(en, 'Σημειώσεις', 'Notes')}><textarea rows={2} value={draft.notes || ''} onChange={event => patch({ notes: event.target.value })} /></Field>
      </FormGrid>
    </Card>
    </MoreSection></div>
    <AuditTeamField flat={flat} team={draft.team || []} department={{ id: draft.departmentId, name: draft.department }} competence={competence} language={language} onChange={(team: AuditTeamMember[]) => patch({ team, leadAuditor: team.find((member: AuditTeamMember) => member.role === 'lead')?.name || '' })} />
  </>
}

// The team: employees (picked from the staff) or external auditors (a typed
// name), each with a role; one lead. Under it, the independence and competence checks.
export function AuditTeamField({ team = [], department = {}, competence, language, onChange, flat = false }: { team?: AuditTeamMember[], department?: AuditDepartment, competence: AuditorCompetence, language: string, onChange: (team: AuditTeamMember[]) => void, flat?: boolean }) {
  const Card = flat ? FlatSection : FormCard
  const en = language === 'en'
  const { data: staff = [] } = useEmployeesData()
  const { options, near } = useMemo(() => employeeOptions(staff as never[], language, [department.name].filter(Boolean) as never[]), [staff, language, department.name])
  const taken = new Set(team.map(member => String(member.employeeId || '')))
  const add = (value: string) => {
    if (!value) return
    const employee = staff.find(item => String(item.dbId || item.id) === String(value))
    const role = team.some(member => member.role === 'lead') ? 'member' : 'lead'
    const member = employee
      ? { id: null, role, employeeId: String(employee.dbId || employee.id), name: employeeName(employee as never), external: false, department: employee.department || '', departmentId: employee.departmentId || null }
      : { id: null, role, employeeId: null, name: String(value).trim(), external: true, affiliation: '' }
    if (member.name) onChange([...team, member])
  }
  const set = (index: number, next: Partial<AuditTeamMember>) => onChange(team.map((member, at) => (at === index ? { ...member, ...next } : next.role === 'lead' && member.role === 'lead' ? { ...member, role: 'member' } : member)))
  const issues = independenceIssues(team, department)
  const untrained = competence ? competenceWarnings(team, competence) : []
  return <Card wide title={L(en, 'Ομάδα επιθεώρησης', 'Audit team')} icon={Users} hint={L(en, 'Εργαζόμενοι ή εξωτερικοί επιθεωρητές (πληκτρολογήστε το όνομα).', 'Employees, or external auditors (type the name).')}>
    {team.length > 0 && <ul className="audit-team-list">
      {team.map((member, index) => <li key={member.id || `${member.name}-${index}`}>
        <span className="audit-team-name"><strong>{member.name}</strong><small>{member.external ? [L(en, 'Εξωτερικός', 'External'), member.affiliation].filter(Boolean).join(' · ') : member.department || ''}</small></span>
        <ChoiceField label={L(en, 'Ρόλος', 'Role')} value={member.role || 'member'} options={TEAM_ROLES.map(item => ({ value: item.value, label: pick(item.label, en) }))} onChange={role => set(index, { role })} />
        {member.external ? <Field label={L(en, 'Φορέας / ιδιότητα', 'Organization / capacity')}><input value={member.affiliation || ''} onChange={event => set(index, { affiliation: event.target.value })} /></Field> : <span className="audit-team-flags">
          {issues.find(issue => issue.member === member) && <StatusBadge tone={issues.find(issue => issue.member === member)?.level === 'block' ? 'danger' : 'warning'}>{L(en, 'Ίδιο τμήμα', 'Own department')}</StatusBadge>}
          {untrained.includes(member) && <StatusBadge tone="warning">{L(en, 'Χωρίς πιστοποίηση επιθεωρητή', 'No auditor certificate')}</StatusBadge>}
        </span>}
        <IconButton size="sm" tone="danger" label={L(en, `Αφαίρεση: ${member.name}`, `Remove: ${member.name}`)} onClick={() => onChange(team.filter((_, at) => at !== index))}><Trash2 size={14} /></IconButton>
      </li>)}
    </ul>}
    <FormGrid columns={3}>
      <SearchableSelect label={L(en, 'Προσθήκη επιθεωρητή', 'Add an auditor')} value="" options={options.filter(option => !taken.has(String(option.value)))} recentValues={near} onChange={add} allowCustom customLabel={text => L(en, `Εξωτερικός επιθεωρητής «${text}»`, `External auditor «${text}»`)} placeholder={L(en, 'Αναζήτηση προσωπικού ή όνομα εξωτερικού', 'Search staff or type an external name')} {...select(en)} />
    </FormGrid>
    {issues.length > 0 && <div className={`governance-banner ${issues.some(issue => issue.level === 'block') ? 'danger' : 'warning'} audit-team-banner`}><AlertTriangle size={16} aria-hidden="true" /><span>{issues.some(issue => issue.level === 'block')
      ? L(en, 'Ανεξαρτησία: ο επικεφαλής επιθεωρητής ανήκει στο τμήμα που επιθεωρείται. Ορίστε άλλον επικεφαλής για να αποθηκευτεί η επιθεώρηση.', 'Independence: the lead auditor belongs to the audited department. Choose another lead to save the audit.')
      : L(en, `Ανεξαρτησία: ${issues.map(issue => issue.member.name).join(', ')} ανήκει στο τμήμα που επιθεωρείται· μην επιθεωρήσει τις δικές του εργασίες.`, `Independence: ${issues.map(issue => issue.member.name).join(', ')} belongs to the audited department; they must not audit their own work.`)}</span></div>}
    {untrained.length > 0 && <div className="governance-banner warning audit-team-banner"><AlertTriangle size={16} aria-hidden="true" /><span>{L(en, `Επάρκεια: ${untrained.map(member => member.name).join(', ')} δεν έχει πιστοποιητικό ή εκπαίδευση «Επιθεωρητής» σε ισχύ.`, `Competence: ${untrained.map(member => member.name).join(', ')} has no valid «Auditor» certificate or training.`)}</span></div>}
  </Card>
}
