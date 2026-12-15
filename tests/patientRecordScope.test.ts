import { describe, it, expect } from 'vitest'
import {
  episodesForAdmission,
  ageInDays,
  inferredEpisodeForSample,
  patientSexKey,
  sampleAwaitsResult,
  sampleTone,
  samplesForAdmission,
  samplesForEpisode,
  stayDays,
} from '../src/features/surveillance/patientRecordScope'

const admission = { id: 'ADM-1', admissionDate: '2026-09-01', dischargeDate: '2026-09-10', departmentId: 'ICU' }

describe('episodesForAdmission', () => {
  const episodes = [
    { id: 'E1', admissionId: 'ADM-1', startedAt: '2026-01-01' },
    { id: 'E2', admissionId: 'ADM-2', startedAt: '2026-09-05' },
    { id: 'E3', startedAt: '2026-09-10T22:00:00', departmentId: 'ICU' },
    { id: 'E4', startedAt: '2026-09-11', departmentId: 'ICU' },
    { id: 'E5', startedAt: '2026-09-05', departmentId: 'SURGERY' },
    { id: 'E6', startedAt: '2026-09-05' },
    { id: 'E7', startedAt: '' },
    { id: 'E8', admissionId: 'ADM-1', status: 'cancelled' },
  ]

  it('without an admission, shows every episode that is not cancelled', () => {
    expect(episodesForAdmission(episodes).map(e => e.id)).toEqual(['E1', 'E2', 'E3', 'E4', 'E5', 'E6', 'E7'])
  })

  it('keeps linked episodes of this admission, and unlinked ones started within its dates and department', () => {
    // E1: linked, whatever its date. E3: discharge day counts. E6: no department is not excluded.
    // E7: no start date, so it is kept rather than hidden from every admission.
    expect(episodesForAdmission(episodes, admission).map(e => e.id)).toEqual(['E1', 'E3', 'E6', 'E7'])
  })

  it('an undated episode of another department stays out of the admission', () => {
    expect(episodesForAdmission([{ id: 'E', startedAt: '', departmentId: 'SURGERY' }], admission)).toEqual([])
  })

  it('keeps unlinked episodes of an open admission without an end date', () => {
    const open = { id: 'ADM-3', admissionDate: '2026-09-01' }
    expect(episodesForAdmission([{ id: 'E', startedAt: '2027-01-01' }], open)).toHaveLength(1)
  })
})

describe('samplesForAdmission', () => {
  const patient = { id: 'P1', recordId: 'REC-1' }
  it('keeps the patient\'s samples of the admission, including samples without a date', () => {
    const samples = [
      { id: 'S1', patientRecordId: 'REC-1', collectedAt: '2026-09-02', departmentId: 'ICU' },
      { id: 'S2', patientRecordId: 'REC-2', collectedAt: '2026-09-02' },
      { id: 'S3', patientRecordId: 'REC-1', requestedAt: '2026-09-12' },
      { id: 'S4', patientRecordId: 'REC-1' },
      { id: 'S5', patientRecordId: 'REC-1', collectedAt: '2026-09-03', departmentId: 'WARD' },
      { id: 'S6', patientId: 'P1', collectedAt: '2026-09-04' },
    ]
    // S6 has no record id, so it is matched by the patient id.
    expect(samplesForAdmission(samples, patient, admission).map(s => s.id)).toEqual(['S6', 'S1', 'S4'])
  })

  it('is empty without a patient or an admission', () => {
    expect(samplesForAdmission([{ id: 'S' }], null, admission)).toEqual([])
    expect(samplesForAdmission([{ id: 'S' }], patient, null)).toEqual([])
  })

  it('places legacy/LIS samples under the matching surveillance of the same admission', () => {
    const episodes = [
      { id: 'BLOOD-8', admissionId: 'ADM-1', startedAt: '2026-09-02', suspectedSource: 'bloodstream' },
      { id: 'BLOOD-9', admissionId: 'ADM-1', startedAt: '2026-09-03', suspectedSource: 'bloodstream' },
      { id: 'GENERIC', admissionId: 'ADM-1', startedAt: '2026-09-06', reason: 'Λοίμωξη' },
    ]
    const samples = [
      { id: 'URINE', patientRecordId: 'REC-1', collectedAt: '2026-09-02', departmentId: 'ICU', type: 'urineCulture', source: 'Ούρα' },
      { id: 'BLOOD', patientRecordId: 'REC-1', collectedAt: '2026-09-03', departmentId: 'ICU', type: 'bloodCulture', source: 'Καλλιέργεια αίματος' },
    ]
    const scoped = samplesForAdmission(samples, patient, admission, { admissions: [admission], episodes })
    expect(scoped.find(sample => sample.id === 'BLOOD')).toMatchObject({ surveillanceCase: 'BLOOD-9', surveillanceLinkInferred: true })
    expect(scoped.find(sample => sample.id === 'URINE')).toMatchObject({ surveillanceCase: 'GENERIC', surveillanceLinkInferred: true })
  })
})

