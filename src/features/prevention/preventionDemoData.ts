import { emptyInPreview } from '../../core/preview/emptyPreview'
import { shiftDemoDatesInPlace } from '../../core/data/demoClock'
import {
  DEMO_HISTORY_MONTHS,
  DEMO_HISTORY_LEAD,
  between,
  dayInMonth,
  demoMonthlyPatientDays,
  lastDayOfMonth,
  pad2,
  pick,
  seededRandom,
} from '../../core/data/demoSeed'
import { whoStatsFromObservations } from './whoHandHygieneStats'
import type { BundleTemplate, WhoObservation } from './preventionTypes'
import { antisepticLibrary, bundleTemplateLibrary, preventionDepartments, wasteTypeLibrary } from './preventionDemoLibraries'

export { antisepticLibrary, bundleTemplateLibrary, preventionDepartments, wasteTypeLibrary } from './preventionDemoLibraries'

// Ό,τι δέχονται οι κατασκευαστές των demo εγγραφών.
type DemoDepartment = (typeof preventionDepartments)[number]
interface HandHygieneDemoInput { id: string, date: string, department: DemoDepartment, profession: string, observer: string, startTime: string, endTime: string, items: WhoObservation[] }
interface WasteDemoInput { id: string, periodStart: string, periodEnd: string, department: DemoDepartment, type: (typeof wasteTypeLibrary)[number], weight: number, containers: number, patientDays?: number | null, responsible: string, documentNumber: string, collectionCompany: string }
interface AntisepticDemoInput { id: string, periodStart: string, periodEnd: string, department: DemoDepartment, product: (typeof antisepticLibrary)[number], litres: number, patientDays?: number | null, method: string, referenceNumber: string, responsible: string }
interface BundleDemoLinks { surveillanceCaseId?: string, surveillanceDeviceId?: string, patientRecordId?: string, deviceDay?: number }
interface BundleDemoInput { id: string, template: BundleTemplate, department: DemoDepartment, date: string, answers: Record<string, string>, shift: string, context: string, owner: string, links?: BundleDemoLinks }

function handHygieneRow({ id, date, department, profession, observer, startTime, endTime, items }: HandHygieneDemoInput) {
  const stats = whoStatsFromObservations(items)
  return {
    id,
    date,
    departmentEl: department.el,
    departmentEn: department.en,
    profession,
    observations: stats.opportunities,
    compliant: stats.compliant,
    rate: stats.compliance,
    observer,
    session: { department: department.el, date, observer, startTime, endTime },
    whoObservations: items,
    whoStats: stats,
    lifecycleStatus: 'active',
    createdAt: `${date}T${startTime}:00`,
    createdById: 'demo-user',
    updatedAt: `${date}T${endTime}:00`,
    updatedById: 'demo-user',
  }
}

