import { useLanguage } from '../../core/i18n/LanguageContext'

// The status of a programme or an assignment, in Greek and English (the programmes' list, the record, «Οι δικές μου»).
export const trainingStatusLabels: Record<string, [string, string]>={active:['Ενεργό','Active'],planned:['Προγραμματισμένο','Planned'],completed:['Ολοκληρωμένο','Completed'],assigned:['Ανατέθηκε','Assigned'],in_progress:['Σε εξέλιξη','In progress'],overdue:['Εκπρόθεσμο','Overdue'],cancelled:['Ακυρώθηκε','Cancelled']}
// A colour for each status (owner, 16/12/2026): completed green, running blue, planned amber, overdue or cancelled red.
const STATUS_TONE: Record<string, string>={completed:'active',active:'info',in_progress:'info',assigned:'info',planned:'warning',overdue:'danger',cancelled:'danger'}
export function TrainingStatusBadge({status}: {status: string}){const {language}=useLanguage(),en=language==='en';return <span className={`status-badge ${STATUS_TONE[status]||''}`.trim()}>{trainingStatusLabels[status]?.[en?1:0]||status||'—'}</span>}
