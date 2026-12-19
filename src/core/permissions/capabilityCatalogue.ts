export const CAPABILITIES = Object.freeze({
  VIEW_PLATFORM: 'view_platform', VIEW_DASHBOARD: 'view_dashboard', VIEW_MY_DEPARTMENT: 'view_my_department', VIEW_MY_PROFILE: 'view_my_profile',
  VIEW_SURVEILLANCE: 'view_surveillance', VIEW_LAB: 'view_lab', VIEW_PREVENTION: 'view_prevention', VIEW_RECORDS: 'view_records', VIEW_QUALITY: 'view_quality', VIEW_CONTROLS: 'view_controls', VIEW_TRAINING: 'view_training', VIEW_COMMITTEES: 'view_committees', VIEW_DOCUMENTS: 'view_documents', VIEW_PATIENTS: 'view_patients', VIEW_STAFF: 'view_staff', VIEW_LIRA: 'view_lira', VIEW_PHARMACY: 'view_pharmacy', VIEW_OCCUPATIONAL_HEALTH: 'view_occupational_health', VIEW_INDICATORS: 'view_indicators', VIEW_ANALYSIS: 'view_analysis',
  REPORT_INCIDENT: 'report_incident', MANAGE_USERS: 'manage_users', MANAGE_ORGANIZATION: 'manage_organization', MANAGE_PLATFORM: 'manage_platform', MANAGE_CONTROLS: 'manage_controls', MANAGE_QUALITY: 'manage_quality', MANAGE_DOCUMENTS: 'manage_documents', MANAGE_STAFF_ADMIN: 'manage_staff_admin', MANAGE_OCCUPATIONAL_HEALTH: 'manage_occupational_health', MANAGE_COMMITTEES: 'manage_committees', MANAGE_TRAINING: 'manage_training', MANAGE_PHARMACY: 'manage_pharmacy', MANAGE_INDICATORS: 'manage_indicators', MANAGE_BED_DAYS: 'manage_bed_days', MANAGE_ROLES: 'manage_roles', MANAGE_EXTERNAL_REFERENCES: 'manage_external_references', MANAGE_LIBRARIES: 'manage_libraries', MANAGE_ANNOUNCEMENTS: 'manage_announcements',
  SUBMIT_DOCUMENT_REVIEW: 'submit_document_review', APPROVE_DOCUMENT: 'approve_document', PUBLISH_DOCUMENT: 'publish_document', SUPERSEDE_DOCUMENT: 'supersede_document', ARCHIVE_DOCUMENT: 'archive_document', DELETE_DOCUMENT_DRAFT: 'delete_document_draft',
  EXECUTE_CONTROL: 'execute_control', EDIT_CONTROL_DEFINITION: 'edit_control_definition', EDIT_CONTROL_EXECUTION: 'edit_control_execution', VOID_CONTROL_EXECUTION: 'void_control_execution', ARCHIVE_CONTROL_DEFINITION: 'archive_control_definition', DELETE_CONTROL_DRAFT: 'delete_control_draft',
  CREATE_COMMITTEE: 'create_committee', MANAGE_COMMITTEE_MEMBERS: 'manage_committee_members', CREATE_COMMITTEE_MEETING: 'create_committee_meeting', EDIT_COMMITTEE_MINUTES: 'edit_committee_minutes', FINALIZE_COMMITTEE_MINUTES: 'finalize_committee_minutes', MANAGE_COMMITTEE_DECISIONS: 'manage_committee_decisions', MANAGE_COMMITTEE_DOCUMENTS: 'manage_committee_documents', ARCHIVE_COMMITTEE: 'archive_committee',
  REVIEW_CLINICAL: 'review_clinical', CLOSE_SURVEILLANCE: 'close_surveillance', RECORD_CLINICAL_ASSESSMENT: 'record_clinical_assessment', MANAGE_LAB_SAMPLES: 'manage_lab_samples', REQUEST_LAB_SAMPLES: 'request_lab_samples', PROPOSE_LAB_POSITIVE: 'propose_lab_positive', RESOLVE_LAB_PROPOSAL: 'resolve_lab_proposal', VALIDATE_LAB_RESULTS: 'validate_lab_results', COMMUNICATE_CRITICAL_RESULTS: 'communicate_critical_results', CLASSIFY_RESISTANCE: 'classify_resistance', REOPEN_LAB_RECORD: 'reopen_lab_record', MANAGE_ANTIMICROBIAL_THERAPY: 'manage_antimicrobial_therapy', MANAGE_ISOLATION: 'manage_isolation', REASSESS_SURVEILLANCE: 'reassess_surveillance', RECORD_SURVEILLANCE_OUTCOME: 'record_surveillance_outcome', REOPEN_SURVEILLANCE: 'reopen_surveillance',
  CREATE_RECORDS: 'create_records', EDIT_RECORDS: 'edit_records', DELETE_RECORDS: 'delete_records', COMPLETE_RECORDS: 'complete_records', APPROVE_RECORDS: 'approve_records', ATTACH_FILES: 'attach_files', PRINT_RECORDS: 'print_records', EXPORT_RECORDS: 'export_records', ASSIGN_RECORDS: 'assign_records',
  CREATE_PATIENT: 'create_patient', EDIT_PATIENT: 'edit_patient', DELETE_PATIENT: 'delete_patient', CREATE_SURVEILLANCE: 'create_surveillance', EDIT_SURVEILLANCE: 'edit_surveillance', DELETE_SURVEILLANCE: 'delete_surveillance', RECORD_HAND_HYGIENE: 'record_hand_hygiene', RECORD_WASTE: 'record_waste', RECORD_ANTISEPTIC: 'record_antiseptic', RECORD_PREVENTION_BUNDLE: 'record_prevention_bundle', RECORD_PHARMACY_CONSUMPTION: 'record_pharmacy', MANAGE_HOSPITAL_STRUCTURE: 'manage_hospital_structure', RECORD_PREVALENCE_SURVEY: 'record_prevalence_survey',
  VIEW_KITCHEN: 'view_kitchen', RECORD_KITCHEN: 'record_kitchen', MANAGE_KITCHEN: 'manage_kitchen',
  VIEW_DIALYSIS: 'view_dialysis', RECORD_DIALYSIS: 'record_dialysis', MANAGE_DIALYSIS: 'manage_dialysis',
  VIEW_EXECUTIVE_DASHBOARD: 'view_executive_dashboard', VIEW_INTERVIEWS: 'view_interviews', MANAGE_INTERVIEWS: 'manage_interviews', VIEW_DIVISION_INTERVIEWS: 'view_division_interviews',
  // E-mailing suppliers for their expired certificates: the Platform Owner, Hospital Admin
  // and Quality Manager, and the members designated (add-on supplier_renewal_sender).
  SEND_SUPPLIER_RENEWALS: 'send_supplier_renewals',
  // Expiry replacement requests (owner, 17/12/2026): the Nursing Directorate decides; the warehouse add-on delivers supplies.
  DECIDE_REPLACEMENTS: 'decide_replacements', SUPPLY_REPLACEMENTS: 'supply_replacements',
})

