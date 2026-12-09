import { describe, expect, it } from 'vitest'
import { applyTemplate, evaluationFromTemplate, evaluationTemplates, evaluationMonths, evaluationResult, evaluationSheetRows, evaluationTotal, everyCriterionScored, formatPercent, moveCriterion, newTemplate, presetTemplates, resultFor, templateFor, templateProblems, templatesFor, weightTotal, weightedScore } from '../src/features/quality/resources/supplierTemplates'
import { evaluationApproval, evaluationPercent, supplierCategoryLabel, supplierStatus, withSupplierStatus } from '../src/features/quality/resources/resourceModel'
import { criterionRows, evaluationFromRow, evaluationRows, scoreRows, templateChanged, templateFromRow } from '../src/features/quality/resources/supplierRelations'
import { supplierEvaluationDocument } from '../src/features/quality/resources/supplierEvaluationReport'
import { demoResources } from '../src/features/quality/resources/resourceDemoData'
import { buildCalendarEvents } from '../src/features/calendar/calendarEvents'
import type { Evaluation, EvaluationTemplate, Supplier } from '../src/features/quality/resources/resourceTypes'
import { readSource } from './helpers/readSource'

type Legacy = Evaluation & Required<Pick<Evaluation, 'scores'>>
type Templated = Evaluation & Required<Pick<Evaluation, 'criteria'>>

const TODAY = '2026-10-18'
const KITCHEN = presetTemplates('t').find(item => item.id === 't-kitchen')
const uuid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