export const handHygieneRows = [
  handHygieneRow({
    id: 'HH-2601',
    date: '2026-08-20',
    department: preventionDepartments[0],
    profession: 'nursing',
    observer: 'Ελένη Παπαδοπούλου',
    startTime: '09:00',
    endTime: '09:40',
    items: [
      {
        id: 'o1',
        professionalsCount: 1,
        professionalCategory: 'Νοσηλευτής/τρια',
        moments: ['moment1'],
        action: 'HR',
        gloves: false,
        notes: '',
      },
      {
        id: 'o2',
        professionalsCount: 1,
        professionalCategory: 'Νοσηλευτής/τρια',
        moments: ['moment4'],
        action: 'HR',
        gloves: true,
        notes: '',
      },
      {
        id: 'o3',
        professionalsCount: 1,
        professionalCategory: 'Νοσηλευτής/τρια',
        moments: ['moment2'],
        action: 'HW',
        gloves: false,
        notes: '',
      },
      {
        id: 'o4',
        professionalsCount: 1,
        professionalCategory: 'Νοσηλευτής/τρια',
        moments: ['moment3'],
        action: 'MISSED',
        gloves: false,
        notes: 'Διακοπή λόγω επείγοντος',
      },
    ],
  }),
  handHygieneRow({
    id: 'HH-2602',
    date: '2026-08-25',
    department: preventionDepartments[1],
    profession: 'medical',
    observer: 'Νικόλαος Δημητρίου',
    startTime: '11:15',
    endTime: '11:45',
    items: [
      {
        id: 'o1',
        professionalsCount: 1,
        professionalCategory: 'Ιατρός',
        moments: ['moment1'],
        action: 'HR',
        gloves: false,
        notes: '',
      },
      {
        id: 'o2',
        professionalsCount: 1,
        professionalCategory: 'Ιατρός',
        moments: ['moment4'],
        action: 'HR',
        gloves: false,
        notes: '',
      },
      {
        id: 'o3',
        professionalsCount: 1,
        professionalCategory: 'Ιατρός',
        moments: ['moment5'],
        action: 'HR',
        gloves: false,
        notes: '',
      },
    ],
  }),
  handHygieneRow({
    id: 'HH-2603',
    date: '2026-08-28',
    department: preventionDepartments[0],
    profession: 'nursing',
    observer: 'Ελένη Παπαδοπούλου',
    startTime: '14:00',
    endTime: '14:30',
    items: [
      {
        id: 'o1',
        professionalsCount: 1,
        professionalCategory: 'Νοσηλευτής/τρια',
        moments: ['moment2'],
        action: 'HW',
        gloves: true,
        notes: '',
      },
      {
        id: 'o2',
        professionalsCount: 1,
        professionalCategory: 'Νοσηλευτής/τρια',
        moments: ['moment3'],
        action: 'HW',
        gloves: true,
        notes: '',
      },
    ],
  }),
  handHygieneRow({
    id: 'HH-2604',
    date: '2026-07-15',
    department: preventionDepartments[2],
    profession: 'nursing',
    observer: 'Ελένη Κωνσταντίνου',
    startTime: '10:00',
    endTime: '10:35',
    items: [
      {
        id: 'o1',
        professionalsCount: 2,
        professionalCategory: 'Νοσηλευτής/τρια',
        moments: ['moment1'],
        action: 'HR',
        gloves: false,
        notes: '',
      },
      {
        id: 'o2',
        professionalsCount: 1,
        professionalCategory: 'Νοσηλευτής/τρια',
        moments: ['moment2'],
        action: 'MISSED',
        gloves: true,
        notes: '',
      },
      {
        id: 'o3',
        professionalsCount: 2,
        professionalCategory: 'Νοσηλευτής/τρια',
        moments: ['moment4'],
        action: 'HR',
        gloves: false,
        notes: '',
      },
    ],
  }),
  handHygieneRow({
    id: 'HH-2605',
    date: '2026-06-18',
    department: preventionDepartments[3],
    profession: 'medical',
    observer: 'Μαρία Κωνσταντίνου',
    startTime: '12:00',
    endTime: '12:30',
    items: [
      {
        id: 'o1',
        professionalsCount: 2,
        professionalCategory: 'Ιατρός',
        moments: ['moment1'],
        action: 'HR',
        gloves: false,
        notes: '',
      },
      {
        id: 'o2',
        professionalsCount: 1,
        professionalCategory: 'Ιατρός',
        moments: ['moment3'],
        action: 'HW',
        gloves: true,
        notes: '',
      },
      {
        id: 'o3',
        professionalsCount: 1,
        professionalCategory: 'Ιατρός',
        moments: ['moment5'],
        action: 'MISSED',
        gloves: false,
        notes: '',
      },
    ],
  }),
  handHygieneRow({
    id: 'HH-2606',
    date: '2026-05-20',
    department: preventionDepartments[4],
    profession: 'nursing',
    observer: 'Ελένη Παπαδοπούλου',
    startTime: '09:20',
    endTime: '09:50',
    items: [
      {
        id: 'o1',
        professionalsCount: 2,
        professionalCategory: 'Νοσηλευτής/τρια',
        moments: ['moment1'],
        action: 'HR',
        gloves: false,
        notes: '',
      },
      {
        id: 'o2',
        professionalsCount: 2,
        professionalCategory: 'Νοσηλευτής/τρια',
        moments: ['moment4'],
        action: 'HR',
        gloves: false,
        notes: '',
      },
    ],
  }),
]

