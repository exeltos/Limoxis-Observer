import { surveillanceDemoData } from '../surveillance/surveillanceDemoData'
import { laboratorySamples } from '../laboratory/laboratoryDemoData'
import { bundleRows,antisepticRows } from '../prevention/preventionDemoData'
import { loadHandHygieneLocal } from '../prevention/preventionStore'
import { handHygieneCompliance,type HandHygienePeriod } from '../prevention/whoHandHygieneStats'
import { antibioticDispensingRows,dddReferenceLibrary } from '../pharmacy/pharmacyDemoData'
import { awareCategoryFor } from '../pharmacy/whoAwareClassification'
import { qualityIncidents } from '../quality/qualityDemoData'
import { loadEmployees } from '../employees/employeeStore'
import { loadVaccinations } from '../employees/employeeRecordsService'
import { loadTrainingState } from '../training/trainingData'
import { loadPrevalenceSurveyLocal } from '../management/prevalenceSurveyStore'
import { collectDeviceDaySources, collectNeonatalDeviceDaySourcesByBand, BIRTH_WEIGHT_BANDS,countNeonatalCentralLineCasesMissingBirthWeight} from '../surveillance/deviceDayIndicators'
import { calculateHaiRate } from '../lira/liraHaiMetrics'
import { clinicalCases } from '../surveillance/clinicalDemoData'
import { hospitalDate, hospitalToday } from '../../core/dates/hospitalDate'
import { collectDemoQualityFood } from '../analysis/analysisDomains'
import { qualityFoodIndicatorMetrics } from '../analysis/analysisQualityFood'
import { foodSatisfactionMetrics } from '../analysis/foodSatisfaction'
import { loadSurveysLocal } from '../quality/surveys/surveyService'

// calculateHaiRate (still JS) returns null only for an unknown infection type; these are known.
type HaiRate = NonNullable<ReturnType<typeof calculateHaiRate>>

const round=(n: number,d=1)=>Number.isFinite(n)?Number(n.toFixed(d)):null

// The 8 ΕΟΔΥ reference pathogens for bacteremia/resistance reporting (ΥΑ Υ1.Γ.Π.114971/ΦΕΚ Β 388/2014).
const REFERENCE_PATHOGEN_PATTERNS={
 ecoli:'escherichia coli',
 proteus:'proteus',
 acinetobacter:'acinetobacter',
 klebsiella:'klebsiella',
 enterobacter:'enterobacter',
 pseudomonas:'pseudomonas',
 saureus:'staphylococcus aureus',
 enterococcus:'enterococcus',
}
const BACTEREMIA_PATHOGEN_PATTERNS=Object.fromEntries(Object.entries(REFERENCE_PATHOGEN_PATTERNS).map(([key,pattern])=>[`bacteremia_${key}`,pattern]))
// One EARS-Net-style reference antibiotic per pathogen, used as the resistance indicator antibiotic (3rd-gen cephalosporin or carbapenem for Enterobacterales/non-fermenters, oxacillin for MRSA, vancomycin for VRE).
const AMR_REFERENCE_ANTIBIOTIC: Record<string, string>={
 ecoli:'ceftriaxone',
 proteus:'ceftriaxone',
 enterobacter:'ceftriaxone',
 klebsiella:'meropenem',
 acinetobacter:'meropenem',
 pseudomonas:'meropenem',
 saureus:'oxacillin',
 enterococcus:'vancomycin',
}
// ΥΑ Υ1.Γ.Π.114971/ΦΕΚ Β 388/2014: staff vaccination coverage is specifically the seasonal
// influenza vaccine, not any vaccination on file. The editor's fixed dropdown value is
// 'Εποχική γρίπη' (src/features/prevention/StaffVaccinationEditor.jsx); match broader
// γρίπη/influenza/flu variants too for older or English-language records.
const FLU_VACCINE_PATTERNS=['γρίπ','influenza','flu']

