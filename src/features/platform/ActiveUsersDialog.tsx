import { useEffect, useMemo, useState, type ChangeEvent } from 'react'
import { AlertTriangle, CheckCircle2, FileSpreadsheet, KeyRound, Upload } from 'lucide-react'
import { ObserverDialog, DialogActions } from '../../design-system/ObserverDialog'
import { Button } from '../../design-system/Button'
import { MultiSelect } from '../../design-system/MultiSelect'
import { CanonicalTabs } from '../../design-system/CanonicalTabs'
import { ExportMenu } from '../../design-system/ExportMenu'
import { useFeedback } from '../../core/feedback/FeedbackContext'
import { roleLabel } from '../../core/permissions/roleLabels'
import { readSpreadsheet } from '../../core/import/spreadsheetImport'
import { downloadXlsx } from '../../core/export/xlsxExport'
import { ROLES } from './platformOrganizationShared'
import { useLaboratoryDepartment } from '../../core/workplace/useLaboratoryDepartment'
import { assignableRoles, roleAssignment } from '../../core/workplace/labDepartmentModel'
import { TEMPORARY_PASSWORD_DAYS, checkPerson, errorText, fold, markDuplicates, strongTemporaryPassword, isDivisionRole, mergeVerdicts, needsDepartment, planFile, USERNAME_RULES, type UsernameRule, previewCounts, resultsSheet, templateSheet } from './activeUsersModel'
import { loadDivisions } from '../interviews/interviewsService'
import { createActiveUsers, previewActiveUsers } from './activeUsersService'
import { ActiveUsersEmployeeList } from './ActiveUsersEmployeeList'
import type { EmployeeListState } from './ActiveUsersEmployeeList'
import type { RosterRow } from './bulkAccountsModel'
import './activeUsers.css'
import type { CheckedPerson, CreatedActiveUser, DepartmentChoice, FilePlan, PreviewPerson } from './activeUsersModel'

// Η φόρμα «Νέος ενεργός χρήστης».
type ActiveUserDraft = { fullName: string, email: string, username: string, role: string, departmentId: string, employeeCode: string, phone: string, passwordMode: string, password: string, divisionName: string, departmentIds: string[] }
// Ο οργανισμός και οι διευθύνσεις του, όσο τα διαβάζει το παράθυρο.
type ActiveUsersOrganization = { id: string, name?: string | null, code?: string | null }
type DivisionOption = { name: string, departments?: string[] }

const EMPTY: ActiveUserDraft = { fullName: '', email: '', username: '', role: 'department_user', departmentId: '', employeeCode: '', phone: '', passwordMode: 'random', password: '', divisionName: '', departmentIds: [] }
// Names offered for a new division; the hospital's own divisions come first.
const DIVISION_SUGGESTIONS = ['Νοσηλευτική Υπηρεσία', 'Διεύθυνση Λειτουργιών', 'Ιατρική Υπηρεσία', 'Διοικητική Υπηρεσία']