function wasteRow({
  id,
  periodStart,
  periodEnd,
  department,
  type,
  weight,
  containers,
  patientDays,
  responsible,
  documentNumber,
  collectionCompany,
}: WasteDemoInput) {
  return {
    id,
    date: periodEnd,
    periodStart,
    periodEnd,
    period: periodStart === periodEnd ? periodStart : `${periodStart} – ${periodEnd}`,
    departmentEl: department.el,
    departmentEn: department.en,
    wasteType: type.el,
    type: type.el,
    typeEn: type.en,
    wasteTypeId: type.id,
    weight,
    containers,
    patientDays: patientDays || null,
    patientDaysSource: patientDays ? 'manual' : '',
    indicator: patientDays ? Number(((weight / patientDays) * 1000).toFixed(2)) : null,
    responsible,
    documentNumber,
    collectionCompany,
    notes: '',
    status: 'completed',
    lifecycleStatus: 'active',
    createdAt: `${periodEnd}T08:00:00`,
    createdById: 'demo-user',
    updatedAt: `${periodEnd}T08:00:00`,
    updatedById: 'demo-user',
  }
}

export const wasteRows = [
  wasteRow({
    id: 'WST-2601',
    periodStart: '2026-07-01',
    periodEnd: '2026-07-31',
    department: preventionDepartments[0],
    type: wasteTypeLibrary[0],
    weight: 184.5,
    containers: 12,
    patientDays: 620,
    responsible: 'Γεώργιος Αντωνίου',
    documentNumber: 'ΤΠ-1042',
    collectionCompany: 'EcoBio Α.Ε.',
  }),
  wasteRow({
    id: 'WST-2602',
    periodStart: '2026-07-01',
    periodEnd: '2026-07-31',
    department: preventionDepartments[2],
    type: wasteTypeLibrary[1],
    weight: 22.3,
    containers: 4,
    patientDays: 410,
    responsible: 'Γεώργιος Αντωνίου',
    documentNumber: 'ΤΠ-1043',
    collectionCompany: 'EcoBio Α.Ε.',
  }),
  wasteRow({
    id: 'WST-2603',
    periodStart: '2026-08-01',
    periodEnd: '2026-08-28',
    department: preventionDepartments[0],
    type: wasteTypeLibrary[2],
    weight: 9.8,
    containers: 2,
    patientDays: null,
    responsible: 'Γεώργιος Αντωνίου',
    documentNumber: 'ΤΠ-1055',
    collectionCompany: 'EcoBio Α.Ε.',
  }),
]

function antisepticRow({
  id,
  periodStart,
  periodEnd,
  department,
  product,
  litres,
  patientDays,
  method,
  referenceNumber,
  responsible,
}: AntisepticDemoInput) {
  const eligible = Boolean(product.metadata?.is_abhr)
  return {
    id,
    period: periodStart.slice(0, 7),
    periodStart,
    periodEnd,
    departmentEl: department.el,
    departmentEn: department.en,
    product: product.el,
    productEn: product.en,
    antisepticItemId: product.id,
    productCode: product.code,
    litres,
    patientDays: patientDays || null,
    patientDaysSource: patientDays ? 'manual' : '',
    indicator: eligible && patientDays ? Number(((litres / patientDays) * 1000).toFixed(2)) : null,
    indicatorEligible: eligible,
    method,
    referenceNumber,
    responsible,
    notes: '',
    lifecycleStatus: 'active',
    createdAt: `${periodEnd}T08:00:00`,
    createdById: 'demo-user',
    updatedAt: `${periodEnd}T08:00:00`,
    updatedById: 'demo-user',
  }
}

