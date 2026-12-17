import './platformScreens.css'
import { matchesSearch } from '../../core/i18n/searchMatch'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Page } from '../../design-system/Page'
import { FilterBar } from '../../design-system/FilterBar'
import { RegistryPagination } from '../../design-system/RegistryPagination'
import { RegistryTable } from '../../design-system/RegistryTable'
import { useSortedPaging } from '../quality/useSortedPaging'
import { RegistryTotals } from '../../design-system/RegistryTotals'
import { ExportMenu } from '../../design-system/ExportMenu'
import { OverflowMenu } from '../../design-system/OverflowMenu'
import { ObserverDialog, DialogActions } from '../../design-system/ObserverDialog'
import { SearchableSelect } from '../../design-system/SearchableSelect'
import { Mail, UserCheck, UserPlus } from 'lucide-react'
import { exportRegistry } from '../../core/export/registryExports'
import { roleLabel } from '../../core/permissions/roleLabels'
import { listLoginSessions } from './platformAuditService'
import { latestSessionByUser, userRecordTarget } from './platformOverviewShared'
import { USER_STATE_BADGE, UserNameCell, lastSignInContent, userStateLabel } from './PlatformUserCells'
import { AccessCell, loadMemberAccess, passwordState, passwordStateLabel, type MemberAccess } from './memberAccess'
import './platformDeletion.css'
import './platformDashboard.css'
import './loginSessions.css'
import type { LoginSession, PlatformUserRef } from './platformTypes'
import type { OrganizationRecordRow } from './platformOrganizationShared'

// A person of the list (listPlatformUsers, one row per membership): only the fields read, so a row of the preview fits too.
export type PlatformUserRow = PlatformUserRef & {
  id: string
  userId: string
  name: string
  status?: string | null
  invitation?: string | null
  kind: string
  organization?: { id?: string | null, name?: string | null, code?: string | null, is_demo?: boolean | null } | null
}
// A total beside the search: filter key, label, count, tone and whether it shows at zero.
type TotalRow = [string, string, number, string?, boolean?]
// Where a person stands is read from the membership status and the latest invitation.
type UserStateSource = { status?: string | null, invitation?: string | null }

const fmtDay = (value: string | null | undefined, language: string) => value ? new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : 'el-GR').format(new Date(value)) : '—'

// Where a person stands: active, invitation pending or expired, or inactive.
export function platformUserState(user: UserStateSource) {
  if (user.status === 'active') return 'active'
  if (user.status === 'invited') return user.invitation === 'expired' ? 'expired' : 'pending'
  return 'inactive'
}

