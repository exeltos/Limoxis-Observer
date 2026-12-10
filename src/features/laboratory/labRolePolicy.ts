// Εργαζόμενος και Προϊστάμενος εργαστηρίου στην ενότητα «Εργαστήριο» (ιδιοκτήτης 10/12/2026).
// «Μόνο ο Προϊστάμενος» σημαίνει: ο Εργαζόμενος εργαστηρίου (ρόλος «laboratory») δεν το έχει· ο Προϊστάμενος και
// κάθε άλλος ρόλος που το είχε ήδη (Διαχειριστής, Έλεγχος Λοιμώξεων κ.ά.) το κρατά. Ο ρόλος είναι αυτός που ισχύει
// τώρα: με «Προβολή ως ρόλος» ο ρόλος της προβολής, και στην Αιμοδοσία ο υβριδικός εργαζόμενος είναι ήδη Χρήστης
// τμήματος (workplaceModel applyWorkplace), οπότε οι κανόνες αυτοί δεν τον αφορούν εκεί.
// Η βάση κλειδώνει το επικυρωμένο αποτέλεσμα για τον Εργαζόμενο (20261231670300_lab_validated_result_lock.sql).
import { ROLES } from '../../core/permissions/systemRoleMatrix'
import { canSeeNotifiable } from '../surveillance/forms/sections/notifiableSection'

export const isLabWorker = (role: string | null | undefined): boolean => role === ROLES.LABORATORY

// «Εξαγωγή» της λίστας του Εργαστηρίου και της καρτέλας του δείγματος.
export const labCanExport = (role: string | null | undefined): boolean => !isLabWorker(role)

// Η καρτέλα «Δηλωτέα νοσήματα» του Εργαστηρίου (και ο σύνδεσμος ?tab=notifiable).
export const labShowsNotifiableTab = (role: string | null | undefined): boolean => canSeeNotifiable({ role }) && !isLabWorker(role)

// Ένα επικυρωμένο αποτέλεσμα (Επικυρωμένο ή Τροποποιημένο) δεν αλλάζει από τον Εργαζόμενο: ούτε το αποτέλεσμα,
// ούτε αντιβιόγραμμα ή ταξινόμηση AMR πάνω του. Σε μη επικυρωμένο αποτέλεσμα ο Εργαζόμενος συνεχίζει κανονικά.
export const labResultLockedFor = (role: string | null | undefined, resultValidated: boolean): boolean => Boolean(resultValidated) && isLabWorker(role)

// Η κόκκινη προειδοποίηση «Δεν έχει καταγραφεί ακόμη επικοινωνία»: ο Εργαζόμενος δεν καταγράφει την επικοινωνία,
// οπότε τη βλέπει ως απλή γκρι σημείωση· ο Προϊστάμενος και οι άλλοι ως κόκκινη προειδοποίηση.
export const labCommunicationNoteTone = (role: string | null | undefined): 'note' | 'warning' => (isLabWorker(role) ? 'note' : 'warning')

// Το κουμπί «+ Νέο» της κεφαλίδας: οι επιλογές που επιτρέπονται στον χρήστη. Με μία επιλογή μένει ένα κουμπί με το
// όνομα της ενέργειας· με δύο, «+ Νέο» με μικρό μενού.
export interface LabNewChoice { id: 'sample' | 'proposal', label: string }
export function labNewChoices({ canCreate, canPropose, en }: { canCreate: boolean, canPropose: boolean, en: boolean }): LabNewChoice[] {
  return [
    canCreate && { id: 'sample' as const, label: en ? 'Register sample' : 'Καταχώριση δείγματος' },
    canPropose && { id: 'proposal' as const, label: en ? 'Propose a positive' : 'Πρόταση θετικού' },
  ].filter((choice): choice is LabNewChoice => Boolean(choice))
}
export const labNewLabel = (en: boolean): string => (en ? 'New' : 'Νέο')