export const antisepticRows = [
  antisepticRow({
    id: 'ANT-2601',
    periodStart: '2026-07-01',
    periodEnd: '2026-07-31',
    department: preventionDepartments[0],
    product: antisepticLibrary[0],
    litres: 41.2,
    patientDays: 620,
    method: 'direct_measurement',
    referenceNumber: 'ΔΤ-330',
    responsible: 'Ελένη Παπαδοπούλου',
  }),
  antisepticRow({
    id: 'ANT-2602',
    periodStart: '2026-07-01',
    periodEnd: '2026-07-31',
    department: preventionDepartments[1],
    product: antisepticLibrary[0],
    litres: 18.6,
    patientDays: 505,
    method: 'direct_measurement',
    referenceNumber: 'ΔΤ-331',
    responsible: 'Νικόλαος Δημητρίου',
  }),
  antisepticRow({
    id: 'ANT-2603',
    periodStart: '2026-08-01',
    periodEnd: '2026-08-28',
    department: preventionDepartments[2],
    product: antisepticLibrary[1],
    litres: 6.4,
    patientDays: null,
    method: 'direct_measurement',
    referenceNumber: 'ΔΤ-340',
    responsible: 'Ελένη Κωνσταντίνου',
  }),
]

function bundleAssessmentRow({ id, template, department, date, answers, shift, context, owner, links = {} }: BundleDemoInput) {
  const elementIds: string[] = template.rawElements.map(item => item.id)
  const applicable = elementIds
    .map(itemId => answers[itemId])
    .filter(x => x === 'yes' || x === 'no')
  const yes = applicable.filter(x => x === 'yes').length
  const score = applicable.length ? Math.round((yes / applicable.length) * 100) : null
  const failedCount = applicable.length - yes
  const findings = template.rawElements
    .filter(item => answers[item.id] === 'no')
    .map(item => ({ id: item.id, label: item.labelEl, note: '' }))
  return {
    id,
    bundle: template.bundleKey,
    templateId: template.bundleKey,
    templateName: template.name,
    templateTitle: template.titleEl,
    templateVersion: template.version,
    templateSource: template.source,
    templateSnapshot: template,
    departmentId: department.el,
    departmentEl: department.el,
    departmentEn: department.en,
    date,
    period: date,
    score,
    answers,
    answerNotes: {},
    shift,
    context,
    patientId: '',
    patientRef: '',
    deviceId: '',
    deviceRef: '',
    generalNotes: '',
    applicableCount: applicable.length,
    failedCount,
    allOrNone: applicable.length > 0 && failedCount === 0,
    findings,
    owner,
    status: 'completed',
    lifecycleStatus: 'active',
    createdAt: `${date}T10:00:00`,
    createdById: 'demo-user',
    updatedAt: `${date}T10:00:00`,
    updatedById: 'demo-user',
    ...links,
  }
}