describe('inferredEpisodeForSample', () => {
  const episodes = [
    { id: 'B1', startedAt: '2026-02-08', suspectedSource: 'bloodstream' },
    { id: 'B2', startedAt: '2026-02-09', suspectedSource: 'bloodstream' },
    { id: 'G', startedAt: '2026-02-12', reason: 'Λοίμωξη' },
  ]

  it('keeps an explicit case link authoritative', () => {
    expect(inferredEpisodeForSample({ id: 'S', surveillanceCase: 'B1', type: 'bloodCulture' }, episodes)?.id).toBe('B1')
  })

  it('chooses the same-day source-compatible episode first', () => {
    expect(inferredEpisodeForSample({ id: 'S', type: 'bloodCulture', source: 'Αίμα', collectedAt: '2026-02-09' }, episodes)?.id).toBe('B2')
  })

  it('uses a generic infection episode instead of an incompatible specific episode', () => {
    expect(inferredEpisodeForSample({ id: 'S', type: 'urineCulture', source: 'Ούρα', collectedAt: '2026-02-08' }, episodes)?.id).toBe('G')
  })

  it('does not attach a known source to the wrong one when there are several specific episodes', () => {
    const specific = [
      { id: 'B', startedAt: '2026-02-08', suspectedSource: 'bloodstream' },
      { id: 'R', startedAt: '2026-02-08', suspectedSource: 'respiratory' },
    ]
    expect(inferredEpisodeForSample({ id: 'S', type: 'urineCulture', collectedAt: '2026-02-08' }, specific)).toBeNull()
  })
})

describe('samplesForEpisode', () => {
  it('adds laboratory rows linked to the episode and follow-ups of its samples, once', () => {
    const episode = { id: 'SURV-1', samples: [{ id: 'LAB-1' }] }
    const rows = [
      { id: 'LAB-1' },
      { id: 'LAB-1-R1' },
      { id: 'LAB-10-R1' },
      { id: 'LAB-2', surveillanceCaseId: 'SURV-1' },
      { id: 'LAB-3', surveillanceCase: 'SURV-9' },
    ]
    const result = samplesForEpisode(episode, rows)
    expect(result.map(s => s.id)).toEqual(['LAB-1', 'LAB-1-R1', 'LAB-2'])
    expect(result[1].surveillanceCase).toBe('SURV-1')
  })

  it('is empty without an episode', () => {
    expect(samplesForEpisode(null, [{ id: 'LAB-1' }])).toEqual([])
  })
})

describe('stayDays', () => {
  it('counts the admission day as day 1', () => {
    expect(stayDays('2026-09-01', '2026-09-01')).toBe(1)
    expect(stayDays('2026-09-01T23:00:00', '2026-09-10')).toBe(10)
  })

  it('counts until today while still admitted', () => {
    expect(stayDays('2026-09-01', null, new Date('2026-09-03T08:00:00'))).toBe(3)
  })

  it('is null for missing or reversed dates', () => {
    expect(stayDays(null, '2026-09-01')).toBeNull()
    expect(stayDays('2026-09-10', '2026-09-01')).toBeNull()
    expect(stayDays('not a date', '2026-09-01')).toBeNull()
  })
})

describe('sampleTone', () => {
  it('reads the result regardless of case, pending otherwise', () => {
    expect(sampleTone({ result: 'Positive' })).toBe('positive')
    expect(sampleTone({ result: 'negative' })).toBe('negative')
    expect(sampleTone({})).toBe('pending')
  })
})

// One day count for the patient card: a neonate born and admitted on 30/11 is
// 9 days old on 9/12 and on its 10th hospital day, whatever the time of day.
describe('ageInDays and stayDays count the same calendar days', () => {
  it('reads the birth and admission day in the hospital clock', () => {
    for (const time of ['2026-12-09T06:30:00Z', '2026-12-09T11:00:00Z', '2026-12-09T21:30:00Z']) {
      expect(ageInDays('2026-11-30', new Date(time))).toBe(9)
      expect(stayDays('2026-11-30', null, new Date(time))).toBe(10)
    }
  })

  it('is 0 on the day of birth and null without a valid date', () => {
    expect(ageInDays('2026-12-09', new Date('2026-12-09T12:00:00Z'))).toBe(0)
    expect(ageInDays('2026-12-10', new Date('2026-12-09T12:00:00Z'))).toBe(0)
    expect(ageInDays('', new Date())).toBeNull()
    expect(ageInDays('not a date', new Date())).toBeNull()
  })
})

describe('patientSexKey', () => {
  it('names an infant Θήλυ / Άρρεν and an older patient Γυναίκα / Άνδρας', () => {
    expect(patientSexKey('female', 9)).toBe('copy.clinicalRecordCopy.infantFemale')
    expect(patientSexKey('male', 365)).toBe('copy.clinicalRecordCopy.infantMale')
    expect(patientSexKey('female', 366)).toBe('female')
    expect(patientSexKey('male', null)).toBe('male')
    expect(patientSexKey('other', 3)).toBe('other')
    expect(patientSexKey('', 3)).toBe('')
  })
})

describe('sampleAwaitsResult', () => {
  it('is true for a draft or pending result without an organism', () => {
    expect(sampleAwaitsResult({ id: 'LAB-1', result: 'draft', organism: null })).toBe(true)
    expect(sampleAwaitsResult({ id: 'LAB-1', result: null })).toBe(true)
    expect(sampleAwaitsResult({ id: 'LAB-1', result: 'positive', organism: 'Staphylococcus epidermidis' })).toBe(false)
    expect(sampleAwaitsResult({ id: 'LAB-1', result: 'negative' })).toBe(false)
    expect(sampleAwaitsResult(null)).toBe(false)
  })
})

describe('the patient samples order', () => {
  it('lists the samples newest first, a sample without a date last', () => {
    const episode = { id: 'SV-1', samples: [{ id: 'A', collectedAt: '2026-11-02T08:00' }, { id: 'B', collectedAt: '2026-12-10T09:30' }, { id: 'C' }] }
    const rows = [{ id: 'D', requestedAt: '2026-12-01', surveillanceCase: 'SV-1' }]
    expect(samplesForEpisode(episode, rows).map(sample => sample.id)).toEqual(['B', 'D', 'A', 'C'])
  })
})