// The demo period and department, as the database snapshot (private.indicator_metric_snapshot) reads them: events by
// their hospital day inside from–to (inclusive), period records (monthly consumption, patient days) when the whole
// record lies inside, «as of the end of the period» counts (active staff, vaccinated, cases open) at to. Rows carry the
// department by name (the demo's department id is its name). No period, no department: everything, as before.
export interface IndicatorDemoScope extends HandHygienePeriod { departmentId?: string | null }
type Row=Record<string, unknown>
const dayOf=(value: unknown)=>{const text=String(value||'');return /^\d{4}-\d{2}-\d{2}$/.test(text)?text:text?hospitalDate(text):''}
export function demoScope({from=null,to=null,departmentId=null}: IndicatorDemoScope={}){
 const inPeriod=(value: unknown)=>{if(!from&&!to)return true;const day=dayOf(value);return Boolean(day)&&(!from||day>=from)&&(!to||day<=to)}
 const within=(start: unknown,end: unknown)=>(!from||String(start||'')>=from)&&(!to||String(end||start||'')<=to)
 const inDepartment=(row: unknown)=>{if(!departmentId)return true;const x=(row||{}) as Row;return [x.departmentId,x.department,x.departmentEl,x.departmentEn].some(value=>value&&value===departmentId)}
 return {from,to,departmentId,inPeriod,within,inDepartment}
}
const YEAR_MS=365*86400000

// The three incidence measures of the hospital overview (owner, 15/12/2026), as distinct patients in the period, the
// same rules as the database (public.analysis_infection_incidence): C. difficile, MRSA in a blood culture, carbapenem-
// resistant Enterobacterales.
const ENTEROBACTERALES=/(escherichia|klebsiella|enterobacter|proteus|serratia|citrobacter|morganella|providencia)/
export function collectDemoIncidence({from=null,to=null,departmentId=null}: IndicatorDemoScope={}){
 const {inPeriod,inDepartment}=demoScope({from,to,departmentId})
 const rows=laboratorySamples.filter(x=>inDepartment(x)&&inPeriod(x.collectedAt)&&x.result==='positive'&&x.organism&&x.patientId&&['validated','amended'].includes(x.resultStatus as string))
 const resistantTo=(x: typeof rows[number],pattern: RegExp)=>(x.ast||[]).some(row=>row.sir==='R'&&pattern.test(String(row.drug||'').toLowerCase()))
 const patients=(keep: (x: typeof rows[number])=>boolean)=>new Set(rows.filter(keep).map(x=>x.patientId)).size
 const organism=(x: typeof rows[number])=>String(x.organism).toLowerCase(),flag=(x: typeof rows[number])=>String(x.resistance||'').toUpperCase()
 return {
  cdiff_patients:patients(x=>organism(x).includes('difficile')),
  mrsa_bsi_patients:patients(x=>organism(x).includes('staphylococcus aureus')&&x.type==='bloodCulture'&&(flag(x).includes('MRSA')||resistantTo(x,/oxacillin|cefoxitin/))),
  cre_patients:patients(x=>ENTEROBACTERALES.test(organism(x))&&(/(CRE|CPE|KPC|NDM|VIM|OXA-48|CARBAPENEM)/.test(flag(x))||resistantTo(x,/meropenem|imipenem|ertapenem/))),
 }
}