import { CUSTOM_ROLE_CLASSES,DATA_SCOPES,SENSITIVITY } from './scopeTypes.js'
import { capabilityLabels } from './capabilityLabels.js'
import type { CapabilityDefinition } from './types'

const SYSTEM_ONLY=new Set(['manage_platform','view_platform','manage_users','manage_roles','manage_organization'])
// Granted only through an add-on: never by a custom role.
const ADD_ON_ONLY=new Set(['send_supplier_renewals','supply_replacements'])
const SENSITIVE=new Set(['view_occupational_health','manage_occupational_health','review_clinical','record_clinical_assessment','view_interviews','manage_interviews','view_division_interviews'])
const GOVERNANCE_ACTIONS=new Set(['validate_lab_results','reopen_lab_record','reopen_surveillance','close_surveillance','approve_records','delete_records','complete_records','approve_document','publish_document','supersede_document','archive_document','delete_document_draft','void_control_execution','archive_control_definition','delete_control_draft','create_committee','finalize_committee_minutes','archive_committee'])
const domainFor=(id:string)=>id.includes('kitchen')?'kitchen':id.includes('dialysis')?'clinical':id.includes('supplier')?'quality':id.includes('occupational')?'occupational_health':id.includes('pharmacy')||id.includes('antimicrobial')?'pharmacy':id.includes('indicator')?'indicators':id.includes('lab')||id.includes('resistance')||id.includes('critical')?'laboratory':id.includes('surveillance')||id.includes('patient')||id.includes('clinical')||id.includes('isolation')?'clinical':id.includes('quality')?'quality':id.includes('committee')?'committees':id.includes('document')?'documents':id.includes('control')?'controls':id.includes('training')?'training':id.includes('staff')||id.includes('interview')?'workforce':id.includes('executive')?'general':id.includes('platform')?'platform':id.includes('organization')||id.includes('users')||id.includes('roles')?'administration':'general'
const actionFor=(id:string)=>id.split('_')[0]
const titleFor=(id:string)=>id.split('_').map((word:string)=>word[0].toUpperCase()+word.slice(1)).join(' ')

export const capabilityCatalogue:Readonly<Record<string, CapabilityDefinition>>=Object.freeze(Object.fromEntries(Object.values(CAPABILITIES).map(id=>{
 const systemOnly=SYSTEM_ONLY.has(id),sensitive=SENSITIVE.has(id)
 const defaultScope=id.includes('my_')?DATA_SCOPES.SELF:id.includes('platform')?DATA_SCOPES.PLATFORM:DATA_SCOPES.ORGANIZATION
 const [descriptionEl,descriptionEn]=capabilityLabels[id]??[titleFor(id),titleFor(id)]
 const governanceAction=GOVERNANCE_ACTIONS.has(id)
 return [id,Object.freeze({id,domain:domainFor(id),actionType:actionFor(id),descriptionEl,descriptionEn,allowedScopes:Object.freeze(defaultScope===DATA_SCOPES.PLATFORM?[DATA_SCOPES.PLATFORM]:[DATA_SCOPES.SELF,DATA_SCOPES.DEPARTMENT,DATA_SCOPES.ORGANIZATION]),defaultScope,maximumScope:defaultScope===DATA_SCOPES.PLATFORM?DATA_SCOPES.PLATFORM:DATA_SCOPES.ORGANIZATION,sensitivity:systemOnly?SENSITIVITY.SECURITY:sensitive?SENSITIVITY.SENSITIVE:SENSITIVITY.STANDARD,customRoleClass:systemOnly?CUSTOM_ROLE_CLASSES.SYSTEM_ONLY:sensitive||governanceAction||ADD_ON_ONLY.has(id)?CUSTOM_ROLE_CLASSES.RESTRICTED:CUSTOM_ROLE_CLASSES.STANDARD,addOnEligible:!systemOnly&&!governanceAction,requiresOwnership:false,requiresAssignment:false,governanceAction,rlsMode:defaultScope})]
})))

export const capabilityDefinition=(id:string):CapabilityDefinition|null=>capabilityCatalogue[id]??null
export const isCustomRoleEligible=(id:string)=>capabilityDefinition(id)?.customRoleClass===CUSTOM_ROLE_CLASSES.STANDARD