export const bundleRows = [
  // Checks made from the devices of three demo episodes (the episode forms tab).
  bundleAssessmentRow({
    id: 'BND-2610',
    template: bundleTemplateLibrary[0],
    department: preventionDepartments[0],
    date: '2026-08-28',
    shift: 'Πρωινή',
    context: 'Κεντρικός φλεβικός καθετήρας',
    owner: 'Ελένη Παπαδοπούλου',
    answers: { hand_hygiene: 'yes', barrier: 'yes', skin_prep: 'yes', site_review: 'no' },
    links: { surveillanceCaseId: 'SUR-260041', surveillanceDeviceId: 'DEV-26011', patientRecordId: 'PT-260184', deviceDay: 8 },
  }),
  bundleAssessmentRow({
    id: 'BND-2611',
    template: bundleTemplateLibrary[2],
    department: preventionDepartments[0],
    date: '2026-08-29',
    shift: 'Πρωινή',
    context: 'Ουροκαθετήρας',
    owner: 'Νικόλαος Δημητρίου',
    answers: { indication: 'yes', aseptic_insertion: 'yes', closed_drainage: 'yes', bag_below_bladder: 'yes', daily_review: 'yes' },
    links: { surveillanceCaseId: 'SUR-260039', surveillanceDeviceId: 'DEV-26012', deviceDay: 7 },
  }),
  bundleAssessmentRow({
    id: 'BND-2612',
    template: bundleTemplateLibrary[1],
    department: preventionDepartments[0],
    date: '2026-08-27',
    shift: 'Νυχτερινή',
    context: 'Μηχανικός αερισμός',
    owner: 'Ελένη Κωνσταντίνου',
    answers: { head_elevation: 'yes', oral_care: 'yes', sedation_break: 'no' },
    links: { surveillanceCaseId: 'SUR-260036', surveillanceDeviceId: 'DEV-26013', deviceDay: 9 },
  }),
  bundleAssessmentRow({
    id: 'BND-2601',
    template: bundleTemplateLibrary[0],
    department: preventionDepartments[0],
    date: '2026-08-22',
    shift: 'morning',
    context: 'Κεντρικός φλεβικός καθετήρας',
    owner: 'Ελένη Παπαδοπούλου',
    answers: { hand_hygiene: 'yes', barrier: 'yes', skin_prep: 'yes', site_review: 'yes' },
  }),
  bundleAssessmentRow({
    id: 'BND-2602',
    template: bundleTemplateLibrary[1],
    department: preventionDepartments[0],
    date: '2026-08-27',
    shift: 'night',
    context: 'Μηχανικός αερισμός',
    owner: 'Νικόλαος Δημητρίου',
    answers: { head_elevation: 'yes', oral_care: 'no', sedation_break: 'yes' },
  }),
  bundleAssessmentRow({
    id: 'BND-2603',
    template: bundleTemplateLibrary[0],
    department: preventionDepartments[2],
    date: '2026-08-28',
    shift: 'morning',
    context: 'Κεντρικός φλεβικός καθετήρας',
    owner: 'Ελένη Κωνσταντίνου',
    answers: { hand_hygiene: 'yes', barrier: 'na', skin_prep: 'yes', site_review: 'yes' },
  }),
]

// A year of history behind the recent rows above (authored 2025-09 … 2026-08):
// observation sessions in every ward with a slowly improving compliance, monthly
// waste and antiseptic consumption, and bundle audits in the high-risk units.
const HH_OBSERVERS = [
  'Ελένη Παπαδοπούλου',
  'Νικόλαος Δημητρίου',
  'Ελένη Κωνσταντίνου',
  'Μαρία Κωνσταντίνου',
  'Δήμητρα Σταθάτου',
]
const WARD_COMPLIANCE = [0.02, -0.04, 0, -0.06, 0.03, 0.05, -0.02, 0.04, 0.01, -0.01]
const NURSING_CATEGORIES = [
  'Νοσηλευτής/τρια',
  'Νοσηλευτής/τρια',
  'Νοσηλευτής/τρια',
  'Βοηθός Νοσηλευτή',
  'Βοηθητικό προσωπικό',
]
const MEDICAL_CATEGORIES = ['Ιατρός', 'Ιατρός', 'Ιατρός', 'Φυσικοθεραπευτής', 'Τεχνολόγος']
const MOMENTS = ['moment1', 'moment1', 'moment2', 'moment3', 'moment4', 'moment4', 'moment5']

