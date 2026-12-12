// The bell's items for the laboratory's positive proposals.
// The department: one item while proposals wait for it (it stays unread until they are answered).
// Infection Control: proposals without an answer for more than a day, and those «not for the department».
import { hospitalToday } from '../../../core/dates/hospitalDate'
import { PROPOSAL_REMINDER_HOURS } from './labProposalModel'
import type { LabProposal } from './labProposalModel'
import type { NotificationItem } from '../../../core/notifications/notificationTypes'

interface BellSource { pendingMine: LabProposal[], overdue: LabProposal[], notForDepartment: LabProposal[] }

export function labProposalBellItems({ pendingMine, overdue, notForDepartment }: BellSource, language = 'el'): NotificationItem[] {
  const en = language === 'en'
  const items: NotificationItem[] = []
  if (pendingMine.length) items.push({
    id: `lab-proposals:${pendingMine.map(item => item.id).join(',')}`, type: 'lab_proposal', priority: 'high', count: pendingMine.length, to: '/my-department?labProposals=1',
    title: en ? 'Positive results from the laboratory' : 'Θετικά αποτελέσματα από το εργαστήριο',
    message: en ? `${pendingMine.length} waiting for the department to complete them` : `${pendingMine.length} περιμένουν ολοκλήρωση καταχώρησης από το τμήμα`,
  })
  if (overdue.length) items.push({
    id: `lab-proposals-overdue:${hospitalToday()}:${overdue.length}`, type: 'lab_proposal_reminder', priority: 'high', count: overdue.length, to: '/laboratory?tab=proposals&status=pending',
    title: en ? `Laboratory positives unanswered for over ${PROPOSAL_REMINDER_HOURS} hours` : `Θετικά του εργαστηρίου χωρίς απάντηση πάνω από ${PROPOSAL_REMINDER_HOURS} ώρες`,
    message: [...new Set(overdue.map(item => en ? item.departmentNameEn || item.departmentName : item.departmentName))].join(' · '),
  })
  if (notForDepartment.length) items.push({
    id: `lab-proposals-not-for-department:${notForDepartment.map(item => item.id).join(',')}`, type: 'lab_proposal_reminder', count: notForDepartment.length, to: '/laboratory?tab=proposals&status=not_for_department',
    title: en ? 'Laboratory positives «not for the department»' : 'Θετικά του εργαστηρίου που «δεν αφορούν» το τμήμα',
    message: en ? `${notForDepartment.length} for Infection Control to place` : `${notForDepartment.length} για τοποθέτηση από τον Έλεγχο Λοιμώξεων`,
  })
  return items
}
