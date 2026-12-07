// EuroSCORE II (Nashef SAM et al., Eur J Cardiothorac Surg 2012;41:734–745): the predicted in-hospital mortality of a
// cardiac operation, as %. Logistic model: mortality = eʸ / (1 + eʸ), y = β0 + Σ βi·xi. Pure, for the ICU register
// (owner 01/12/2026: «να μπορώ να κάνω υπολογισμό όποια κλίμακα κι αν διαλέξω»).

export const EUROSCORE_II_CONSTANT = -5.324537

export const EUROSCORE_II_BETA = Object.freeze({
  age: 0.0285181,
  female: 0.2196434,
  renalModerate: 0.303553, // creatinine clearance 50–85 ml/min
  renalSevere: 0.8592256, // creatinine clearance < 50 ml/min
  dialysis: 0.6421508, // on dialysis, whatever the clearance
  extracardiacArteriopathy: 0.5360268,
  poorMobility: 0.2407181,
  previousCardiacSurgery: 1.118599,
  chronicLungDisease: 0.1886564,
  activeEndocarditis: 0.6194522,
  criticalPreoperativeState: 1.086517,
  diabetesOnInsulin: 0.3542749,
  nyha2: 0.1070545, nyha3: 0.2958358, nyha4: 0.5597929,
  ccs4: 0.2226147,
  lvModerate: 0.3150652, lvPoor: 0.8084096, lvVeryPoor: 0.9346919,
  recentMi: 0.1528943,
  paModerate: 0.1788899, paSevere: 0.3491475,
  urgent: 0.3174673, emergency: 0.7039121, salvage: 1.362947,
  singleNonCabg: 0.0062118, twoProcedures: 0.5521478, threeProcedures: 0.9724533,
  thoracicAorta: 1.159787,
})

export type EuroscoreRenal = 'normal' | 'moderate' | 'severe' | 'dialysis'
export interface EuroscoreInput {
  age: number
  female?: boolean
  renal?: EuroscoreRenal
  extracardiacArteriopathy?: boolean
  poorMobility?: boolean
  previousCardiacSurgery?: boolean
  chronicLungDisease?: boolean
  activeEndocarditis?: boolean
  criticalPreoperativeState?: boolean
  diabetesOnInsulin?: boolean
  nyha?: 1 | 2 | 3 | 4
  ccs4?: boolean
  lv?: 'good' | 'moderate' | 'poor' | 'veryPoor'
  recentMi?: boolean
  pa?: 'normal' | 'moderate' | 'severe'
  urgency?: 'elective' | 'urgent' | 'emergency' | 'salvage'
  weight?: 'isolatedCabg' | 'single' | 'two' | 'three'
  thoracicAorta?: boolean
}

// Cockcroft–Gault creatinine clearance (ml/min): (140 − age) × weight / (72 × creatinine mg/dl), × 0.85 for a woman;
// creatinine in µmol/l is divided by 88.4.
export function creatinineClearance(age: number, weightKg: number, creatinine: number, unit: 'umol' | 'mgdl', female: boolean) {
  const mgdl = unit === 'umol' ? creatinine / 88.4 : creatinine
  if (!(age > 0) || !(weightKg > 0) || !(mgdl > 0)) return null
  return ((140 - age) * weightKg) / (72 * mgdl) * (female ? 0.85 : 1)
}

// The renal category of EuroSCORE II: dialysis first, then the clearance (> 85 normal, 50–85 moderate, < 50 severe).
export function renalCategory(clearance: number | null, dialysis: boolean): EuroscoreRenal {
  if (dialysis) return 'dialysis'
  if (clearance == null) return 'normal'
  return clearance < 50 ? 'severe' : clearance <= 85 ? 'moderate' : 'normal'
}

// The predicted mortality, as % with two decimals; null without an age.
export function euroscoreII(input: EuroscoreInput) {
  const b = EUROSCORE_II_BETA
  if (!(Number(input.age) > 0)) return null
  const age = Number(input.age)
  let y = EUROSCORE_II_CONSTANT + b.age * (age <= 60 ? 1 : age - 59)
  if (input.female) y += b.female
  y += ({ normal: 0, moderate: b.renalModerate, severe: b.renalSevere, dialysis: b.dialysis } as Record<EuroscoreRenal, number>)[input.renal || 'normal']
  const flags: [keyof EuroscoreInput, number][] = [['extracardiacArteriopathy', b.extracardiacArteriopathy], ['poorMobility', b.poorMobility], ['previousCardiacSurgery', b.previousCardiacSurgery],
    ['chronicLungDisease', b.chronicLungDisease], ['activeEndocarditis', b.activeEndocarditis], ['criticalPreoperativeState', b.criticalPreoperativeState],
    ['diabetesOnInsulin', b.diabetesOnInsulin], ['ccs4', b.ccs4], ['recentMi', b.recentMi], ['thoracicAorta', b.thoracicAorta]]
  for (const [key, beta] of flags) if (input[key]) y += beta
  y += [0, 0, b.nyha2, b.nyha3, b.nyha4][input.nyha || 1]
  y += { good: 0, moderate: b.lvModerate, poor: b.lvPoor, veryPoor: b.lvVeryPoor }[input.lv || 'good']
  y += { normal: 0, moderate: b.paModerate, severe: b.paSevere }[input.pa || 'normal']
  y += { elective: 0, urgent: b.urgent, emergency: b.emergency, salvage: b.salvage }[input.urgency || 'elective']
  y += { isolatedCabg: 0, single: b.singleNonCabg, two: b.twoProcedures, three: b.threeProcedures }[input.weight || 'isolatedCabg']
  const mortality = Math.exp(y) / (1 + Math.exp(y)) * 100
  return Math.round(mortality * 100) / 100
}