// One observation session a month in every department (no month without data in any ward).
DEMO_HISTORY_MONTHS.forEach((month, monthIndex) => {
  preventionDepartments.forEach((department, wardIndex) => {
    const rand = seededRandom(`hh|${month}|${department.id}`)
    const profession = (monthIndex + wardIndex) % 3 === 2 ? 'medical' : 'nursing'
    const count = between(rand, 8, 14)
    const rate = Math.min(
      0.93,
      Math.max(
        0.66,
        0.71 + (monthIndex - DEMO_HISTORY_LEAD) * 0.014 + WARD_COMPLIANCE[wardIndex % WARD_COMPLIANCE.length] + (rand() - 0.5) * 0.06,
      ),
    )
    const compliantCount = Math.round(count * rate)
    const missedAt = new Set()
    while (missedAt.size < count - compliantCount) missedAt.add(between(rand, 0, count - 1))
    const categories = profession === 'medical' ? MEDICAL_CATEGORIES : NURSING_CATEGORIES
    const items = Array.from({ length: count }, (_, index) => ({
      id: `o${index + 1}`,
      professionalsCount: 1,
      professionalCategory: pick(rand, categories),
      moments: [pick(rand, MOMENTS)],
      action: missedAt.has(index) ? 'MISSED' : rand() < 0.82 ? 'HR' : 'HW',
      gloves: rand() < 0.25,
      notes: '',
    }))
    const hour = between(rand, 8, 13)
    handHygieneRows.push(
      handHygieneRow({
        id: `HH-${month.replace('-', '').slice(2)}-${wardIndex + 1}`,
        date: dayInMonth(month, 2 + wardIndex * 2 + between(rand, 0, 2)),
        department,
        profession,
        observer: HH_OBSERVERS[(monthIndex + wardIndex) % HH_OBSERVERS.length],
        startTime: `${pad2(hour)}:00`,
        endTime: `${pad2(hour)}:40`,
        items,
      }),
    )
  })
})

const monthPeriod = (month: string) => [`${month}-01`, `${month}-${pad2(lastDayOfMonth(month))}`]
const hasMonthlyRow = <T extends { departmentEl: string, periodStart: string }>(rows: T[], department: DemoDepartment, key: keyof T, value: string, month: string) =>
  rows.some(
    row =>
      row.departmentEl === department.el && row[key] === value && row.periodStart.startsWith(month),
  )
let wasteDocument = 900
DEMO_HISTORY_MONTHS.forEach(month => {
  const [periodStart, periodEnd] = monthPeriod(month)
  preventionDepartments.forEach((department, wardIndex) => {
    const patientDays = demoMonthlyPatientDays(department.el, month)
    // Per-1,000-patient-day figures: the dialysis unit (sessions, no patient days) has none.
    if (patientDays == null) return
    const types = ['dep-icu', 'dep-surgery', 'dep-ed'].includes(department.id)
      ? [wasteTypeLibrary[0], wasteTypeLibrary[1]]
      : [wasteTypeLibrary[0]]
    for (const type of types) {
      if (hasMonthlyRow(wasteRows, department, 'wasteTypeId', type.id, month)) continue
      const rand = seededRandom(`waste|${month}|${department.id}|${type.id}`)
      const perThousand =
        type.id === 'wt-sharps'
          ? 30 + rand() * 18
          : (department.id === 'dep-icu' ? 290 : 190) + rand() * 60
      const weight = Number(((perThousand * patientDays!) / 1000).toFixed(1))
      wasteDocument += 1
      wasteRows.push(
        wasteRow({
          id: `WST-${month.replace('-', '').slice(2)}-${wardIndex + 1}${type.id === 'wt-sharps' ? 'S' : 'I'}`,
          periodStart,
          periodEnd,
          department,
          type,
          weight,
          containers: Math.max(1, Math.round(weight / (type.id === 'wt-sharps' ? 5 : 15))),
          patientDays,
          responsible: 'Γεώργιος Αντωνίου',
          documentNumber: `ΤΠ-${wasteDocument}`,
          collectionCompany: 'EcoBio Α.Ε.',
        }),
      )
    }
  })
})