// The Platform Owner's "Users": everyone on the platform, what they are (role)
// and where from (hospital, Demo or the platform itself), with where their
// account stands, and when they last signed in. A row opens the user's record; «Νέος χρήστης» asks first
// for the organization, then continues into that organization's own dialogs (onNewUser).
export function PlatformUsersRegistry({ tabs = null, language = 'el', users = [], organizations = [], loading = false, onOpenUser, onNewUser }: { tabs?: ReactNode, language?: string, users?: PlatformUserRow[], organizations?: OrganizationRecordRow[], loading?: boolean, onOpenUser?: (user: PlatformUserRow) => void, onNewUser?: (organizationId: string, mode: string) => void }) {
  const en = language === 'en', tx = (el: string, enText: string) => (en ? enText : el)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [sessions, setSessions] = useState<LoginSession[]>([])
  const [newMode, setNewMode] = useState(''), [newOrganizationId, setNewOrganizationId] = useState('')
  useEffect(() => { let active = true; listLoginSessions({ days: 90 }).then(rows => { if (active) setSessions(rows || []) }).catch(() => { if (active) setSessions([]) }); return () => { active = false } }, [])
  // Where each member's password stands (owner, 17/12/2026: as on the hospital's accounts), by organization and user.
  const [access, setAccess] = useState<Map<string, MemberAccess>>(new Map())
  const organizationKey = useMemo(() => [...new Set(users.map(user => user.organization?.id).filter(Boolean))].sort().join(','), [users])
  useEffect(() => {
    let active = true
    const ids = organizationKey ? organizationKey.split(',') : []
    Promise.all(ids.map(id => loadMemberAccess(id).then(map => [...map].map(([userId, row]) => [`${id}|${userId}`, row] as const)).catch(() => [])))
      .then(lists => { if (active) setAccess(new Map(lists.flat())) })
    return () => { active = false }
  }, [organizationKey])
  const accessOf = (user: PlatformUserRow) => (user.organization?.id ? access.get(`${user.organization.id}|${user.userId}`) : undefined)
  const passwordText = (user: PlatformUserRow) => { const state = passwordState(accessOf(user), user.status === 'invited'); return state ? passwordStateLabel(tx, state, accessOf(user)) : '' }
  // The latest sign-in of each user, and who is signed in right now.
  const latest = useMemo(() => latestSessionByUser(sessions), [sessions])
  const onlineIds = useMemo(() => new Set(sessions.filter(row => row.online).map(row => row.userId)), [sessions])
  const kindLabel = (kind: string) => ({ hospital: tx('Νοσοκομείο', 'Hospital'), demo: 'Demo', platform: tx('Πλατφόρμα', 'Platform'), none: tx('Χωρίς οργανισμό', 'No organization') })[kind]
  const stateLabel = (state: string) => userStateLabel(tx, state)
  const roleText = (user: PlatformUserRow) => user.role ? roleLabel(user.role, language) : '—'
  const sorted = useMemo(() => [...users].sort((a, b) => String(a.organization?.name || '~').localeCompare(String(b.organization?.name || '~'), 'el') || String(a.name).localeCompare(String(b.name), 'el')), [users])
  const counts = useMemo(() => sorted.reduce((acc, user) => { acc[user.kind] = (acc[user.kind] || 0) + 1; const state = platformUserState(user); if (state === 'pending' || state === 'expired') acc.invited += 1; if (state === 'inactive') acc.inactive += 1; if (onlineIds.has(user.userId)) acc.online += 1; return acc }, { invited: 0, inactive: 0, online: 0 } as Record<string, number>), [sorted, onlineIds])
  const visible = useMemo(() => {
    const say = (el: string, english: string) => (en ? english : el)
    return sorted.filter(user => {
      if (filter === 'invited') { const state = platformUserState(user); if (state !== 'pending' && state !== 'expired') return false }
      else if (filter === 'inactive') { if (platformUserState(user) !== 'inactive') return false }
      else if (filter === 'online') { if (!onlineIds.has(user.userId)) return false }
      else if (filter !== 'all' && user.kind !== filter) return false
      // Everything the row shows (owner, 19/11/2026: the searches find everything).
      return matchesSearch(query, [user.name, user.email, user.username, user.organization?.name, user.organization?.code, user.role ? roleLabel(user.role, language) : '', ({ hospital: say('Νοσοκομείο', 'Hospital'), demo: 'Demo', platform: say('Πλατφόρμα', 'Platform'), none: say('Χωρίς οργανισμό', 'No organization') } as Record<string, string>)[user.kind], userStateLabel(say, platformUserState(user)), onlineIds.has(user.userId) ? say('Συνδεδεμένος τώρα', 'Online now') : ''])
    })
  }, [sorted, filter, query, en, language, onlineIds])
  // Pages of 15, the headers sort the whole list (owner, 09/12/2026: the same table on every owner screen).
  const paging = useSortedPaging(visible, `${query}|${filter}`, {
    user: (user: PlatformUserRow) => user.name,
    role: (user: PlatformUserRow) => roleText(user),
    organization: (user: PlatformUserRow) => user.organization?.name || kindLabel(user.kind),
    last: (user: PlatformUserRow) => onlineIds.has(user.userId) ? '9999' : latest.get(user.userId)?.startedAt || '',
    status: (user: PlatformUserRow) => stateLabel(platformUserState(user)),
  })
  // The totals beside the search, as on Organizations (owner, 10/11/2026): each one filters the list; a second click clears it.
  // No «1 Owner» total: one account, always there (owner, 09/12/2026).
  const toggle = (key: string) => setFilter(current => (current === key ? 'all' : key))
  const totals = ([['hospital', tx('χρήστες νοσοκομείων', 'hospital users'), counts.hospital || 0, undefined, true], ['online', tx('συνδεδεμένοι τώρα', 'online now'), counts.online, 'good'], ['demo', 'Demo', counts.demo || 0], ['invited', tx('εκκρεμείς προσκλήσεις', 'pending invitations'), counts.invited, 'warning'], ['inactive', tx('ανενεργοί', 'inactive'), counts.inactive, 'danger'], ['none', tx('χωρίς οργανισμό', 'no organization'), counts.none || 0]] satisfies TotalRow[]).map(([key, label, value, tone, always]) => ({ key, label, value, always, tone: value ? tone : undefined, active: filter === key, onClick: () => toggle(key) }))
  function exportUsers() {
    exportRegistry({ name: tx('xristes', 'users'),
      headers: [tx('Ονοματεπώνυμο', 'Name'), 'Email', tx('Όνομα χρήστη', 'Username'), tx('Ρόλος', 'Role'), tx('Οργανισμός', 'Organization'), tx('Τύπος', 'Type'), tx('Κατάσταση', 'Status'), tx('Κωδικός', 'Password'), tx('Τελευταία σύνδεση', 'Last sign-in')],
      rows: visible.map(user => [user.name, user.email, user.username, roleText(user), user.organization?.name || '', kindLabel(user.kind), stateLabel(platformUserState(user)), passwordText(user), onlineIds.has(user.userId) ? tx('Συνδεδεμένος τώρα', 'Online now') : fmtDay(latest.get(user.userId)?.startedAt, language)]) })
  }
  // A row is clickable only where a record exists: not the Platform Owner, nor an account without an organization.
  const knownOrganizationIds = useMemo(() => new Set(organizations.map(org => org.id)), [organizations])
  const canOpen = (user: PlatformUserRow) => Boolean(userRecordTarget(user, { organizationIds: knownOrganizationIds }))
  const productionOrganizations = useMemo(() => organizations.filter(org => !org.is_demo).sort((a, b) => String(a.name).localeCompare(String(b.name), 'el')), [organizations])
  const organizationOptions = useMemo(() => productionOrganizations.map(org => ({ value: org.id, label: org.name, description: org.code })), [productionOrganizations])
  const closeNew = () => { setNewMode(''); setNewOrganizationId('') }
  const lastSignIn = (user: PlatformUserRow) => lastSignInContent(latest.get(user.userId), onlineIds.has(user.userId), tx)
  return <Page title={tx('Χρήστες', 'Users')}
    actions={<div className="row-actions">
      <ExportMenu items={[{ id: 'users', label: tx('Excel: χρήστες', 'Excel: users'), disabled: !visible.length, onClick: exportUsers }]}/>
      {onNewUser && <OverflowMenu label={tx('Νέος χρήστης', 'New user')} triggerTone="primary" width={280} trigger={<><UserPlus size={15} aria-hidden="true"/>{tx('Νέος χρήστης', 'New user')}</>} items={[
        { id: 'active', label: tx('Ενεργοί με προσωρινό κωδικό', 'Active, with a temporary password'), icon: UserCheck, onClick: () => setNewMode('single') },
        { id: 'invite', label: tx('Πρόσκληση με email', 'Invitation by email'), icon: Mail, onClick: () => setNewMode('invite') },
      ]}/>}
    </div>}>
    {tabs}
    <div className="platform-registry-shell workspace-column">
      <FilterBar query={query} onQueryChange={setQuery} placeholder={tx('Αναζήτηση…', 'Search…')} end={sorted.length ? <RegistryTotals label={tx('Σύνολα χρηστών', 'User totals')} items={totals}/> : null}/>
      <div className="platform-center-section platform-registry-card workspace-column">
        {loading ? <div className="registry-empty-state"><span>{tx('Φόρτωση…', 'Loading…')}</span></div> : visible.length ? <>
          <RegistryTable
            columns={[{ key: 'user', label: tx('Χρήστης', 'User'), sortable: true }, { key: 'role', label: tx('Ρόλος', 'Role'), sortable: true }, { key: 'organization', label: tx('Οργανισμός', 'Organization'), sortable: true }, { key: 'last', label: tx('Τελευταία σύνδεση', 'Last sign-in'), sortable: true }, { key: 'status', label: tx('Κατάσταση', 'Status'), sortable: true }]}
            rows={paging.rows}
            sort={paging.sort}
            onSort={paging.onSort}
            rowKey={user => user.id}
            rowProps={user => { const open = canOpen(user) ? () => onOpenUser?.(user) : undefined; return { tabIndex: open ? 0 : undefined, className: open ? 'platform-owner-clickable-row' : '', onClick: open, onKeyDown: open ? event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open() } } : undefined } }}
            renderRow={user => {
              const state = platformUserState(user)
              return <>
                  <td><UserNameCell name={user.name} email={user.email} online={onlineIds.has(user.userId)} tx={tx}/></td>
                  <td>{roleText(user)}</td>
                  {/* A chip only where it says something: Demo, or the platform itself; a hospital is the usual case (owner, 09/12/2026). */}
                  <td>{user.organization ? <><strong>{user.organization.name}</strong><small>{user.kind === 'demo' && <><span className="status-badge temporary">{kindLabel(user.kind)}</span> </>}{user.organization.code}</small></> : <span className="status-badge">{kindLabel(user.kind)}</span>}</td>
                  <td className="platform-users-last">{lastSignIn(user)}</td>
                  <td><AccessCell stateLabel={stateLabel(state)} stateTone={USER_STATE_BADGE[state]} access={accessOf(user)} invited={user.status === 'invited'} tx={tx}/></td>
              </>
            }}
          />
          <RegistryPagination language={language} {...paging.props}/>
        </> : <div className="registry-empty-state"><strong>{tx('Δεν βρέθηκαν χρήστες', 'No users found')}</strong><span>{tx('Δοκιμάστε άλλη αναζήτηση ή φίλτρο.', 'Try another search or filter.')}</span></div>}
      </div>
    </div>
    {newMode && <ObserverDialog width="compact" title={tx('Νέος χρήστης', 'New user')} onClose={closeNew} footer={<DialogActions disabled={!newOrganizationId} saveLabel={tx('Συνέχεια', 'Continue')} onSave={() => { const mode = newMode, id = newOrganizationId; closeNew(); onNewUser?.(id, mode) }}/>}>
      <SearchableSelect label={tx('Σε ποιον οργανισμό;', 'Which organization?')} value={newOrganizationId} options={organizationOptions} onChange={setNewOrganizationId} placeholder={tx('Αναζήτηση οργανισμού…', 'Search organization…')} emptyLabel={tx('Δεν βρέθηκε οργανισμός', 'No organization found')}/>
    </ObserverDialog>}
  </Page>
}
