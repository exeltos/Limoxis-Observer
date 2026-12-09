import { describe, expect, it, vi } from 'vitest'
import { DEMO_AUTHORED_ON } from '../src/core/data/demoClock'
import { qualityAudits, qualityCapas, qualityFindings, qualityIncidents } from '../src/features/quality/qualityDemoData'
import { trainingDemoState } from '../src/features/training/trainingData'

// The Demo is written as if today were DEMO_AUTHORED_ON and every date moves
// with today (src/core/data/demoClock.ts). What has already happened (a report,
// a completed audit and its findings, a done action, a completed training) is
// dated on or before that day, so it never shows a date after today; only what
// is planned lies ahead.
const day = (value: unknown) => String(value || '').slice(0, 10)
const notAfterToday = (value: unknown) => !value || day(value) <= DEMO_AUTHORED_ON

describe('Demo records that have happened are not dated in the future', () => {
  it('quality reports, findings and their history', () => {
    for (const record of [...qualityIncidents, ...qualityFindings]) {
      expect(notAfterToday(record.date), `${record.id} ${record.date}`).toBe(true)
      for (const entry of record.history || []) expect(notAfterToday(entry.at), `${record.id} ${entry.at}`).toBe(true)
    }
  })

  it('completed and running audits, and every audit record created', () => {
    for (const audit of qualityAudits) {
      if (audit.status !== 'planned') {
        expect(notAfterToday(audit.completedDate), `${audit.id} completed ${audit.completedDate}`).toBe(true)
        expect(notAfterToday(audit.openingMeeting?.date), `${audit.id} opening`).toBe(true)
        expect(notAfterToday(audit.closingMeeting?.date), `${audit.id} closing`).toBe(true)
      }
      for (const entry of audit.history || []) expect(notAfterToday(entry.at), `${audit.id} ${entry.action} ${entry.at}`).toBe(true)
    }
  })

  it('actions marked done and the history of corrective actions', () => {
    for (const capa of qualityCapas) {
      for (const step of capa.subActions || []) if (step.done) expect(notAfterToday(step.doneAt), `${step.id} ${step.doneAt}`).toBe(true)
      for (const entry of capa.history || []) expect(notAfterToday(entry.at), `${capa.id} ${entry.at}`).toBe(true)
    }
  })

  it('a training with completions started before them', () => {
    for (const program of trainingDemoState.programs) {
      const completed = trainingDemoState.assignments.filter(item => item.programId === program.id && item.completedDate)
      for (const item of completed) {
        expect(day(program.startDate) <= day(item.completedDate), `${program.id} starts ${program.startDate}, ${item.id} completed ${item.completedDate}`).toBe(true)
        expect(notAfterToday(item.completedDate)).toBe(true)
      }
      if (day(program.startDate) > DEMO_AUTHORED_ON) expect(completed, `${program.id} is planned`).toEqual([])
    }
  })
})

describe('A Demo date moves with today once', () => {
  it('a surveillance list row keeps its dates in the full record', async () => {
    // Outside tests the Demo follows today: the full record built from a list
    // row must not move its already moved dates a second time.
    vi.stubEnv('MODE', 'development')
    vi.resetModules()
    try {
      const { demoOffsetDays } = await import('../src/core/data/demoClock')
      const { surveillanceDemoData } = await import('../src/features/surveillance/surveillanceDemoData')
      const { clinicalCases } = await import('../src/features/surveillance/clinicalDemoData')
      expect(demoOffsetDays()).toBeGreaterThan(0)
      const row = surveillanceDemoData.find(item => item.id === 'SUR-260028')
      expect(row).toBeTruthy()
      expect(clinicalCases['SUR-260028'].startedAt).toBe(row?.startedAt)
      expect(clinicalCases['SUR-260028'].completedAt).toBe(row?.reviewDue)
    } finally {
      vi.unstubAllEnvs()
      vi.resetModules()
    }
  })
})
