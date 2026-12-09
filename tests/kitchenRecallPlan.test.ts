// The recall plan and the real recall of the kitchen (owner, 06/12/2026): the written plan (with the suggested one
// until the kitchen writes its own), a recall that holds its batches while open, whom it notified, its log, its
// documents, and the database rule that refuses a held batch in production.
import { describe, expect, it } from 'vitest'
import { kitchenDemoState } from '../src/features/kitchen/kitchenDemoData'
import { resolveKitchenLocation } from '../src/features/kitchen/kitchenModel'
import { recallTrace } from '../src/features/kitchen/kitchenRecallModel'
import { SUGGESTED_RECALL_STEPS, heldBatchIds, liveRecallProblems, newRecall, noticeProgress, openRecalls, recallFindings, recallPlan } from '../src/features/kitchen/kitchenLiveRecallModel'
import { haccpPlanDocument, kitchenListExport, liveRecallDocument, recallNoticeDocument } from '../src/features/kitchen/kitchenReports'
import { fromRow, kitchenErrorMessage, toRow } from '../src/features/kitchen/kitchenService'
import { readSource } from './helpers/readSource'

const state = kitchenDemoState()

describe('Kitchen recall plan', () => {
  it('shows the suggested plan until the kitchen writes its own', () => {
    const suggested = recallPlan({})
    expect(suggested.steps).toHaveLength(SUGGESTED_RECALL_STEPS.length)
    expect(suggested.steps[0]).toContain('δέσμευση')
    expect(suggested.contacts.map(item => item.role)).toContain('ΕΦΕΤ (Περιφερειακή Διεύθυνση)')
    expect(suggested).toMatchObject({ suggestedSteps: true, suggestedTriggers: true, suggestedContacts: true })
    expect(recallPlan({}, 'en').contacts[0].role).toContain('EFET')
    const written = recallPlan({ recallLead: 'Α. Υπεύθυνη', recallSteps: 'Βήμα ένα\n\n Βήμα δύο ', recallContacts: [{ role: 'ΕΦΕΤ', name: 'Γραφείο', phone: '2410 000000', email: '' }, { role: '', name: '', phone: '', email: '' }] })
    expect(written.steps).toEqual(['Βήμα ένα', 'Βήμα δύο'])
    expect(written.contacts).toEqual([{ role: 'ΕΦΕΤ', name: 'Γραφείο', phone: '2410 000000', email: '' }])
    expect(written).toMatchObject({ lead: 'Α. Υπεύθυνη', suggestedSteps: false, suggestedTriggers: true, suggestedContacts: false })
  })

  it('keeps the plan in the kitchen settings and prints it with the HACCP plan', () => {
    expect(toRow('kitchen_settings', { recallLead: 'Α', recallContacts: [{ role: 'ΕΦΕΤ', name: '', phone: '', email: '' }] })).toEqual({ recall_lead: 'Α', recall_contacts: [{ role: 'ΕΦΕΤ', name: '', phone: '', email: '' }] })
    const doc = haccpPlanDocument(state as unknown as Parameters<typeof haccpPlanDocument>[0])
    const titles = (doc.sections || []).map(section => section.title)
    expect(titles).toEqual(expect.arrayContaining(['Σχέδιο ανάκλησης', 'Πότε ξεκινά μια ανάκληση', 'Βήματα', 'Επαφές']))
  })
})

