import { hospitalDate } from '../../core/dates/hospitalDate'
import { demoLibrarySeed } from '../management/managementData'
import type { ClinicalLibraryRow, TherapyDraft } from './clinicalTypes'
// The antimicrobial therapy dialog: empty rows, and which antibiotics are
// restricted (advanced) and must go to stewardship approval.

export function newTherapyRow(today = new Date()) {
  return { antimicrobial: '', dose: '', route: 'IV', indication: '', startedAt: hospitalDate(today), plannedEndAt: '', approvalStatus: 'not_required' }
}

// Library rows are [greekName, englishName, meta]; a restricted antibiotic is
// recognised by either name, since the dialog stores the name shown to the user.
export function advancedAntibioticNames(libraryRows: ClinicalLibraryRow[] = []) {
  return new Set(libraryRows.flatMap(row => [row[0], row[1]]))
}

// The rows to save: those with an antibiotic chosen, each flagged for
// stewardship when the antibiotic is restricted.
export function therapiesToSave(rows: TherapyDraft[] = [], advancedNames: Set<string | undefined> = new Set()) {
  return rows
    .filter(row => row.antimicrobial)
    .map(row => {
      const advanced = advancedNames.has(row.antimicrobial)
      return { ...row, isAdvancedAntibiotic: advanced, stewardshipLinked: advanced }
    })
}

// The dialog stores the antibiotic's name in the language it was entered in;
// it is shown in the reader's language («Βανκομυκίνη» / "Vancomycin") from
// the library's [greekName, englishName] rows. An unknown name stays as written.
export function antimicrobialName(name: string | null | undefined, language: string, libraryRows: ReadonlyArray<ReadonlyArray<unknown>> = demoLibrarySeed.antibiotics) {
  const text = String(name || '').trim()
  const key = text.toLocaleLowerCase('el')
  const row = libraryRows.find(item => [item[0], item[1]].some(value => typeof value === 'string' && value.toLocaleLowerCase('el') === key))
  if (!row) return text
  return String((language === 'en' ? row[1] || row[0] : row[0] || row[1]) || text)
}