let antisepticReference = 200
DEMO_HISTORY_MONTHS.forEach((month, monthIndex) => {
  const [periodStart, periodEnd] = monthPeriod(month)
  preventionDepartments.forEach((department, wardIndex) => {
    const patientDays = demoMonthlyPatientDays(department.el, month)
    if (patientDays == null) return
    const products = ['dep-surgery', 'dep-ortho'].includes(department.id)
      ? antisepticLibrary
      : [antisepticLibrary[0]]
    for (const product of products) {
      if (hasMonthlyRow(antisepticRows, department, 'antisepticItemId', product.id, month)) continue
      const rand = seededRandom(`antiseptic|${month}|${department.id}|${product.id}`)
      const perThousand = product.metadata?.is_abhr
        ? (department.id === 'dep-icu' ? 58 : 26) + (monthIndex - DEMO_HISTORY_LEAD) * 0.9 + rand() * 6
        : 12 + rand() * 6
      antisepticReference += 1
      antisepticRows.push(
        antisepticRow({
          id: `ANT-${month.replace('-', '').slice(2)}-${wardIndex + 1}${product.metadata?.is_abhr ? 'A' : 'S'}`,
          periodStart,
          periodEnd,
          department,
          product,
          litres: Number(((perThousand * patientDays!) / 1000).toFixed(1)),
          patientDays,
          method: 'direct_measurement',
          referenceNumber: `ΔΤ-${antisepticReference}`,
          responsible: HH_OBSERVERS[wardIndex % HH_OBSERVERS.length],
        }),
      )
    }
  })
})

const [clabsi, vae, cauti, ssi] = bundleTemplateLibrary
const ward = (id: string) => preventionDepartments.find(department => department.id === id)
const BUNDLE_PLAN: [BundleTemplate, string, string, number][] = [
  [clabsi, 'dep-icu', 'Κεντρικός φλεβικός καθετήρας', 6],
  [vae, 'dep-icu', 'Μηχανικός αερισμός', 12],
  [cauti, 'dep-icu', 'Ουροκαθετήρας', 17],
  [cauti, 'dep-internal', 'Ουροκαθετήρας', 20],
  [ssi, 'dep-surgery', 'Χειρουργική επέμβαση', 9],
  // Orthopaedics and the NICU every month too, so the bundles are not all from the ICU.
  [ssi, 'dep-ortho', 'Χειρουργική επέμβαση', 14],
  [clabsi, 'dep-nicu', 'Κεντρικός φλεβικός καθετήρας', 11],
]
const BUNDLE_EXTRA: [BundleTemplate, string, string, number][] = [
  [clabsi, 'dep-surgery', 'Κεντρικός φλεβικός καθετήρας', 23],
  [cauti, 'dep-ortho', 'Ουροκαθετήρας', 16],
  [vae, 'dep-nicu', 'Μηχανικός αερισμός', 19],
]
DEMO_HISTORY_MONTHS.forEach((month, monthIndex) => {
  const plan = [...BUNDLE_PLAN, BUNDLE_EXTRA[monthIndex % BUNDLE_EXTRA.length]]
  plan.forEach(([template, departmentId, context, day], index) => {
    if (month === '2026-08' && day > 20) return
    const rand = seededRandom(`bundle|${month}|${index}`)
    const reliability = 0.84 + (monthIndex - DEMO_HISTORY_LEAD) * 0.009
    const answers = Object.fromEntries(
      template.rawElements.map(item => [
        item.id,
        rand() < 0.05 ? 'na' : rand() < reliability ? 'yes' : 'no',
      ]),
    )
    bundleRows.push(
      bundleAssessmentRow({
        id: `BND-${month.replace('-', '').slice(2)}-${index + 1}`,
        template,
        department: ward(departmentId)!,
        date: dayInMonth(month, day),
        shift: ['morning', 'afternoon', 'night'][(monthIndex + index) % 3],
        context,
        owner: HH_OBSERVERS[(monthIndex + index) % HH_OBSERVERS.length],
        answers,
      }),
    )
  })
})

// Dates follow today (src/core/data/demoClock.js).
shiftDemoDatesInPlace([handHygieneRows, wasteRows, antisepticRows, bundleRows])
// Empty-hospital preview (?helpEmpty=1): no sample records.
emptyInPreview(handHygieneRows)
emptyInPreview(wasteRows)
emptyInPreview(antisepticRows)
emptyInPreview(bundleRows)
