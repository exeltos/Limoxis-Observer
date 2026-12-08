import { ChoiceField } from '../../design-system/ChoiceField'
import { NEW_DIALYSIS_UNIT, type DialysisUnitChoice as UnitRow } from './dialysisService'

export const LATER = ''

// «Ποιο τμήμα είναι η μονάδα αιμοκάθαρσης;» — τα τμήματα του νοσοκομείου, ένα νέο τμήμα, ή «Αργότερα».
// Αν ο χρήστης δεν το ξέρει ακόμα, το προσπερνά: η οθόνη Αιμοκάθαρση το ζητά ξανά.
export function DialysisUnitChoice({ rows, value, onChange, en }: { rows: UnitRow[], value: string, onChange: (value: string) => void, en: boolean }) {
  const options = [
    { value: LATER, label: en ? 'Later (I do not know yet)' : 'Αργότερα (δεν το ξέρω ακόμα)' },
    ...rows.map(row => ({ value: row.id, label: row.name })),
    { value: NEW_DIALYSIS_UNIT, label: en ? 'New department “Dialysis unit”' : 'Νέο τμήμα «Μονάδα αιμοκάθαρσης»' },
  ]
  return <ChoiceField label={en ? 'Which department is the dialysis unit?' : 'Ποιο τμήμα είναι η μονάδα αιμοκάθαρσης;'} value={value} options={options} onChange={next => onChange(String(next ?? LATER))} />
}