describe('Supplier evaluation templates', () => {
  it('evaluates a kitchen supplier on the kitchen template only, and lets the evaluator pick among the others for any other supplier', () => {
    const presets = presetTemplates('t')
    expect(evaluationTemplates(presets, 'kitchen').map(item => item.name)).toEqual(['Προμηθευτής Κουζίνας'])
    const others = evaluationTemplates(presets, 'consumables').map(item => item.name)
    expect(others).toHaveLength(3)
    expect(others).not.toContain('Προμηθευτής Κουζίνας')
    expect(others[0]).toBe('Προμηθευτής Προϊόντων')
    expect(evaluationTemplates(presets, 'services')[0].name).toBe('Προμηθευτής Υπηρεσιών/Υπεργολάβος')
  })

  it('ships the four templates of the hospital form (FS.130): nine equal criteria, the last optional, approved from 3,5', () => {
    const presets = presetTemplates('t')
    expect(presets.map(item => item.name)).toEqual(['Προμηθευτής Προϊόντων', 'Προμηθευτής Υπηρεσιών/Υπεργολάβος', 'Προμηθευτής Κουζίνας', 'Προμηθευτής Εργαστηρίου'])
    for (const template of presets) {
      expect(template.criteria).toHaveLength(9)
      expect(weightTotal(template.criteria)).toBe(9)
      expect(template.criteria.map(item => item.optional)).toEqual([false, false, false, false, false, false, false, false, true])
      expect(template).toMatchObject({ scoreScale: 5, passThreshold: 70, conditionalThreshold: 70 })
    }
    expect(KITCHEN.criteria[0]).toMatchObject({ label: 'Ποιότητα προσφερόμενων προϊόντων / υπηρεσιών', weight: 1 })
    expect(KITCHEN.criteria[1].label).toMatch(/ασφάλειας τροφίμων/)
    expect(presets[3].criteria[1].label).toMatch(/ISO 15189/)
    // Approved or not: no «conditional» band when the two thresholds are the same.
    expect([resultFor(70, 70, 70), resultFor(69.9, 70, 70)]).toEqual(['approved', 'rejected'])
  })

  it('picks the template of the supplier category, a general one after, inactive ones never', () => {
    const general: EvaluationTemplate = { id: 'g', name: 'Γενικό', categories: [], active: true, criteria: [] } as never
    const off = { ...KITCHEN, id: 'off', name: 'Παλιό κουζίνας', active: false }
    const all = [...presetTemplates('t'), general, off]
    expect(templateFor(all, 'kitchen').name).toBe('Προμηθευτής Κουζίνας')
    expect(templatesFor(all, 'kitchen').map(item => item.id)).toEqual(['t-kitchen', 'g'])
    expect(templateFor(all, 'consumables').name).toBe('Προμηθευτής Προϊόντων')
    expect(templateFor(all, 'certification_body').name).toBe('Προμηθευτής Υπηρεσιών/Υπεργολάβος')
    expect(templateFor([off], 'kitchen')).toBeNull()
  })

  it('works out the weighted score live and the verdict by the thresholds', () => {
    const criteria = [{ weight: 0.2, score: 5 }, { weight: 0.3, score: 3 }, { weight: 0.5, score: '' }]
    // Only the scored ones count: (1 × 0.2 + 0.6 × 0.3) / 0.5 = 76%.
    expect(weightedScore(criteria, 5)).toBe(76)
    expect(weightedScore([{ weight: 1, score: 7 }], 10)).toBe(70)
    expect(weightedScore([{ weight: 1, score: '' }])).toBeNull()
    expect([resultFor(70, 70, 50), resultFor(69.9, 70, 50), resultFor(50, 70, 50), resultFor(49, 70, 50), resultFor(null)]).toEqual(['approved', 'conditional', 'conditional', 'rejected', 'unevaluated'])
    expect(formatPercent(76.5)).toBe('76,5%')
    expect(formatPercent(null)).toBe('—')
  })

  it('starts an evaluation on the template with its snapshot, and keeps scores when the template is chosen again', () => {
    const evaluation = evaluationFromTemplate(KITCHEN, TODAY)
    expect(evaluation).toMatchObject({ templateId: 't-kitchen', templateName: 'Προμηθευτής Κουζίνας', templateVersion: 1, passThreshold: 70, conditionalThreshold: 70, scoreScale: 5 })
    expect(evaluation.criteria).toHaveLength(9)
    expect(everyCriterionScored(evaluation)).toBe(false)
    // «Άλλο» is optional: the evaluation is complete without it, and it does not count.
    const scored = { ...evaluation, criteria: evaluation.criteria.map(item => ({ ...item, score: item.optional ? '' : 4 })) }
    expect(everyCriterionScored(scored)).toBe(true)
    expect(evaluationTotal(scored)).toBe(80)
    expect(evaluationResult(scored)).toBe('approved')
    expect(applyTemplate(scored, KITCHEN).criteria.every(item => item.score === (item.optional ? '' : 4))).toBe(true)
    expect(applyTemplate(scored, presetTemplates('t')[0]).criteria.every(item => item.score === '')).toBe(true)
  })

  it('a FileMaker evaluation keeps its total; the criteria it did not record are not invented', () => {
    const imported: Evaluation = { id: 'e', evaluatedOn: '2025-06-13', templateName: 'Προμηθευτής Προϊόντων', scoreScale: 10, passThreshold: 70, conditionalThreshold: 50, criteriaScores: 'partial', totalScore: 76.5, criteria: [{ criterionId: 'c1', label: 'Ποιότητα Προϊόντων', weight: 0.2, score: 7 }] } as never
    expect(evaluationTotal(imported)).toBe(76.5)
    expect(evaluationResult(imported)).toBe('approved')
    expect(evaluationSheetRows(imported)).toEqual([['1', 'Ποιότητα Προϊόντων', '0,2', '7 / 10', '0,14']])
    expect(evaluationSheetRows({ ...imported, criteria: [...imported.criteria, { label: 'Συνέπεια', weight: 0.2, score: '' } as never] })[1][3]).toBe('δεν καταγράφηκε')
    // An out-of-scale FileMaker total is kept as no result.
    expect(evaluationTotal({ ...imported, totalScore: null })).toBeNull()
  })

  it('checks a template before it is saved and reorders its criteria', () => {
    expect(templateProblems({ ...newTemplate(), name: 'Π', criteria: [{ label: '', weight: 0 }] as never, passThreshold: 50, conditionalThreshold: 60, frequencyMonths: 0 })).toEqual(['όνομα', 'περιγραφή σε κάθε κριτήριο', 'βάρος πάνω από 0 σε κάθε κριτήριο', 'όριο «υπό όρους» όχι πάνω από το όριο έγκρισης', 'συχνότητα 1–60 μήνες'])
    expect(templateProblems(KITCHEN)).toEqual([])
    expect(moveCriterion(['a', 'b', 'c'] as never, 2, -1)).toEqual(['a', 'c', 'b'])
    expect(moveCriterion(['a', 'b'] as never, 0, -1)).toEqual(['a', 'b'])
  })
})

