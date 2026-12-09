import { loadSnapshot, saveSnapshot } from '../../core/data/repository'
import type { HospitalStructureSnapshot } from './managementTypes'
import { hospitalToday } from '../../core/dates/hospitalDate'

// One snapshot on 1 January of each of the last three years (this year's the latest).
const Y = Number(hospitalToday().slice(0, 4))

const seed: HospitalStructureSnapshot[] = [
  { id: 'HSS-2401', effectiveDate: `${Y - 2}-01-01`, totalBeds: 310, icuBeds: 20, singleRooms: 40, infectionControlNurses: 2, infectiousDiseasePhysicians: 1, microbiologists: 1, notes: 'Αρχική καταγραφή δομικών δεικτών.', createdAt: `${Y - 2}-01-01T09:00:00`, createdById: 'demo-user' },
  { id: 'HSS-2501', effectiveDate: `${Y - 1}-01-01`, totalBeds: 314, icuBeds: 22, singleRooms: 44, infectionControlNurses: 3, infectiousDiseasePhysicians: 1, microbiologists: 1, notes: 'Πρόσληψη 2ου/2ης νοσηλευτή/τριας επιτήρησης λοιμώξεων.', createdAt: `${Y - 1}-01-01T09:00:00`, createdById: 'demo-user' },
  { id: 'HSS-2601', effectiveDate: `${Y}-01-01`, totalBeds: 320, icuBeds: 24, singleRooms: 48, infectionControlNurses: 3, infectiousDiseasePhysicians: 1, microbiologists: 2, notes: 'Επέκταση ΜΕΘ κατά 2 κλίνες, πρόσληψη 2ου μικροβιολόγου.', createdAt: `${Y}-01-01T09:00:00`, createdById: 'demo-user' },
]

export function loadHospitalStructureLocal(): HospitalStructureSnapshot[] { const rows = loadSnapshot('management_hospital_structure', structuredClone(seed)); return Array.isArray(rows) ? rows : structuredClone(seed) }
export function saveHospitalStructureLocal(rows: HospitalStructureSnapshot[]) { return saveSnapshot('management_hospital_structure', rows) }
