import { describe, expect, it } from 'vitest'
import { kitchenDemoState } from '../src/features/kitchen/kitchenDemoData'
import { mealHeadingLabel, menuSummary } from '../src/features/kitchen/kitchenModel'
import { controlDefinitionRows } from '../src/features/controls/controlDemoData'
import { controlOwnerLabel, controlTypeLabel } from '../src/features/controls/controlVocabulary'
import { departmentNameLabel, libraryValueLabel } from '../src/features/management/useLibraries'
import { clinicalAreaLabel, protocolSummary } from '../src/features/documents/protocolFields'
import { documentDepartmentLabel } from '../src/features/documents/documentDepartment'
import { personLabel } from '../src/features/surveillance/ClinicalRecordViews'
import { antibioticDispensingRows } from '../src/features/pharmacy/pharmacyDemoData'
import { readSource } from './helpers/readSource'

// Owner, category 4: one format per record code, no internal ids on screen, and the English
// screen shows the English name of every library / system value.
describe('Record codes', () => {
  it('numbers the Demo kitchen receipts and orders as the database does (PAR-0001, PRG-0001), in time order', () => {
    const state = kitchenDemoState()
    const receipts = [...state.receipts].sort((a, b) => `${a.receivedOn}T${a.receivedTime}`.localeCompare(`${b.receivedOn}T${b.receivedTime}`))
    expect(receipts.every(row => /^PAR-\d{4}$/.test(String(row.code)))).toBe(true)
    expect(receipts.map(row => row.code)).toEqual(receipts.map((_, index) => `PAR-${String(index + 1).padStart(4, '0')}`))
    expect(state.orders.every(row => /^PRG-\d{4}$/.test(String(row.code)))).toBe(true)
    expect(new Set(state.orders.map(row => row.code)).size).toBe(state.orders.length)
    // A receipt points at its order by the order's code.
    for (const receipt of state.receipts.filter(row => row.orderId)) expect(receipt.orderReference).toBe(state.orders.find(order => order.id === receipt.orderId)?.code)
    expect(readSource('src/features/kitchen/kitchenDemoData.ts')).not.toMatch(/PAR-\$\{year\}|PRG-H/)
  })

  it('gives the Demo checks a code like the database Demo (CTRL-0001), not an internal one', () => {
    expect(controlDefinitionRows.map(row => row.code)).toEqual(['CTRL-0001', 'CTRL-0002', 'CTRL-0003', 'CTRL-0004', 'CTRL-0005', 'CTRL-0006'])
  })
})

describe('Library values on the English screen', () => {
  const departments = [{ id: 'd1', name: 'Νεογνολογική / ΜΕΝΝ', nameEn: 'Neonatal / NICU' }, { id: 'd2', name: 'ΜΕΘ', nameEn: 'ICU' }]

  it('shows a department by its English name, by name or id; Greek and unknown names as written', () => {
    expect(departmentNameLabel(departments, 'Νεογνολογική / ΜΕΝΝ', 'en')).toBe('Neonatal / NICU')
    expect(departmentNameLabel(departments, 'd2', 'en')).toBe('ICU')
    expect(departmentNameLabel(departments, 'ΜΕΘ', 'el')).toBe('ΜΕΘ')
    expect(departmentNameLabel(departments, 'Διοίκηση', 'en')).toBe('Διοίκηση')
    expect(libraryValueLabel([{ value: 'Ψυγείο φαρμάκων', el: 'Ψυγείο φαρμάκων', en: 'Medication refrigerator' }], 'Ψυγείο φαρμάκων', 'en')).toBe('Medication refrigerator')
  })

  it('names a check type, its position and its place in English', () => {
    const types = [{ value: 'Έλεγχος θερμοκρασίας', el: 'Έλεγχος θερμοκρασίας', en: 'Temperature check', code: 'CTRL-TEMP' }]
    expect(controlTypeLabel('Θερμοκρασίες', 'en', types)).toBe('Temperatures')
    expect(controlTypeLabel('Έλεγχος θερμοκρασίας', 'en', types)).toBe('Temperature check')
    expect(controlTypeLabel('Θερμοκρασίες', 'el', types)).toBe('Θερμοκρασίες')
    expect(controlOwnerLabel('Υπεύθυνος βάρδιας', 'en')).toBe('Shift manager')
    expect(controlOwnerLabel('Head of Department', 'el')).toBe('Προϊστάμενος/η Τμήματος')
    expect(controlOwnerLabel('Νοσηλευτής/τρια Επιτήρησης Λοιμώξεων (ΝΕΛ)', 'en', [{ value: 'Νοσηλευτής/τρια Επιτήρησης Λοιμώξεων (ΝΕΛ)', el: 'Νοσηλευτής/τρια Επιτήρησης Λοιμώξεων (ΝΕΛ)', en: 'Infection Control Nurse' }])).toBe('Infection Control Nurse')
  })

  it('translates the meal headings of a menu, not the dishes', () => {
    expect(mealHeadingLabel('Μεσημεριανό', 'en')).toBe('Lunch')
    expect(mealHeadingLabel('ΒΡΑΔΙΝΟ', 'en')).toBe('Dinner')
    expect(mealHeadingLabel('Μεσημεριανό', 'el')).toBe('Μεσημεριανό')
    expect(menuSummary('Μεσημεριανό\nΚοτόσουπα\n\nΒραδινό\nΓιαούρτι', 3, 'en').map(group => group.heading)).toEqual(['Lunch', 'Dinner'])
  })

  it('shows a protocol\'s clinical area and a document\'s scope in English', () => {
    expect(clinicalAreaLabel('Λοιμώξεις', 'en')).toBe('Infections')
    expect(protocolSummary({ type: 'protocol', protocolKind: 'medical', clinicalArea: 'Λοιμώξεις' }, 'en')).toBe('Medical protocol · Infections')
    expect(protocolSummary({ type: 'protocol', protocolKind: 'medical', clinicalArea: 'Λοιμώξεις' }, 'el')).toBe('Ιατρικό πρωτόκολλο · Λοιμώξεις')
    expect(documentDepartmentLabel({ departmentId: null, department: 'Όλο το νοσοκομείο' }, [], 'en')).toBe('Whole hospital')
    expect(documentDepartmentLabel({ departmentId: 'd2', department: 'Τμήμα' }, departments, 'en')).toBe('ICU')
    expect(documentDepartmentLabel({ departmentId: 'gone', department: 'Τμήμα' }, departments, 'en')).toBe('Department')
  })

  it('names the laboratory, the pharmacy and the Demo plates in either language', () => {
    expect(personLabel({ actor: 'Μικροβιολογικό', actorEn: 'Microbiology Laboratory' }, 'en')).toBe('Microbiology Laboratory')
    expect(personLabel({ actor: 'Μικροβιολογικό', actorEn: 'Microbiology Laboratory' }, 'el')).toBe('Μικροβιολογικό')
    expect(antibioticDispensingRows.filter(row => row.responsible === 'Φαρμακείο').every(row => row.responsibleEn === 'Pharmacy')).toBe(true)
    // The plates are numbered: «Τρυβλίο 3» / «Plate 3», never a Greek letter on the English screen.
    expect(readSource('src/features/laboratory/laboratoryDemoData.ts')).not.toMatch(/environmentalPlate:'[^0-9']/)
  })
})
