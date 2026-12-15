import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Page } from '../../design-system/Page'
import { RegistryTable } from '../../design-system/RegistryTable'
import { StatusBadge } from '../../design-system/StatusBadge'
import { formatDay } from '../../core/i18n/formatDay'
import { cloudClient } from '../../core/supabase/cloudContext'
import { acknowledgementSummary, type AckMember, type Ack, type Distribution } from './acknowledgementLog'

// «Αναγνώσεις» of the Department Manager (and the Division Director) (owner 02/12/2026): who of the department has read
// each document sent to be read, and who has not; only the department's own people (department_document_reads).
type Reads = { announcements: Distribution[], members: AckMember[], acks: Ack[] }

// The Division Director reads the same table for the departments of their division (owner, 15/12/2026).
export function DepartmentReadsView({ organizationId, isDemo, language, division = false }: { organizationId: string | null, isDemo: boolean, language: string, division?: boolean }) {
  const en = language === 'en'
  const navigate = useNavigate()
  const [data, setData] = useState<Reads | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (isDemo || !organizationId) { setData({ announcements: [], members: [], acks: [] }); return undefined }
    let alive = true
    cloudClient().rpc('department_document_reads', { p_organization_id: organizationId }).then(({ data: result, error }) => {
      if (!alive) return
      if (error) { setFailed(true); setData({ announcements: [], members: [], acks: [] }); return }
      const value = (result || {}) as Partial<Reads>
      setData({ announcements: value.announcements || [], members: value.members || [], acks: value.acks || [] })
    })
    return () => { alive = false }
  }, [organizationId, isDemo])
  const rows = (data?.announcements || []).map(item => ({ item, summary: acknowledgementSummary(data?.members || [], item, (data?.acks || []).filter(ack => ack.announcementId === item.id)) })).filter(row => row.summary.total > 0)
  return <Page fill title={en ? 'Reads of the department' : 'Αναγνώσεις τμήματος'} subtitle={division ? (en ? 'Who in the departments of your division has read each document sent for reading, and who has not yet.' : 'Ποιοι στα τμήματα της Διεύθυνσής σας έχουν διαβάσει κάθε έγγραφο που στάλθηκε για ανάγνωση και ποιοι όχι ακόμη.') : en ? 'Who of your department has read each document sent for reading, and who has not yet.' : 'Ποιοι του τμήματός σας έχουν διαβάσει κάθε έγγραφο που στάλθηκε για ανάγνωση και ποιοι όχι ακόμη.'}>
    <section className="surface registry-workspace workspace-column workspace-fill">
      <RegistryTable className="department-reads-table" rows={rows} rowKey={row => row.item.id} empty={Boolean(data) && !rows.length}
        emptyTitle={failed ? (en ? 'The reads could not be loaded' : 'Οι αναγνώσεις δεν φορτώθηκαν') : division ? (en ? 'No document was sent to the departments of your division for reading' : 'Δεν έχει σταλεί έγγραφο για ανάγνωση στα τμήματα της Διεύθυνσής σας') : (en ? 'No document was sent to your department for reading' : 'Δεν έχει σταλεί έγγραφο για ανάγνωση στο τμήμα σας')} emptyText=""
        columns={[{ key: 'document', label: en ? 'Document' : 'Έγγραφο' }, { key: 'sent', label: en ? 'Sent' : 'Στάλθηκε' }, { key: 'read', label: en ? 'Read' : 'Διάβασαν' }, { key: 'pending', label: en ? 'Not yet' : 'Δεν έχουν διαβάσει' }]}
        rowProps={row => ({ className: 'registry-row-clickable', tabIndex: 0, onClick: () => navigate(row.item.linkPath) })}
        renderRow={({ item, summary }) => <>
          <td><strong>{item.title}</strong></td>
          <td>{formatDay(item.createdAt, language) || '—'}</td>
          <td><StatusBadge tone={summary.pending.length ? 'warning' : 'success'}>{summary.acknowledged.length} / {summary.total}</StatusBadge></td>
          <td>{summary.pending.length ? summary.pending.map(member => member.name).join(', ') : '—'}</td>
        </>} />
    </section>
  </Page>
}