export function collectIndicatorMetrics({from=null,to=null,departmentId=null}: IndicatorDemoScope={}){
 const scope=demoScope({from,to,departmentId}),{inPeriod,within,inDepartment}=scope
 // Surveillance episodes running in the period: started by its end and still open, or started inside it.
 const cases=surveillanceDemoData.filter(x=>inDepartment(x)&&(!to||String(x.startedAt||'')<=to)&&(x.status==='active'||inPeriod(x.startedAt)))
 const active=from||to?cases:cases.filter(x=>x.status==='active')
 const resistant=active.filter(x=>x.resistance)
 // Hand hygiene: the period's sessions, by the one calculation of Home, Prevention and the Executive view.
 const hh=handHygieneCompliance(loadHandHygieneLocal().filter(inDepartment),{from,to})
 const hhOpp=hh.opportunities
 const hhOk=hh.compliant
 const abhrEligible=antisepticRows.filter(x=>x.indicatorEligible&&inDepartment(x)&&within(x.periodStart,x.periodEnd))
 const bundles=bundleRows.filter(x=>inDepartment(x)&&inPeriod(x.date))
 const training=loadTrainingState(); const assignments=(training.assignments||[]).filter((x: Row)=>inDepartment(x)&&inPeriod(x.assignedDate))
 // Staff and their influenza vaccination as of the end of the period (valid then, or given in the 12 months before).
 const employees=loadEmployees(); const activeStaff=employees.filter(x=>x.employmentStatus==='active'&&inDepartment(x))
 const toTime=to?new Date(`${to}T12:00:00Z`).getTime():null
 const validAtEnd=(x: { date?: string, validUntil?: string|null, status?: string })=>!to||(!['cancelled','canceled','rejected','expired','inactive','voided'].includes(String(x.status||'').toLowerCase())&&Boolean(x.date)&&String(x.date)<=to&&(x.validUntil?String(x.validUntil)>=to:new Date(`${x.date}T12:00:00Z`).getTime()>(toTime as number)-YEAR_MS))
 const vaccinated=new Set(loadVaccinations().filter((x: { vaccine?: string, employeeId?: string, date?: string, validUntil?: string|null, status?: string })=>FLU_VACCINE_PATTERNS.some(pattern=>String(x.vaccine||'').toLowerCase().includes(pattern))&&validAtEnd(x)).map((x: { vaccine?: string, employeeId?: string })=>x.employeeId))
 // Laboratory: samples collected in the period (hospital day), in the department.
 const samples=laboratorySamples.filter(x=>inDepartment(x)&&inPeriod(x.collectedAt))
 const mdroBsi=samples.filter(x=>x.result==='positive'&&x.organism&&x.resistance&&String(x.source||x.type||'').toLowerCase().includes('blood')).length
 const patientDays=abhrEligible.reduce((s,x)=>s+Number(x.patientDays||0),0)
 const bacteremias=samples.filter(x=>x.type==='bloodCulture'&&x.result==='positive'&&x.organism&&['validated','amended'].includes(x.resultStatus as string))
 const bacteremiaByPathogen=Object.fromEntries(Object.entries(BACTEREMIA_PATHOGEN_PATTERNS).map(([key,pattern])=>[key,bacteremias.filter(x=>String(x.organism).toLowerCase().includes(pattern)).length]))
 const bacteremiaTotal=bacteremias.filter(x=>Object.values(BACTEREMIA_PATHOGEN_PATTERNS).some(pattern=>String(x.organism).toLowerCase().includes(pattern))).length
 const validatedIsolates=samples.filter(x=>x.organism&&['validated','amended'].includes(x.resultStatus as string))
 const amrByPathogen: Record<string, number>={}
 for(const [key,organismPattern] of Object.entries(REFERENCE_PATHOGEN_PATTERNS)){
  const antibioticPattern=AMR_REFERENCE_ANTIBIOTIC[key]
  const isolates=validatedIsolates.filter(x=>String(x.organism).toLowerCase().includes(organismPattern))
  const tested=isolates.flatMap(x=>x.ast||[]).filter(row=>String(row.drug||'').toLowerCase().includes(antibioticPattern))
  amrByPathogen[`amr_tested_${key}`]=tested.length
  amrByPathogen[`amr_resistant_${key}`]=tested.filter(row=>row.sir==='R').length
 }
 const dispensing=antibioticDispensingRows.filter(x=>inDepartment(x)&&within(x.periodStart,x.periodEnd))
 const antibioticDddTotal=dispensing.reduce((sum,row)=>{
  const ddd=dddReferenceLibrary[row.productCode]
  return ddd?sum+Number(row.quantityGrams||0)/ddd:sum
 },0)
 const awareAccessDddTotal=dispensing.reduce((sum,row)=>{
  const ddd=dddReferenceLibrary[row.productCode]
  return ddd&&awareCategoryFor(row.productEn||row.product)==='access'?sum+Number(row.quantityGrams||0)/ddd:sum
 },0)
 const mdrIsolations=surveillanceDemoData.filter(x=>inDepartment(x)&&inPeriod(x.startedAt)&&x.isolation&&['MDR','XDR','PDR'].includes(x.resistance as string))
 const mdrIsolationByPathogen=Object.fromEntries(Object.entries(REFERENCE_PATHOGEN_PATTERNS).map(([key,pattern])=>[`mdr_isolation_${key}`,mdrIsolations.filter(x=>String(x.organism||'').toLowerCase().includes(pattern)).length]))
 const mdrIsolationTotal=mdrIsolations.filter(x=>Object.values(REFERENCE_PATHOGEN_PATTERNS).some(pattern=>String(x.organism||'').toLowerCase().includes(pattern))).length
 const prevalenceSurveys=loadPrevalenceSurveyLocal().filter(x=>inDepartment(x)&&inPeriod(x.surveyDate))
 const ppsPatientsTotal=prevalenceSurveys.reduce((s,x)=>s+Number(x.patientsTotal||0),0)
 const ppsPatientsWithHai=prevalenceSurveys.reduce((s,x)=>s+Number(x.patientsWithHai||0),0)
 const ppsPatientsOnAntibiotics=prevalenceSurveys.reduce((s,x)=>s+Number(x.patientsOnAntibiotics||0),0)
 // Device days of the period (each device counted from insertion to removal, cut to the period) and HAI classified in it.
 const today=hospitalToday(),haiOptions={window:from||to?{start:from||'1900-01-01',end:to||today,label:''}:null,department:departmentId||'all',today}
 const deviceDaySources=collectDeviceDaySources()
 const clabsi=calculateHaiRate(deviceDaySources,'clabsi',haiOptions) as HaiRate
 const cauti=calculateHaiRate(deviceDaySources,'cauti',haiOptions) as HaiRate
 const vap=calculateHaiRate(deviceDaySources,'vap',haiOptions) as HaiRate
 const neonatalDeviceDaysByBand=collectNeonatalDeviceDaySourcesByBand()
 const neonatalClabsiByBand: Record<string, number>={}
 for(const band of BIRTH_WEIGHT_BANDS){
  const rate=calculateHaiRate(neonatalDeviceDaysByBand[band.id],'clabsi',haiOptions) as HaiRate
  neonatalClabsiByBand[`clabsi_events_${band.id}`]=rate.events
  neonatalClabsiByBand[`central_line_days_${band.id}`]=rate.deviceDays
 }
 const incidents=qualityIncidents.filter(x=>inDepartment(x)&&inPeriod(x.date))
 const surveys=loadSurveysLocal()
 return {
  active_surveillance:active.length,
  resistant_active_surveillance:resistant.length,
  hh_compliant_actions:hhOk,
  hh_opportunities:hhOpp,
  bundle_all_or_none_pass:bundles.filter(x=>x.allOrNone).length,
  bundle_executions:bundles.length,
  abhr_litres:round(abhrEligible.reduce((s,x)=>s+Number(x.litres||0),0),1),
  training_completed:assignments.filter((x: { status?: string })=>x.status==='completed').length,
  training_assignments:assignments.length,
  active_staff:activeStaff.length,
  active_staff_with_vaccination:activeStaff.filter(x=>vaccinated.has(x.id)).length,
  open_high_incidents:incidents.filter(x=>x.severity==='high'&&x.status!=='closed').length,
  // No incident recorded at all: the incident register is not in use yet (an empty hospital), not «none open».
  incidents_recorded:incidents.length,
  mdro_bsi:mdroBsi,
  patient_days:patientDays,
  bacteremia_total:bacteremiaTotal,
  ...bacteremiaByPathogen,
  ...amrByPathogen,
  antibiotic_ddd_total:round(antibioticDddTotal,2),
  aware_access_ddd_total:round(awareAccessDddTotal,2),
  mdr_isolation_total:mdrIsolationTotal,
  ...mdrIsolationByPathogen,
  pps_patients_total:ppsPatientsTotal,
  pps_patients_with_hai:ppsPatientsWithHai,
  pps_patients_on_antibiotics:ppsPatientsOnAntibiotics,
  clabsi_events:clabsi.events,
  central_line_days:clabsi.deviceDays,
  cauti_events:cauti.events,
  urinary_catheter_days:cauti.deviceDays,
  vap_events:vap.events,
  ventilator_days:vap.deviceDays,
  ...neonatalClabsiByBand,
  neonatal_central_line_cases_missing_birth_weight:countNeonatalCentralLineCasesMissingBirthWeight(Object.values(clinicalCases).filter(x=>inDepartment(x)&&(!to||String(x.startedAt||'').slice(0,10)<=to))),
  // Quality & food safety: audits, kitchen, suppliers, patient satisfaction, risks (same rules as the Analysis section).
  ...qualityFoodIndicatorMetrics(collectDemoQualityFood({from,to},undefined,departmentId)),
  ...foodSatisfactionMetrics(surveys.surveys, (surveys.responses||[]).filter(inDepartment), inPeriod),
  // The risks belong to the hospital: no count for a department (a 0 would read as «none»), as the database.
  ...(departmentId?{quality_risks_high:undefined}:{}),
 }
}
