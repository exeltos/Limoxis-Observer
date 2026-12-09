import { describe, expect, it } from 'vitest'
import { PROTOCOL_KINDS, protocolFieldsFromRow, protocolFieldsToRow, protocolSummary } from '../src/features/documents/protocolFields'
import { createEmptyDocumentDraft } from '../src/features/documents/DocumentForm'
import { readSource } from './helpers/readSource'

describe('protocol fields of controlled documents', () => {
  it('reads both columns into the record', () => {
    expect(protocolFieldsFromRow({ protocol_kind: 'medical', clinical_area: 'Μαιευτική' })).toEqual({ protocolKind: 'medical', clinicalArea: 'Μαιευτική', sourceIssuer: '', sourceUrl: '' })
    expect(protocolFieldsFromRow({})).toEqual({ protocolKind: '', clinicalArea: '', sourceIssuer: '', sourceUrl: '' })
  })

  it('writes them only for protocols, trimmed, with a known kind', () => {
    expect(protocolFieldsToRow({ type: 'protocol', protocolKind: 'medical', clinicalArea: '  Επείγοντα   - ΚΑΡΠΑ ' })).toEqual({ protocol_kind: 'medical', clinical_area: 'Επείγοντα - ΚΑΡΠΑ', source_issuer: null, source_url: null })
    expect(protocolFieldsToRow({ type: 'protocol', protocolKind: 'unknown', clinicalArea: '' })).toEqual({ protocol_kind: null, clinical_area: null, source_issuer: null, source_url: null })
    expect(protocolFieldsToRow({ type: 'policy', protocolKind: 'medical', clinicalArea: 'Μαιευτική' })).toEqual({ protocol_kind: null, clinical_area: null, source_issuer: null, source_url: null })
    expect(protocolFieldsToRow({ type: 'protocol', clinicalArea: 'x'.repeat(200) }).clinical_area).toHaveLength(120)
  })

  it('summarises kind and area in both languages', () => {
    const doc = { type: 'protocol', protocolKind: 'medical', clinicalArea: 'Μαιευτική' }
    expect(protocolSummary(doc, 'el')).toBe('Ιατρικό πρωτόκολλο · Μαιευτική')
    // The usual clinical areas have their English name; any other is shown as typed.
    expect(protocolSummary(doc, 'en')).toBe('Medical protocol · Obstetrics')
    expect(protocolSummary({ ...doc, clinicalArea: 'Ουρολογία παίδων' }, 'en')).toBe('Medical protocol · Ουρολογία παίδων')
    expect(protocolSummary({ type: 'protocol', clinicalArea: 'Λοιμώξεις' })).toBe('Λοιμώξεις')
    expect(protocolSummary({ type: 'policy', protocolKind: 'medical' })).toBe('')
    expect(Object.keys(PROTOCOL_KINDS.en)).toEqual(Object.keys(PROTOCOL_KINDS.el))
  })

  it('starts empty drafts without protocol fields and seeds demo protocols with them', () => {
    expect(createEmptyDocumentDraft()).toMatchObject({ protocolKind: '', clinicalArea: '' })
    const store = readSource(new URL('../src/features/documents/documentStore.js', import.meta.url))
    const protocols = store.match(/type:'protocol',[^\n]*/g) || []
    expect(protocols.length).toBeGreaterThanOrEqual(2)
    expect(protocols.every(line => /protocolKind:'medical',clinicalArea:'[^']+'/.test(line))).toBe(true)
  })
})

describe('protocol fields in the schema and the service', () => {
  it('adds both columns through an idempotent migration and reads/writes them in the service', () => {
    const migration = readSource(new URL('../supabase/migrations/20261121110000_controlled_document_protocol_fields.sql', import.meta.url))
    const service = readSource(new URL('../src/features/documents/documentService.js', import.meta.url))
    expect(migration).toMatch(/add column if not exists protocol_kind text/)
    expect(migration).toMatch(/add column if not exists clinical_area text/)
    expect(migration).toMatch(/'medical','nursing','administrative','manual'/)
    expect(service).toMatch(/document_type,protocol_kind,clinical_area,/)
    expect(service.match(/protocolFieldsToRow\(/g)).toHaveLength(3)
  })

  it('keeps the official source of a protocol: the issuer and an http(s) link only', () => {
    expect(protocolFieldsToRow({ type: 'protocol', protocolKind: 'midwifery', sourceIssuer: ' RCOG  Green-top 42 ', sourceUrl: 'https://www.rcog.org.uk/guidance/x' }))
      .toEqual({ protocol_kind: 'midwifery', clinical_area: null, source_issuer: 'RCOG Green-top 42', source_url: 'https://www.rcog.org.uk/guidance/x' })
    expect(protocolFieldsToRow({ type: 'protocol', sourceUrl: 'javascript:alert(1)' }).source_url).toBeNull()
    expect(protocolFieldsFromRow({ source_issuer: 'NICE NG235', source_url: 'https://www.nice.org.uk/guidance/ng235' })).toMatchObject({ sourceIssuer: 'NICE NG235', sourceUrl: 'https://www.nice.org.uk/guidance/ng235' })
  })
})
