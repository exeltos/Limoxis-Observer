// The sample hospital's positive proposals (the browser Demo): two pending for the ICU (one of them older than a day,
// so Infection Control is reminded), one pending for Surgery, one completed and one «not for the department».
// Times follow now; the empty-hospital preview (?helpEmpty=1) starts without them. Names are invented.
import { emptyInPreview } from '../../../core/preview/emptyPreview'
import { createDemoLabSample } from '../laboratoryDemoData'
import { canTransition } from './labProposalModel'
import type { LabProposal } from './labProposalModel'
import type { LabProposalRepository } from './labProposalService'
import type { LabSample } from '../laboratoryTypes'

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3600 * 1000).toISOString()

export function demoLabProposals(): LabProposal[] {
  return [
    { id: 'PRP-DEMO-001', departmentId: 'ΜΕΘ', departmentName: 'ΜΕΘ', departmentNameEn: 'ICU', subjectKind: 'patient', patientFullName: 'Ευάγγελος Δημάκης', patientIdentifier: '', patientBirthDate: '1958-03-14', labNumber: 'Μ-48213', sampleType: 'bloodCulture', sourceSite: 'Περιφερική αιμοληψία', collectedAt: hoursAgo(30), organism: 'Klebsiella pneumoniae', resistance: 'CPE', notes: 'Θετική αιμοκαλλιέργεια, 2/2 φιάλες.', status: 'pending', createdByName: 'Εργαστήριο Μικροβιολογίας', createdAt: hoursAgo(28) },
    { id: 'PRP-DEMO-002', departmentId: 'ΜΕΘ', departmentName: 'ΜΕΘ', departmentNameEn: 'ICU', subjectKind: 'patient', patientFullName: 'Σταυρούλα Πετράκη', labNumber: 'Μ-48260', sampleType: 'urineCulture', sourceSite: 'Ουροκαθετήρας', collectedAt: hoursAgo(9), organism: 'Escherichia coli', resistance: 'ESBL', notes: '', status: 'pending', createdByName: 'Εργαστήριο Μικροβιολογίας', createdAt: hoursAgo(3) },
    { id: 'PRP-DEMO-003', departmentId: 'Χειρουργική', departmentName: 'Χειρουργική', departmentNameEn: 'Surgery', subjectKind: 'patient', patientFullName: 'Αριστείδης Λαμπράκης', labNumber: 'Μ-48271', sampleType: 'woundCulture', sourceSite: 'Επίχρισμα τραύματος', collectedAt: hoursAgo(20), organism: 'Staphylococcus aureus', resistance: 'MRSA', notes: '', status: 'pending', createdByName: 'Εργαστήριο Μικροβιολογίας', createdAt: hoursAgo(6) },
    { id: 'PRP-DEMO-004', departmentId: 'Παθολογική', departmentName: 'Παθολογική', departmentNameEn: 'Internal Medicine', subjectKind: 'patient', patientFullName: 'Θεοπίστη Καραλή', labNumber: 'Μ-48102', sampleType: 'urineCulture', sourceSite: 'Μέσο ρεύμα ούρων', collectedAt: hoursAgo(80), organism: 'Proteus mirabilis', resistance: '', notes: '', status: 'completed', createdByName: 'Εργαστήριο Μικροβιολογίας', createdAt: hoursAgo(76), resolvedByName: 'Προϊστάμενος Παθολογικής', resolvedAt: hoursAgo(70) },
    { id: 'PRP-DEMO-005', departmentId: 'Καρδιολογική', departmentName: 'Καρδιολογική', departmentNameEn: 'Cardiology', subjectKind: 'patient', patientFullName: 'Ονούφριος Βλαχάκης', labNumber: 'Μ-48155', sampleType: 'bloodCulture', sourceSite: 'Περιφερική αιμοληψία', collectedAt: hoursAgo(54), organism: 'Enterococcus faecium', resistance: 'VRE', notes: '', status: 'not_for_department', createdByName: 'Εργαστήριο Μικροβιολογίας', createdAt: hoursAgo(50), resolvedByName: 'Προϊστάμενος Καρδιολογικής', resolvedAt: hoursAgo(44), resolutionNote: 'Ο ασθενής πήρε εξιτήριο πριν από τη λήψη· νοσηλεύτηκε στην Παθολογική.' },
  ]
}

// The Demo's list, kept for the session (a completed proposal stays completed until the page reloads).
export const labProposalDemoStore: LabProposal[] = emptyInPreview(demoLabProposals())

// The Demo's repository: the same moves as the database, on the list above.
export function demoLabProposalRepository({ actorName = 'Demo' } = {}): LabProposalRepository {
  const replace = (next: LabProposal) => { const index = labProposalDemoStore.findIndex(item => item.id === next.id); if (index >= 0) labProposalDemoStore[index] = next; return next }
  return {
    async list() { return labProposalDemoStore.map(item => ({ ...item })) },
    async create(draft, departmentName = '') {
      const proposal: LabProposal = { ...draft, id: `PRP-${Date.now().toString(36).toUpperCase()}`, departmentName: departmentName || draft.departmentId, departmentNameEn: departmentName || draft.departmentId, collectedAt: new Date(draft.collectedAt).toISOString(), status: 'pending', createdByName: actorName, createdAt: new Date().toISOString() }
      labProposalDemoStore.unshift(proposal)
      return { ...proposal }
    },
    async complete(proposal, completion) {
      const current = labProposalDemoStore.find(item => item.id === proposal.id) || proposal
      if (!canTransition(current.status, 'completed')) throw new Error('PROPOSAL_ALREADY_RESOLVED')
      const name = completion.newPatient ? `${completion.newPatient.firstName} ${completion.newPatient.lastName}`.trim() : String(current.patientFullName || '')
      const sampleId = `LAB-${new Date().toISOString().slice(2, 10).replaceAll('-', '')}-P${current.id.slice(-3)}`
      // The Demo's laboratory list gets the positive sample, as the database does.
      createDemoLabSample({ id: sampleId, subjectType: current.subjectKind, patient: current.subjectKind === 'patient' ? name : current.environmentLocation, patientEn: current.subjectKind === 'patient' ? name : current.environmentLocation, patientId: completion.newPatient?.patientCode || completion.patientId || '', department: current.departmentName, departmentEn: current.departmentNameEn || current.departmentName, type: current.sampleType, source: current.sourceSite || '', sourceEn: current.sourceSite || '', collectedAt: current.collectedAt, requestedAt: current.createdAt, receivedAt: current.createdAt, status: 'completed', result: 'positive', resultStatus: 'validated', organism: current.organism, resistance: current.resistance || null, critical: false, ast: [], communications: [], attachments: [], timeline: [] } as unknown as LabSample)
      return replace({ ...current, status: 'completed', resolvedByName: actorName, resolvedAt: new Date().toISOString(), laboratorySampleId: sampleId, patientId: completion.patientId || null })
    },
    async dismiss(proposal, reason) {
      const current = labProposalDemoStore.find(item => item.id === proposal.id) || proposal
      if (!canTransition(current.status, 'not_for_department') || !reason.trim()) throw new Error(reason.trim() ? 'PROPOSAL_ALREADY_RESOLVED' : 'REASON_REQUIRED')
      return replace({ ...current, status: 'not_for_department', resolvedByName: actorName, resolvedAt: new Date().toISOString(), resolutionNote: reason.trim() })
    },
  }
}