describe('Kitchen real recall', () => {
  it('notifies the supplier first, then the plan\'s contacts', () => {
    const recall = newRecall({ recallLead: 'Υπεύθυνη' })
    expect(recall).toMatchObject({ status: 'open', scenario: 'supplier_lot', source: 'supplier', leadName: 'Υπεύθυνη' })
    expect(recall.notifications?.[0]).toMatchObject({ key: 'supplier', label: 'Προμηθευτής', at: '' })
    expect(recall.notifications?.length).toBe(1 + recallPlan({}).contacts.length)
    expect(noticeProgress(recall)).toEqual({ done: 0, total: recall.notifications?.length })
  })

  it('holds the batches of an open recall only', () => {
    const open = newRecall({}, 'el', new Date(), { id: 'r1', receiptItemId: 'kri-1', heldItemIds: ['kri-1'] })
    const closed = { ...open, id: 'r2', status: 'closed', heldItemIds: ['kri-2'] }
    expect(openRecalls({ recalls: [open, closed] }).map(row => row.id)).toEqual(['r1'])
    expect([...heldBatchIds({ recalls: [open, closed] })]).toEqual(['kri-1'])
  })

  it('keeps the batches it traced as held, with the trace as found', () => {
    const recall = newRecall({}, 'el', new Date(), { receiptItemId: 'kri-1', reason: 'Salmonella' })
    const findings = recallFindings(recall, recallTrace(state, recall))
    expect(findings.heldItemIds).toEqual(['kri-1'])
    expect(findings).toMatchObject({ batchesCount: 1, stockQuantity: 2, quantityUnit: 'kg', affectedDays: 3 })
    expect(findings.traceSnapshot.batches[0].receiptItemId).toBe('kri-1')
  })

  it('asks for the subject and the reason, and the outcome to close', () => {
    expect(liveRecallProblems(newRecall({}))).toEqual(['η παρτίδα', 'η αιτία'])
    const ready = newRecall({}, 'el', new Date(), { receiptItemId: 'kri-1', reason: 'Ειδοποίηση προμηθευτή' })
    expect(liveRecallProblems(ready)).toEqual([])
    expect(liveRecallProblems(ready, 'en', { closing: true })).toEqual(['the outcome'])
    expect(liveRecallProblems({ ...ready, outcome: 'other' }, 'el', { closing: true })).toEqual(['τι έγινε'])
    expect(liveRecallProblems({ ...ready, outcome: 'returned' }, 'el', { closing: true })).toEqual([])
  })

  it('reads and writes the recall row', () => {
    const row = toRow('kitchen_recalls', { heldItemIds: ['a'], notifications: [], log: [{ at: '2026-12-06T09:00:00Z', text: 'x', byName: 'y' }], source: 'authority', outcome: '' })
    expect(row).toEqual({ held_item_ids: ['a'], notifications: [], log: [{ at: '2026-12-06T09:00:00Z', text: 'x', byName: 'y' }], source: 'authority', outcome: null })
    expect(fromRow('kitchen_recalls', { id: 'x', code: 'ANA-0001', status: 'open', reason: null })).toMatchObject({ code: 'ANA-0001', status: 'open', reason: '' })
  })

  it('has a closed recall in the demo and an open one that holds its batch', () => {
    expect(state.recalls).toHaveLength(2)
    expect(state.recalls[0]).toMatchObject({ code: 'ANA-0001', status: 'closed', outcome: 'other' })
    expect(state.recalls[0].affectedDays).toBeGreaterThan(0)
    expect(state.recalls[1]).toMatchObject({ code: 'ANA-0002', status: 'open', receiptItemId: 'kri-4' })
    expect(state.recalls[1].affectedDays).toBeGreaterThan(0)
    expect([...heldBatchIds(state)]).toEqual(['kri-4'])
  })

  it('prints the report and the notice for EFET or the supplier', () => {
    const recall = state.recalls[0]
    const trace = recallTrace(state, recall)
    const report = liveRecallDocument(recall, trace)
    expect(report.kind).toBe('Ανάκληση τροφίμου')
    expect((report.sections || []).map(section => section.title)).toEqual(expect.arrayContaining(['Αιτία', 'Ισοζύγιο μάζας', 'Ειδοποιήσεις', 'Ημερολόγιο ενεργειών', 'Αποτέλεσμα']))
    const notice = recallNoticeDocument(recall, trace, { language: 'en' })
    expect(notice.kind).toBe('Notice of a food recall')
    expect((notice.sections || []).find(section => section.title === 'Whether it was served')?.text).toContain('production days')
    const sheet = kitchenListExport('recalls', [{ ...recall, subject: 'x' }], 'el')
    expect(sheet.headers[0]).toBe('Κωδικός')
    expect(sheet.rows[0][0]).toBe('ANA-0001')
  })

  it('opens the Recalls view of Verification & recall', () => {
    expect(resolveKitchenLocation('safety', 'recalls')).toEqual({ tab: 'safety', view: 'recalls' })
    expect(resolveKitchenLocation('recalls')).toEqual({ tab: 'safety', view: 'recalls' })
    expect(kitchenErrorMessage({ message: 'KITCHEN_BATCH_HELD' })).toContain('δέσμευση')
  })
})

describe('Kitchen recall in the database', () => {
  const sql = readSource('supabase/migrations/20261231648800_kitchen_recall_plan.sql')
  it('keeps the plan in the settings and the recall in its own table, with RLS and the module gate', () => {
    expect(sql).toContain('add column if not exists recall_contacts jsonb')
    expect(sql).toContain('alter table public.kitchen_recalls enable row level security')
    expect(sql).toContain("private.current_user_kitchen_orgs('record')")
    expect(sql).toContain("private.current_user_kitchen_orgs('manage')")
    expect(sql).toContain('create policy kitchen_recalls_module_gate on public.kitchen_recalls as restrictive')
    expect(sql).toContain("('kitchen_recalls', array['kitchen'])")
    expect(sql).toContain("check (status = 'open' or (outcome is not null and closed_at is not null))")
  })
  it('refuses a held batch in production and defrosting from the app (FileMaker passes)', () => {
    expect(sql).toContain("r.status = 'open' and p_receipt_item_id = any (r.held_item_ids)")
    expect(sql.match(/raise exception 'KITCHEN_BATCH_HELD'/g)).toHaveLength(2)
    expect(sql).toContain("if coalesce(new.source, 'app') = 'app' then")
  })
  it('leaves the revokes to the owner', () => {
    const revokes = readSource('docs/sql/kitchen_recall_plan_revoke.sql')
    expect(revokes).toContain('revoke all on public.kitchen_recalls from anon;')
  })
})
