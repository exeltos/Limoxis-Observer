// Protocol-only fields of a controlled document: the kind of protocol and its
// clinical area (e.g. «Μαιευτική»). Both live in their own columns
// (controlled_documents.protocol_kind / clinical_area) and are empty for
// every other document type.

import type { Tables } from '../../core/supabase/database.types'
import type { DocumentRecord } from './documentTypes'

// A document, a draft or a patch of one (the fields it has).
type DocumentLike = Partial<DocumentRecord>

export const PROTOCOL_KINDS: Record<string, Record<string, string>>={
 el:{medical:'Ιατρικό πρωτόκολλο',nursing:'Νοσηλευτικό πρωτόκολλο',midwifery:'Μαιευτικό πρωτόκολλο',administrative:'Διοικητικό πρωτόκολλο',manual:'Εγχειρίδιο'},
 en:{medical:'Medical protocol',nursing:'Nursing protocol',midwifery:'Midwifery protocol',administrative:'Administrative protocol',manual:'Manual'},
}

const KIND_KEYS=Object.keys(PROTOCOL_KINDS.el)
const clean=(value: unknown)=>String(value??'').replace(/\s+/g,' ').trim()

export const isProtocol=(value: DocumentLike|null|undefined): value is DocumentLike=>value?.type==='protocol'

export function protocolFieldsFromRow(row: Partial<Pick<Tables<'controlled_documents'>, 'protocol_kind' | 'clinical_area' | 'source_issuer' | 'source_url'>>|null|undefined){
 return {protocolKind:row?.protocol_kind||'',clinicalArea:row?.clinical_area||'',sourceIssuer:row?.source_issuer||'',sourceUrl:row?.source_url||''}
}

// The official source of a protocol (owner 29/11/2026): the issuer (e.g. «RCOG Green-top 42») and the address of the
// guideline on its site. Only an http(s) address is kept.
export const safeSourceUrl=(value: unknown)=>{const url=String(value??'').trim();return /^https?:\/\/[^\s]+$/i.test(url)?url.slice(0,500):''}

// Columns written for a draft or patch. A non-protocol type clears both fields;
// an unknown kind is dropped rather than rejected by the database check.
export function protocolFieldsToRow(draft: DocumentLike|null|undefined){
 if(!isProtocol(draft))return {protocol_kind:null,clinical_area:null,source_issuer:null,source_url:null}
 const kind=clean(draft.protocolKind),area=clean(draft.clinicalArea).slice(0,120),issuer=clean(draft.sourceIssuer).slice(0,200)
 return {protocol_kind:KIND_KEYS.includes(kind)?kind:null,clinical_area:area||null,source_issuer:issuer||null,source_url:safeSourceUrl(draft.sourceUrl)||null}
}

// The usual clinical areas, so the English screen does not show «Λοιμώξεις»; an area typed otherwise is shown as written.
const CLINICAL_AREAS_EN: Record<string, string>={'λοιμώξεις':'Infections','πρόληψη λοιμώξεων':'Infection prevention','μαιευτική':'Obstetrics','γυναικολογία':'Gynaecology','επείγουσα ιατρική':'Emergency medicine','εντατική θεραπεία':'Intensive care','παθολογία':'Internal medicine','χειρουργική':'Surgery','αναισθησιολογία':'Anaesthesiology','παιδιατρική':'Paediatrics','νεογνολογία':'Neonatology','καρδιολογία':'Cardiology','ορθοπαιδική':'Orthopaedics','νοσηλευτική':'Nursing','φαρμακευτική':'Pharmacy','αιμοκάθαρση':'Haemodialysis'}
export const clinicalAreaLabel=(value: unknown,language='el')=>{const area=clean(value);return language==='en'?CLINICAL_AREAS_EN[area.toLocaleLowerCase('el')]||area:area}

export function protocolSummary(value: DocumentLike|null|undefined,language='el'){
 if(!isProtocol(value))return ''
 const labels=PROTOCOL_KINDS[language]||PROTOCOL_KINDS.el
 return [labels[value.protocolKind as string]||'',clinicalAreaLabel(value.clinicalArea,language)].filter(Boolean).join(' · ')
}