describe('Suppliers on templates', () => {
  const supplier = (extra = {}): Supplier => ({ id: 's1', code: 'SUP-001', name: 'Γαλακτοκομικά', category: 'kitchen', status: 'active', certifications: [], nonconformities: [], evaluations: [], ...extra }) as never

  it('dates the next evaluation from the latest one and the frequency of the supplier, its template or 12 months', () => {
    const evaluation = { ...evaluationFromTemplate(KITCHEN, '2026-01-10'), criteria: KITCHEN.criteria.map(item => ({ criterionId: item.id, label: item.label, weight: item.weight, score: 3 })) }
    const templates = [{ ...KITCHEN, frequencyMonths: 6 }]
    expect(supplierStatus(supplier({ evaluations: [evaluation] }), TODAY, templates)).toMatchObject({ score: 60, approval: 'rejected', nextEvaluation: '2026-07-10', evaluationDue: true, evaluationMonths: 6 })
    expect(supplierStatus(supplier({ evaluations: [evaluation], evaluationMonths: 12 }), TODAY, templates)).toMatchObject({ nextEvaluation: '2027-01-10', evaluationDue: false })
    expect(evaluationMonths(supplier(), null, [])).toBe(12)
    // No scored evaluation: the decision recorded on the supplier.
    expect(supplierStatus(supplier({ approvalStatus: 'conditional' }), TODAY).approval).toBe('conditional')
  })

  it('earlier six-criterion evaluations still render and score as before', () => {
    const legacy = { evaluatedOn: '2025-09-01', scores: { quality: 3, delivery: 2, specs: 3, documents: 3, support: 3, price: 3 } }
    expect(evaluationPercent(legacy)).toBe(57)
    expect(evaluationApproval(legacy)).toBe('rejected')
    expect((evaluationFromRow({ id: 'e', evaluated_on: '2025-09-01', scores: [{ criterion: 'quality', score: 4, weight: '1.00' }] } as never) as Legacy).scores.quality).toBe(4)
    expect(supplierCategoryLabel('catering', undefined)).toBe('Κουζίνα / τρόφιμα')
  })

  it('stores a template evaluation with its snapshot and a row per criterion with label and weight', () => {
    const evaluation = { ...evaluationFromTemplate({ ...KITCHEN, id: uuid(1), criteria: KITCHEN.criteria.map((item, index) => ({ ...item, id: uuid(10 + index) })) }, TODAY), id: uuid(2) }
    evaluation.criteria = evaluation.criteria.map((item, index) => ({ ...item, score: index === 0 ? 5 : 4 }))
    const [row] = evaluationRows([evaluation])
    expect(row).toMatchObject({ template_id: uuid(1), template_name: 'Προμηθευτής Κουζίνας', template_version: 1, score_scale: 5, pass_threshold: 70, result: 'approved', criteria_scores: 'complete' })
    expect(row.total_score).toBeCloseTo(82.2, 1)
    const scores = scoreRows(evaluation, [{ id: uuid(99), criterion_id: uuid(10) }] as never)
    expect(scores).toHaveLength(9)
    expect(scores[0]).toMatchObject({ id: uuid(99), criterion: null, criterion_id: uuid(10), criterion_label: 'Ποιότητα προσφερόμενων προϊόντων / υπηρεσιών', weight: 1, score_scale: 5, score: 5, position: 0 })
    // Read back: the evaluation keeps the label and weight it was scored on.
    const back = evaluationFromRow({ id: uuid(2), evaluated_on: TODAY, template_id: uuid(1), template_name: 'Προμηθευτής Κουζίνας', template_version: 3, pass_threshold: '70.00', conditional_threshold: '50.00', score_scale: 5, total_score: '82.40', criteria_scores: 'complete', scores: scores.map(item => ({ ...item, weight: String(item.weight) })) } as never) as Templated
    expect(back).toMatchObject({ templateVersion: 3, passThreshold: 70 })
    expect(back.criteria[0]).toMatchObject({ label: 'Ποιότητα προσφερόμενων προϊόντων / υπηρεσιών', weight: 1, score: 5 })
    expect(evaluationTotal(back)).toBeCloseTo(82.2, 1)
  })

  it('a template edit raises the version only when what an evaluation keeps changes', () => {
    expect(templateChanged(KITCHEN, { ...KITCHEN, description: 'νέα περιγραφή', categories: ['kitchen', 'products'] })).toBe(false)
    expect(templateChanged(KITCHEN, { ...KITCHEN, criteria: KITCHEN.criteria.map((item, index) => (index ? item : { ...item, weight: 0.2 })) })).toBe(true)
    expect(templateChanged(null, KITCHEN)).toBe(false)
    expect(criterionRows([{ id: 'x', label: ' Α ', weight: '0.5' }, { id: 'y', label: '' }] as never)).toMatchObject([{ position: 0, label: 'Α', weight: 0.5 }])
    expect(templateFromRow({ id: 't', name: 'Τ', pass_threshold: '70.00', conditional_threshold: '50.00', frequency_months: 6, score_scale: 10, criteria: [{ id: 'b', position: 1, label: 'Β', weight: '0.4' }, { id: 'a', position: 0, label: 'Α', weight: '0.6' }] } as never)).toMatchObject({ passThreshold: 70, frequencyMonths: 6, scoreScale: 10, criteria: [{ label: 'Α', weight: 0.6 }, { label: 'Β', weight: 0.4 }] })
  })

  it('the evaluation sheet is the shared report with the criteria table, the result and signatures', () => {
    const state = demoResources()
    const rows = withSupplierStatus(state.suppliers, [], undefined, state.templates)
    const kitchen = rows.find(item => item.category === 'kitchen' && item.latestEvaluation)
    const doc = supplierEvaluationDocument(kitchen, kitchen.latestEvaluation, { nextEvaluation: kitchen.nextEvaluation, months: kitchen.evaluationMonths })
    expect(doc.kind).toBe('Φύλλο αξιολόγησης προμηθευτή')
    expect(doc.sections[0].table.rows).toHaveLength(9)
    expect(evaluationSheetRows({ scoreScale: 5, criteria: [{ label: 'Θ', weight: 0.14, score: 4 }] as never })[0][4]).toBe('0,112')
    expect(doc.meta.find(([label]) => label === 'Αποτέλεσμα')[1]).toMatch(/%/)
    expect(doc.signatures).toEqual(['Αξιολογητής', 'Υπεύθυνος Ποιότητας'])
  })

  it('the demo has templates for the four kinds and puts each next evaluation on the calendar', () => {
    const state = demoResources()
    expect(state.templates).toHaveLength(4)
    const rows = withSupplierStatus(state.suppliers, [], undefined, state.templates)
    const events = buildCalendarEvents({ suppliers: rows }, { today: TODAY })
    const supplierEvents = events.filter(event => event.kind === 'suppliers')
    // A suspended (inactive) supplier is not evaluated, so it has no date on the calendar.
    expect(supplierEvents.length).toBe(rows.filter(row => row.nextEvaluation && row.status !== 'inactive').length)
    expect(supplierEvents[0].detail).toMatch(/^Αξιολόγηση προμηθευτή/)
  })

  it('the database keeps templates to Quality and lets only Quality managers edit them', () => {
    const sql = readSource('supabase/migrations/20261122100000_quality_supplier_eval_templates.sql')
    expect(sql).toContain("'quality_supplier_eval_templates', 'quality_supplier_eval_template_criteria', 'quality_supplier_evaluation_scores', 'quality_supplier_contacts'")
    expect(sql).toMatch(/for select to authenticated using \(\s*\(select public\.current_user_is_platform_owner\(\)\)\s*or organization_id = any \(\(select private\.current_user_quality_read_orgs\(\)\)/)
    expect(sql).toMatch(/for insert to authenticated\s*with check \(\(select public\.current_user_is_platform_owner\(\)\) or organization_id = any \(\(select private\.current_user_quality_manage_orgs\(\)\)/)
    // The earlier fixed criteria stay valid; a template criterion has none.
    expect(sql).toContain("criterion text check (criterion is null or criterion in ('quality', 'delivery', 'specs', 'documents', 'support', 'price'))")
    expect(sql).not.toMatch(/\bdrop\s+(table|column|constraint)\b/i)
  })
})

describe('Supplier record header', () => {
  it('keeps «Νέα αξιολόγηση» visible as the main action, last: the shell keeps a `utility` action beside the status', () => {
    const page = readSource('src/features/quality/resources/SupplierRecordPage.jsx')
    const shell = readSource('src/design-system/EntityRecordShell.jsx')
    expect(shell).toContain('action.props.utility')
    expect(page.match(/<HeaderAction utility tone="primary"><Button/g)).toHaveLength(1)
    expect(page).toContain("'Νέα αξιολόγηση'")
    // A nonconformity is added from its own tab, not from the header.
    expect(page).not.toMatch(/<HeaderAction utility><Button variant="secondary"[^\n]*newNonconformity/)
  })
})