// «Ενεργοί με προσωρινό κωδικό» (Platform Owner only, in the hospital's record › «Χρήστες & ρόλοι»),
// with three tabs: «Ένας χρήστης» (single), «Από τη λίστα εργαζομένων» (list) and «Από Excel» (file).
// The accounts are created active with a temporary password per person, shown once here and in the
// Excel of the results; the user changes it at the first sign-in. «Αποστολή πρόσκλησης με email»
// sends the welcome e-mail, which never carries the password.
export function ActiveUsersDialog({ mode = 'single', organization, departments = [], roster = [], memberNames = [], language = 'el', onClose, onCreated }: { mode?: string, organization: ActiveUsersOrganization, departments?: DepartmentChoice[], roster?: RosterRow[], memberNames?: string[], language?: string, onClose: () => void, onCreated?: () => void }) {
  const en = language === 'en'
  const tx = (el: string, enText: string) => (en ? enText : el)
  const { confirm, notifyError } = useFeedback()
  const [draft, setDraft] = useState<ActiveUserDraft>(EMPTY)
  const labDepartmentId = useLaboratoryDepartment(organization?.id || null, { isDemo: false }).department?.id || null
  const [fileName, setFileName] = useState('')
  const [readError, setReadError] = useState('')
  const [plan, setPlan] = useState<FilePlan | null>(null)
  const [people, setPeople] = useState<PreviewPerson[] | null>(null)
  const [checking, setChecking] = useState(false)
  const [progress, setProgress] = useState<{ done: number, total: number } | null>(null)
  const [results, setResults] = useState<CreatedActiveUser[] | null>(null)
  const [downloaded, setDownloaded] = useState(false)
  const [singleError, setSingleError] = useState('')
  const [divisions, setDivisions] = useState<DivisionOption[]>([])
  const [fileRows, setFileRows] = useState<unknown[][] | null>(null)
  const [passwordMode, setPasswordMode] = useState('random')
  const [usernameRule, setUsernameRule] = useState<UsernameRule>('auto')
  // The role of a file row without one (owner, 14/12/2026): changed later in Users & roles where needed.
  const [defaultRole, setDefaultRole] = useState('department_user')
  // «Τον ορίζω εγώ» in the list and Excel tabs: one password for those sent (a file column can give one per row).
  const [customPassword, setCustomPassword] = useState('')
  const [tab, setTab] = useState(mode === 'file' || mode === 'list' ? mode : 'single')
  const [sendInvite, setSendInvite] = useState(true)
  const [listState, setListState] = useState<EmployeeListState>({ people: [], selectedCount: 0 })
  const [listIssues, setListIssues] = useState<Map<string, string>>(new Map())
  // The employees of the list: active, without an account.
  const employees = useMemo(() => roster.filter(row => row.accountState === 'none').map(row => ({ employeeId: row.employeeId, name: row.name, profession: row.profession, departmentId: row.departmentId, departmentName: row.departmentName, email: row.email, phone: row.phone || '' })), [roster])
  const memberNameSet = useMemo(() => new Set(memberNames.map(name => fold(name)).filter(Boolean)), [memberNames])

  // The hospital's divisions, to choose from (a name that is not there yet creates a new one).
  useEffect(() => {
    let active = true
    loadDivisions(organization.id).then(data => { if (active) setDivisions(data?.divisions || []) }).catch(() => { if (active) setDivisions([]) })
    return () => { active = false }
  }, [organization.id])
  const divisionNames = [...new Set([...divisions.map(item => item.name), ...DIVISION_SUGGESTIONS])]
  const passwordOptions = [
    { value: 'random', label: tx('Τυχαίος (προτείνεται)', 'Random (recommended)') },
    { value: 'phone', label: tx('Το κινητό του χρήστη', "The user's mobile number") },
    { value: 'custom', label: tx('Τον ορίζω εγώ', 'I set it myself') },
  ]
  // «Τον ορίζω εγώ» in the list tab: nothing is created until the password typed for all is strong enough.
  const customPasswordMissing = passwordMode === 'custom' && !strongTemporaryPassword(customPassword)
  const passwordRule = tx('Τουλάχιστον 12 χαρακτήρες, με κεφαλαίο, πεζό, αριθμό και σύμβολο.', 'At least 12 characters with an upper- and lower-case letter, a digit and a symbol.')

  const counts = useMemo(() => (people ? previewCounts(people) : { ok: 0, error: 0 }), [people])
  const ready = people ? people.filter((person: PreviewPerson) => person.status === 'ok') : []
  const created = results ? results.filter((row: CreatedActiveUser) => row.status === 'created') : []
  const busy = checking || Boolean(progress)

  async function verify(list: CheckedPerson[]) {
    setChecking(true)
    try {
      const clean = list.filter((person: CheckedPerson) => !person.errors.length)
      const verdicts = clean.length ? await previewActiveUsers(organization.id, clean) : []
      const merged = mergeVerdicts(list, verdicts)
      setPeople(merged)
      return merged
    } catch (error) {
      notifyError(error, 'load', { operation: 'platform_active_users_preview' })
      return null
    } finally {
      setChecking(false)
    }
  }

  async function pick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setReadError('')
    setPeople(null)
    setPlan(null)
    setFileName(file.name)
    try {
      const rows = await readSpreadsheet(file)
      setFileRows(rows)
      const next = planFile(rows, departments, en, passwordMode, sendInvite, customPassword, usernameRule, defaultRole)
      setPlan(next)
      if (!next.missingColumns.length && next.people.length) await verify(next.people)
    } catch (error) {
      setReadError((error as Error)?.message === 'SPREADSHEET_UNSUPPORTED_TYPE' ? tx('Επιλέξτε αρχείο .xlsx ή .csv.', 'Choose an .xlsx or .csv file.') : tx('Δεν ήταν δυνατή η ανάγνωση του αρχείου.', 'The file could not be read.'))
    }
  }

  // The password of the file's users can be changed after the file is chosen: the rows are read again.
  async function changeFileMode(mode: string, password = customPassword) {
    setPasswordMode(mode)
    if (!fileRows) return
    const next = planFile(fileRows, departments, en, mode, sendInvite, password, usernameRule, defaultRole)
    setPlan(next)
    setPeople(null)
    if (!next.missingColumns.length && next.people.length) await verify(next.people)
  }

  // «Όνομα χρήστη όταν λείπει»: the rows are read again with the chosen rule.
  async function changeUsernameRule(rule: UsernameRule) {
    setUsernameRule(rule)
    if (!fileRows) return
    const next = planFile(fileRows, departments, en, passwordMode, sendInvite, customPassword, rule, defaultRole)
    setPlan(next)
    setPeople(null)
    if (!next.missingColumns.length && next.people.length) await verify(next.people)
  }

  // «Ρόλος όταν λείπει»: the rows are read again with the chosen role.
  async function changeDefaultRole(role: string) {
    setDefaultRole(role)
    if (!fileRows) return
    const next = planFile(fileRows, departments, en, passwordMode, sendInvite, customPassword, usernameRule, role)
    setPlan(next)
    setPeople(null)
    if (!next.missingColumns.length && next.people.length) await verify(next.people)
  }

  // refused: people the server's check turned down, shown in the results as not created.
  async function run(list: CheckedPerson[], refused: CreatedActiveUser[] = []) {
    setProgress({ done: 0, total: list.length })
    try {
      const rows = list.length ? await createActiveUsers(organization.id, list.map(person => ({ ...person, sendInvite })), { onProgress: (done, total: number) => setProgress({ done, total }) }) : []
      setResults([...rows, ...refused])
      if (rows.some(row => row.status === 'created')) onCreated?.()
    } catch (error) {
      notifyError(error, 'save', { operation: 'platform_active_users_create' })
    } finally {
      setProgress(null)
    }
  }

  async function createSingle() {
    setSingleError('')
    // «Προϊστάμενος/Χρήστης Τμήματος» of the Laboratory department is the Laboratory head / staff (owner 10/12/2026).
    const assigned = needsDepartment(draft.role) ? roleAssignment(draft.role, draft.departmentId, labDepartmentId) : { role: draft.role, departmentId: draft.departmentId }
    const person = checkPerson({ ...draft, role: assigned.role, departmentId: assigned.departmentId || '', line: 1, department: '' }, departments)
    if (person.errors.length) {
      setSingleError(errorText(person.errors[0], en))
      return
    }
    const merged = await verify([person])
    const verdict = merged?.[0]
    if (!verdict) return
    if (verdict.status !== 'ok') {
      setSingleError(errorText(verdict.code, en))
      return
    }
    await run([verdict])
  }

  // «Από τη λίστα εργαζομένων»: the server checks the ticked people, creates those that pass and
  // shows the others as not created, with the reason (they are also greyed in the list).
  async function createFromList() {
    // The same e-mail or name twice among the people sent: both are refused (not the whole list).
    const list = markDuplicates(listState.people)
    if (!list.length) return
    setChecking(true)
    let merged: PreviewPerson[] | null = null
    try {
      const clean = list.filter(person => !person.errors.length)
      merged = mergeVerdicts(list, clean.length ? await previewActiveUsers(organization.id, clean) : [])
    } catch (error) {
      notifyError(error, 'load', { operation: 'platform_active_users_preview' })
    } finally {
      setChecking(false)
    }
    if (!merged) return
    const refused = merged.filter(person => person.status !== 'ok')
    if (refused.length) setListIssues(current => new Map([...current, ...refused.map(person => [person.employeeId as string, person.code || 'AUTH_ERROR'] as [string, string])]))
    await run(merged.filter(person => person.status === 'ok'), refused.map(person => ({ ...person, status: 'failed', code: person.code })))
  }

  function download() {
    downloadXlsx(`${organization.code || 'organization'}-${tx('energoi-xristes', 'active-users')}.xlsx`, [resultsSheet(results || [], en)])
    setDownloaded(true)
  }

  async function close() {
    if (busy) return
    if (created.length && !downloaded) {
      const ok = await confirm({
        title: tx('Κλείσιμο χωρίς λήψη;', 'Close without downloading?'),
        message: tx('Οι προσωρινοί κωδικοί δεν θα εμφανιστούν ξανά. Αν κλείσετε τώρα χωρίς να τους κατεβάσετε ή να τους σημειώσετε, θα χρειαστεί νέα επαναφορά κωδικού για κάθε χρήστη.', 'The temporary passwords will not be shown again. If you close now without downloading or noting them, each user will need a new password reset.'),
        confirmLabel: tx('Κλείσιμο', 'Close'),
        danger: true,
      })
      if (!ok) return
    }
    onClose()
  }

  // «Αποστολή πρόσκλησης με email»: the welcome e-mail (without the password) to those with an e-mail.
  const withEmail = (tab === 'list' ? listState.people : tab === 'file' ? ready : []).filter(person => person.email).length
  const total = tab === 'list' ? listState.people.length : tab === 'file' ? ready.length : 0
  const inviteBox = (
    <label className="observer-check active-users-invite">
      <input type="checkbox" checked={sendInvite} disabled={busy} onChange={event => setSendInvite(event.target.checked)} />
      <span>
        {tx('Αποστολή πρόσκλησης με email', 'Send an invitation by email')}
        {tab !== 'single' && total > 0 && <small>{tx(` (σε όσους έχουν email: ${withEmail} από ${total})`, ` (to those with an email: ${withEmail} of ${total})`)}</small>}
      </span>
    </label>
  )
  // The owner's own password: shown as typed (they hand it over), kept only in this window.
  const customPasswordInput = (
    <input
      className="active-users-custom-password"
      value={customPassword}
      disabled={busy}
      autoComplete="new-password"
      spellCheck={false}
      aria-label={tx('Κωδικός για όλους', 'Password for all')}
      placeholder={tx('Κωδικός για όλους', 'Password for all')}
      title={passwordRule}
      onChange={event => setCustomPassword(event.target.value)}
      onBlur={event => { if (tab === 'file') void changeFileMode('custom', event.target.value) }}
    />
  )
  const invitationOptions = (withPassword: boolean) => (
    <div className="active-users-options">
      {withPassword && (
        <div className="active-users-options-password">
          <span id="active-users-password-label">{tx('Προσωρινός κωδικός', 'Temporary password')}</span>
          <select aria-labelledby="active-users-password-label" value={passwordMode} disabled={busy} onChange={event => void changeFileMode(event.target.value)}>
            {passwordOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
          {passwordMode === 'custom' && customPasswordInput}
          {passwordMode === 'custom' && <small className={customPassword && customPasswordMissing ? 'active-users-password-weak' : ''}>{passwordRule}</small>}
        </div>
      )}
      {inviteBox}
    </div>
  )

  const footer = results ? (
    <DialogActions>
      <ExportMenu items={[{ id: 'accounts', kind: 'excel', label: tx('Excel: λογαριασμοί και προσωρινοί κωδικοί', 'Excel: accounts and temporary passwords'), disabled: !created.length, onClick: download }]} />
    </DialogActions>
  ) : tab === 'list' ? (
    <DialogActions
      onSave={() => void createFromList()}
      disabled={busy || !listState.selectedCount || customPasswordMissing}
      saveLabel={progress ? tx(`Δημιουργία ${progress.done}/${progress.total}…`, `Creating ${progress.done}/${progress.total}…`) : checking ? tx('Έλεγχος…', 'Checking…') : listState.selectedCount === 1 ? tx('Δημιουργία 1 χρήστη', 'Create 1 user') : tx(`Δημιουργία ${listState.selectedCount} χρηστών`, `Create ${listState.selectedCount} users`)}
    >
      <span className={`active-users-selected${listState.selectedCount ? ' on' : ''}`}>{tx(`Επιλεγμένοι: ${listState.selectedCount}`, `Selected: ${listState.selectedCount}`)}</span>
    </DialogActions>
  ) : tab === 'single' ? (
    <DialogActions
      onSave={() => void createSingle()}
      disabled={busy || !draft.fullName.trim() || (!draft.email.trim() && !draft.username.trim())}
      saveLabel={busy ? tx('Δημιουργία…', 'Creating…') : tx('Δημιουργία ενεργού χρήστη', 'Create active user')}
    />
  ) : (
    <DialogActions
      onSave={() => void run(ready)}
      disabled={busy || !ready.length}
      saveLabel={progress ? tx(`Δημιουργία ${progress.done}/${progress.total}…`, `Creating ${progress.done}/${progress.total}…`) : (ready.length === 1 ? tx('Δημιουργία 1 χρήστη', 'Create 1 user') : tx(`Δημιουργία ${ready.length} χρηστών`, `Create ${ready.length} users`))}
    />
  )

  return (
    <ObserverDialog
      eyebrow={tx('ΧΡΗΣΤΕΣ & ΡΟΛΟΙ', 'USERS & ROLES')}
      title={tx('Ενεργοί χρήστες με προσωρινό κωδικό', 'Active users with a temporary password')}
      subtitle={tx(
        `${organization.name}: ο λογαριασμός ενεργοποιείται αμέσως με προσωρινό κωδικό, που αλλάζει υποχρεωτικά στην πρώτη σύνδεση.`,
        `${organization.name}: the account is active at once with a temporary password, which must be changed at the first sign-in.`,
      )}
      onClose={busy ? undefined : () => void close()}
      width="wide"
      className="active-users-dialog"
      footer={footer}
    >
      <div className="active-users">
        {!results && (
          <CanonicalTabs
            className="active-users-tabs"
            ariaLabel={tx('Τρόπος δημιουργίας', 'How to create')}
            value={tab}
            onChange={value => { if (!busy) setTab(String(value)) }}
            items={[
              { value: 'single', label: tx('Ένας χρήστης', 'One user') },
              { value: 'list', label: tx('Από τη λίστα εργαζομένων', 'From the employee list') },
              { value: 'file', label: tx('Από Excel', 'From Excel') },
            ]}
          />
        )}
        {/* The list stays mounted while another tab is open, so that the ticked people are kept. */}
        {!results && (
          <div className="active-users-list-wrap" hidden={tab !== 'list'}>
            <ActiveUsersEmployeeList employees={employees} departments={departments} memberNames={memberNameSet} passwordMode={passwordMode} password={customPassword} sendInvite={sendInvite} serverIssues={listIssues} onIssueFixed={id => setListIssues(current => { if (!current.has(id)) return current; const next = new Map(current); next.delete(id); return next })} disabled={busy} language={language} onChange={setListState} />
          </div>
        )}
        {results ? (
          <>
            <p className={`active-users-banner ${created.length === results.length ? 'ok' : 'partial'}`} role="status">
              {created.length === results.length ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
              {tx(
                `Δημιουργήθηκαν ${created.length} ενεργοί λογαριασμοί${results.length > created.length ? `, απέτυχαν ${results.length - created.length}` : ''}.`,
                `${created.length} active accounts created${results.length > created.length ? `, ${results.length - created.length} failed` : ''}.`,
              )}
            </p>
            {created.length > 0 && (
              <p className="active-users-warning" role="alert">
                <KeyRound size={16} />
                {tx(
                  `Οι προσωρινοί κωδικοί ισχύουν ${TEMPORARY_PASSWORD_DAYS} ημέρες. Εμφανίζονται μόνο τώρα και δεν αποθηκεύονται πουθενά. Κατεβάστε το Excel (Εξαγωγή ▾) και δώστε τον κωδικό σε κάθε χρήστη προσωπικά· στην πρώτη σύνδεση θα ορίσει δικό του.`,
                  `The temporary passwords are valid for ${TEMPORARY_PASSWORD_DAYS} days. They are shown only now and are not stored anywhere. Download the Excel (Export ▾) and give each user their password in person; at the first sign-in they set their own.`,
                )}
              </p>
            )}
            <div className="scroll-table active-users-table">
              <table className="data-table sticky-table">
                <thead>
                  <tr>
                    <th>{tx('Χρήστης', 'User')}</th>
                    <th>{tx('Όνομα χρήστη', 'Username')}</th>
                    <th>{tx('Προσωρινός κωδικός', 'Temporary password')}</th>
                    <th>{tx('Ισχύει έως', 'Valid until')}</th>
                    <th>{tx('Αποτέλεσμα', 'Result')}</th>
                  </tr>
                </thead>
                <tbody>
                  {results.map((row: CreatedActiveUser) => (
                    <tr key={row.line} className={row.status === 'created' ? '' : 'active-users-row-error'}>
                      <td>
                        <strong>{row.fullName}</strong>
                        <small>{[roleLabel(row.role, language), row.divisionName, row.departmentName].filter(Boolean).join(' · ')}</small>
                      </td>
                      <td className="active-users-code">{row.username || '—'}</td>
                      <td className="active-users-code">{row.temporaryPassword || '—'}</td>
                      <td>{row.temporaryPasswordExpiresAt ? String(row.temporaryPasswordExpiresAt).slice(0, 10).split('-').reverse().join('/') : '—'}</td>
                      <td>
                        {row.status === 'created' ? (
                          <span className="status-badge active">{row.welcomeEmail ? tx('Ενεργός · στάλθηκε email', 'Active · email sent') : tx('Ενεργός · χωρίς email', 'Active · no email')}</span>
                        ) : (
                          <span className="status-badge danger">{errorText(row.code, en)}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : tab === 'list' ? (
          employees.length > 0 && invitationOptions(true)
        ) : tab === 'single' ? (
          <div className="user-form-grid">
            <label className="field">
              <span>{tx('Ονοματεπώνυμο', 'Full name')} *</span>
              <input autoFocus value={draft.fullName} onChange={e => setDraft(x => ({ ...x, fullName: e.target.value }))} />
            </label>
            <label className="field">
              <span>Email</span>
              <input type="email" value={draft.email} onChange={e => setDraft(x => ({ ...x, email: e.target.value }))} />
            </label>
            <label className="field">
              <span>{tx('Όνομα χρήστη', 'Username')}</span>
              <input value={draft.username} placeholder={tx('Αυτόματα, αν μείνει κενό', 'Automatic when left empty')} onChange={e => setDraft(x => ({ ...x, username: e.target.value }))} />
            </label>
            <label className="field">
              <span>{tx('Ρόλος', 'Role')} *</span>
              <select value={draft.role} onChange={e => setDraft(x => ({ ...x, role: e.target.value }))}>
                {assignableRoles(ROLES).map(role => (
                  <option key={role} value={role}>
                    {roleLabel(role, language)}
                  </option>
                ))}
              </select>
            </label>
            {isDivisionRole(draft.role) ? (
              <label className="field">
                <span>{tx('Διεύθυνση', 'Division')} *</span>
                <input
                  list="active-users-divisions"
                  value={draft.divisionName}
                  placeholder={tx('Επιλέξτε ή γράψτε νέα', 'Choose or type a new one')}
                  onChange={e => {
                    const value = e.target.value
                    const known = divisions.find(item => item.name.trim().toLowerCase() === value.trim().toLowerCase())
                    // A division that already has departments offers them; the owner can change the choice.
                    setDraft(x => ({ ...x, divisionName: value, departmentIds: !x.departmentIds.length && known?.departments?.length ? known.departments.filter((id: string) => departments.some(row => row.id === id)) : x.departmentIds }))
                  }}
                />
                <datalist id="active-users-divisions">
                  {divisionNames.map(name => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              </label>
            ) : (
              <label className="field">
                <span>
                  {tx('Τμήμα', 'Department')}
                  {needsDepartment(draft.role) ? ' *' : ''}
                </span>
                <select value={draft.departmentId} onChange={e => setDraft(x => ({ ...x, departmentId: e.target.value }))}>
                  <option value="">—</option>
                  {departments.map(department => (
                    <option key={department.id} value={department.id}>
                      {department.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="field">
              <span>{tx('Κωδικός εργαζομένου', 'Employee code')}</span>
              <input value={draft.employeeCode} onChange={e => setDraft(x => ({ ...x, employeeCode: e.target.value }))} />
              <small>{tx('Αν ταιριάζει με υπάρχοντα εργαζόμενο, ο λογαριασμός συνδέεται με την εγγραφή του.', 'If it matches an existing employee, the account is linked to their record.')}</small>
            </label>
            {isDivisionRole(draft.role) && (
              <div className="field user-form-wide">
                <MultiSelect
                  label={`${tx('Τμήματα που θα βλέπει', 'Departments they will see')} *`}
                  tags
                  options={departments.filter(department => department.is_active !== false).map(department => ({ value: department.id, label: department.name }))}
                  selected={draft.departmentIds}
                  onChange={ids => setDraft(x => ({ ...x, departmentIds: ids }))}
                  placeholder={tx('Επιλέξτε ένα ή περισσότερα τμήματα', 'Choose one or more departments')}
                  searchPlaceholder={tx('Αναζήτηση τμήματος', 'Search departments')}
                  emptyLabel={tx('Δεν βρέθηκε τμήμα', 'No department found')}
                  selectAllLabel={tx('Επιλογή όλων', 'Select all')}
                  clearAllLabel={tx('Καθαρισμός', 'Clear')}
                />
              </div>
            )}
            <label className="field">
              <span>
                {tx('Κινητό τηλέφωνο', 'Mobile number')}
                {draft.passwordMode === 'phone' ? ' *' : ''}
              </span>
              <input type="tel" inputMode="numeric" value={draft.phone} placeholder="69XXXXXXXX" onChange={e => setDraft(x => ({ ...x, phone: e.target.value }))} />
            </label>
            <label className="field">
              <span>{tx('Προσωρινός κωδικός', 'Temporary password')}</span>
              <select value={draft.passwordMode} onChange={e => setDraft(x => ({ ...x, passwordMode: e.target.value }))}>
                {passwordOptions.map(option => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <small>{tx(`Αλλάζει υποχρεωτικά στην πρώτη σύνδεση· λήγει σε ${TEMPORARY_PASSWORD_DAYS} ημέρες αν δεν γίνει σύνδεση.`, `Must be changed at the first sign-in; expires in ${TEMPORARY_PASSWORD_DAYS} days if nobody signs in.`)}</small>
            </label>
            {draft.passwordMode === 'custom' && (
              <label className="field">
                <span>{tx('Κωδικός', 'Password')} *</span>
                <input value={draft.password} autoComplete="new-password" spellCheck={false} onChange={e => setDraft(x => ({ ...x, password: e.target.value }))} />
                <small>{passwordRule}</small>
              </label>
            )}
            <div className="user-form-wide">{inviteBox}</div>
            <p className="active-users-note user-form-wide">
              {tx(
                'Χωρίς email ο χρήστης συνδέεται με το όνομα χρήστη και δεν λαμβάνει email. Με την πρόσκληση λαμβάνει μήνυμα καλωσορίσματος χωρίς τον κωδικό.',
                'Without email the user signs in with the username and receives no email. With the invitation they get a welcome message without the password.',
              )}
            </p>
            {singleError && (
              <p className="active-users-error user-form-wide" role="alert">
                <AlertTriangle size={15} />
                {singleError}
              </p>
            )}
          </div>
        ) : (
          <>
            <label className="field active-users-mode">
              <span>{tx('Προσωρινός κωδικός', 'Temporary password')}</span>
              <select value={passwordMode} disabled={busy} onChange={e => void changeFileMode(e.target.value)}>
                {passwordOptions.map(option => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              {passwordMode === 'custom' && customPasswordInput}
              <small>{passwordMode === 'custom' ? tx(`Ο ίδιος κωδικός για όλους, εκτός αν η στήλη «Προσωρινός κωδικός» του αρχείου δίνει άλλον. ${passwordRule}`, `The same password for all, unless the file's «Temporary password» column gives another. ${passwordRule}`) : passwordMode === 'phone' ? tx('Κάθε χρήστης χρειάζεται κινητό στη στήλη «Κινητό».', 'Every user needs a mobile number in the «Mobile» column.') : tx(`Λήγει σε ${TEMPORARY_PASSWORD_DAYS} ημέρες αν δεν γίνει σύνδεση.`, `Expires in ${TEMPORARY_PASSWORD_DAYS} days if nobody signs in.`)}</small>
            </label>
            <label className="field active-users-mode">
              <span>{tx('Όνομα χρήστη όταν λείπει', 'Username when missing')}</span>
              <select value={usernameRule} disabled={busy} onChange={e => void changeUsernameRule(e.target.value as UsernameRule)}>
                {USERNAME_RULES.map(rule => (
                  <option key={rule} value={rule}>
                    {rule === 'employeeCode' ? tx('Ο κωδικός εργαζομένου', 'The employee code') : rule === 'surnameInitial' ? tx('Επώνυμο + αρχικό ονόματος (λατινικά)', 'Surname + first-name initial (Latin)') : tx('Αυτόματα', 'Automatic')}
                  </option>
                ))}
              </select>
              <small>{usernameRule === 'employeeCode' ? tx('Π.χ. 1001, από τη στήλη «Κωδικός εργαζομένου».', 'E.g. 1001, from the «Employee code» column.') : usernameRule === 'surnameInitial' ? tx('Π.χ. Μαρία Παπαδοπούλου → PapadopoulouM.', 'E.g. Maria Papadopoulou → PapadopoulouM.') : tx('Αρχικά και αριθμός, π.χ. MP48213· χρειάζεται email όταν λείπει το όνομα χρήστη.', 'Initials and a number, e.g. MP48213; an email is needed when the username is missing.')}</small>
            </label>
            <label className="field active-users-mode">
              <span>{tx('Ρόλος όταν λείπει', 'Role when missing')}</span>
              <select value={defaultRole} disabled={busy} onChange={e => void changeDefaultRole(e.target.value)}>
                {assignableRoles(ROLES).map(role => (
                  <option key={role} value={role}>
                    {roleLabel(role, language)}
                  </option>
                ))}
              </select>
              <small>{tx('Για όσους δεν έχουν ρόλο στο αρχείο· αλλάζει μετά από τα «Χρήστες & ρόλοι».', 'For those without a role in the file; change it later in «Users & roles».')}</small>
            </label>
            {inviteBox}
            <div className="active-users-file">
              <label className="active-users-pick">
                <Upload size={16} />
                <span>{fileName || tx('Επιλογή αρχείου (.xlsx ή .csv)', 'Choose file (.xlsx or .csv)')}</span>
                <input type="file" accept=".xlsx,.csv" onChange={event => void pick(event)} disabled={busy} />
              </label>
              <Button variant="secondary" onClick={() => downloadXlsx(tx('protypo-energon-xriston.xlsx', 'active-users-template.xlsx'), [templateSheet(en)])}>
                <FileSpreadsheet size={15} />
                {tx('Πρότυπο Excel', 'Excel template')}
              </Button>
            </div>
            {readError && (
              <p className="active-users-error" role="alert">
                <AlertTriangle size={15} />
                {readError}
              </p>
            )}
            {!plan && !readError && (
              <p className="active-users-note">
                {tx(
                  'Στήλες: Ονοματεπώνυμο, Email, Όνομα χρήστη (αν μείνει κενό, φτιάχνεται με τον κανόνα παραπάνω· διαβάζεται και ως Login, User ID, sAMAccountName), Ρόλος (όνομα ή κωδικός· αν λείπει, ο «Ρόλος όταν λείπει»), Τμήμα (υποχρεωτικό για ρόλους τμήματος), Κωδικός εργαζομένου (προαιρετικά, συνδέει τον εργαζόμενο), Κινητό (υποχρεωτικό αν ο κωδικός είναι το κινητό). Για Διευθυντή Διεύθυνσης: Διεύθυνση και Τμήματα που βλέπει (χωρισμένα με ;). Κατεβάστε το πρότυπο για να ξεκινήσετε.',
                  'Columns: Full name, Email, Username (when empty, made by the rule above; also read as Login, User ID, sAMAccountName), Role (name or code; when missing, the «Role when missing»), Department (required for department roles), Employee code (optional, links the employee), Mobile (required when the password is the mobile number). For a Division Director: Division and Departments seen (separated by ;). Download the template to start.',
                )}
              </p>
            )}
            {plan && plan.missingColumns.length > 0 && (
              <p className="active-users-error" role="alert">
                <AlertTriangle size={15} />
                {tx(`Λείπουν στήλες: ${plan!.missingColumns.join(', ')}`, `Missing columns: ${plan!.missingColumns.join(', ')}`)}
              </p>
            )}
            {plan?.tooMany && (
              <p className="active-users-error" role="alert">
                <AlertTriangle size={15} />
                {tx('Το αρχείο έχει πάνω από 500 γραμμές· διαβάστηκαν οι πρώτες 500.', 'The file has more than 500 rows; the first 500 were read.')}
              </p>
            )}
            {checking && <p className="active-users-note">{tx('Έλεγχος γραμμών…', 'Checking rows…')}</p>}
            {people && (
              <>
                <div className="active-users-summary">
                  <span className="ok">
                    <strong>{counts.ok}</strong>
                    {tx('έτοιμοι', 'ready')}
                  </span>
                  <span className="error">
                    <strong>{counts.error}</strong>
                    {tx('με σφάλματα (δεν δημιουργούνται)', 'with errors (not created)')}
                  </span>
                </div>
                <div className="scroll-table active-users-table">
                  <table className="data-table sticky-table">
                    <thead>
                      <tr>
                        <th>{tx('Γραμμή', 'Row')}</th>
                        <th>{tx('Χρήστης', 'User')}</th>
                        <th>{tx('Email', 'Email')}</th>
                        <th>{tx('Όνομα χρήστη', 'Username')}</th>
                        <th>{tx('Ρόλος · Τμήμα', 'Role · Department')}</th>
                        <th>{tx('Έλεγχος', 'Check')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {people.map((person: PreviewPerson) => (
                        <tr key={person.line} className={person.status === 'ok' ? '' : 'active-users-row-error'}>
                          <td>{person.line}</td>
                          <td>{person.fullName || '—'}</td>
                          <td>{person.email || '—'}</td>
                          <td className="active-users-code">{person.username ? <>{person.username}{person.usernameSource === 'rule' && <small className="active-users-auto"> {tx('(κανόνας)', '(rule)')}</small>}</> : <span className="active-users-auto">{tx('αυτόματα', 'automatic')}</span>}</td>
                          <td>{[person.role ? roleLabel(person.role, language) : person.roleText, person.departmentName].filter(Boolean).join(' · ') || '—'}</td>
                          <td>{person.status === 'ok' ? <span className="status-badge active">{tx('Έτοιμος', 'Ready')}</span> : <span className="status-badge danger">{errorText(person.code, en)}</span>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </ObserverDialog>
  )
}
