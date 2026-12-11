// The material of a programme imported from FileMaker (owner, 11/12/2026): FileMaker kept a list of material titles
// (training_program_materials, without a link) and the files themselves came over as attachments of the programme. A
// title with a file of the same name is that file (listed once, as the file); a title without one is shown with
// «Το αρχείο δεν μεταφέρθηκε», and the head of the programme's department can upload it. The names match loosely:
// capitals and accents do not count, «/», «-», «_», «.» and spaces are the same, and the file's extension is ignored
// («ΠΑΡΟΥΣΙΟΛΟΓΙΟ 9/5/2025» is «ΠΑΡΟΥΣΙΟΛΟΓΙΟ 9 5 2025.pdf»). Pure functions, so the page and the tests agree.
import { foldSearch } from '../../core/i18n/searchMatch'
import type { TrainingMaterial } from './trainingTypes'

// A file extension: a dot, a letter, then up to four letters or digits (so «15.09.2024» keeps its year).
const EXTENSION = /\.[a-z][a-z0-9]{1,4}$/i
export function materialNameKey(name: unknown) {
  return foldSearch(name).replace(/ς/g, 'σ').trim().replace(EXTENSION, '').replace(/[\s/\\_.\-–—]+/g, ' ').trim()
}

// A material that opens by itself: a web link, or a Demo file (data: URL).
export const materialHasOwnFile = (item: Pick<TrainingMaterial, 'url'>) => /^(https?:\/\/|data:)/i.test(String(item.url || '').trim())

// The listed materials without a file: no link of their own and no file (attachment or other material) of the same name.
// Each title once.
export function missingMaterials(materials: TrainingMaterial[] | null | undefined, fileNames: (string | null | undefined)[]): TrainingMaterial[] {
  const present = new Set(fileNames.map(materialNameKey).filter(Boolean))
  const seen = new Set<string>()
  return (materials || []).filter(item => {
    if (materialHasOwnFile(item)) return false
    const key = materialNameKey(item.title)
    if (!key || present.has(key) || seen.has(key)) return false
    seen.add(key)
    return true
  })
}

// The name an uploaded file takes: the material's title (without the characters a file name cannot hold) and the
// file's own extension, so that the material counts as present from then on.
export function materialUploadName(title: string, fileName: string) {
  const extension = (String(fileName || '').match(/\.[A-Za-z0-9]{1,8}$/) || [''])[0]
  const base = String(title || '').replace(/[/\\:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim() || 'file'
  return `${base}${extension}`
}
