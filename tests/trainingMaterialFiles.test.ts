// Το υλικό των εκπαιδεύσεων του FileMaker (ιδιοκτήτης 11/12/2026): ένα υλικό με αρχείο ίδιου ονόματος είναι το αρχείο·
// όσα δεν έχουν αρχείο δείχνουν «Το αρχείο δεν μεταφέρθηκε». Τα ονόματα ταιριάζουν χαλαρά.
import { describe, expect, it } from 'vitest'
import { materialNameKey, materialUploadName, missingMaterials } from '../src/features/training/trainingMaterialFiles'

const material = (id: string, title: string, url = '') => ({ id, title, type: '', url })

describe('FileMaker material and its files', () => {
  it('matches the names loosely: capitals, accents, «/», «-», spaces and the extension do not count', () => {
    expect(materialNameKey('ΠΑΡΟΥΣΙΟΛΟΓΙΟ 9/5/2025')).toBe(materialNameKey('ΠΑΡΟΥΣΙΟΛΟΓΙΟ 9 5 2025.pdf'))
    expect(materialNameKey('CAUTI /Catheter Associated Urinary Tract Infection')).toBe(materialNameKey('CAUTI Catheter Associated Urinary Tract Infection.pdf'))
    expect(materialNameKey('Εφαρμογή- αφαίρεση ΜΑΠ')).toBe(materialNameKey('ΕΦΑΡΜΟΓΗ ΑΦΑΙΡΕΣΗ ΜΑΠ.docx'))
    // A date keeps its year: «.2024» is not an extension.
    expect(materialNameKey('ΠΑΡΟΥΣΙΟΛΟΓΙΟ 15.09.2024')).toBe(materialNameKey('ΠΑΡΟΥΣΙΟΛΟΓΙΟ 15.09.2024.pdf'))
    expect(materialNameKey('ΠΑΡΟΥΣΙΟΛΟΓΙΟ 15.09.2024')).not.toBe(materialNameKey('ΠΑΡΟΥΣΙΟΛΟΓΙΟ 15.09'))
  })

  it('lists only the material without a file, once, and never a link or a Demo file', () => {
    const materials = [
      material('MAT-FM-1', 'ΠΑΡΟΥΣΙΑΣΗ'),
      material('MAT-FM-2', 'ΠΑΡΟΥΣΙΟΛΟΓΙΟ'),
      material('MAT-FM-3', 'ΠΑΡΟΥΣΙΑΣΗ'),
      material('MAT-4', 'WHO', 'https://www.who.int'),
      material('MAT-5', 'Οδηγός.txt', 'data:text/plain,x'),
    ]
    expect(missingMaterials(materials, ['ΠΑΡΟΥΣΙΟΛΟΓΙΟ.pdf']).map(item => item.id)).toEqual(['MAT-FM-1'])
    expect(missingMaterials(materials, ['ΠΑΡΟΥΣΙΟΛΟΓΙΟ.pdf', 'Παρουσίαση.pptx'])).toEqual([])
    expect(missingMaterials([], [])).toEqual([])
    expect(missingMaterials(null, ['a.pdf'])).toEqual([])
  })

  it('names an uploaded file after the material, so that it counts as present', () => {
    const name = materialUploadName('ΠΑΡΟΥΣΙΟΛΟΓΙΟ 9/5/2025', 'scan001.PDF')
    expect(name).toBe('ΠΑΡΟΥΣΙΟΛΟΓΙΟ 9 5 2025.PDF')
    expect(missingMaterials([material('MAT-FM-1', 'ΠΑΡΟΥΣΙΟΛΟΓΙΟ 9/5/2025')], [name])).toEqual([])
    expect(materialUploadName('', 'a.pdf')).toBe('file.pdf')
  })
})
