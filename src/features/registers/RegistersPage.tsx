import { useCallback, useState } from 'react'
import { SearchableSelect } from '../../design-system/SearchableSelect'
import { Plus } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Page } from '../../design-system/Page'
import { ActionButton } from '../../design-system/ActionButton'
import { useLanguage } from '../../core/i18n/LanguageContext'
import { useContextualNavigation } from '../../core/navigation/useContextualNavigation'
import { RegistersPanel, useRegisterList } from './RegistersPanel'
import { FigureCards } from '../../design-system/FigureCards'
import { STALE_DAYS, isStaleRegister } from './registerFigures'
import { useRegisterAccess } from './registerAccess'
import { EquipmentList, useResources } from '../quality/resources/ResourcesPanel'
import { NO_EQUIPMENT_FILTERS } from '../quality/resources/resourceModel'
import { hospitalToday } from '../../core/dates/hospitalDate'
import type { Register } from './registerTypes'
import { useTenant } from '../../core/tenant/TenantContext'
import { ROLES } from '../../core/permissions/roles'

type EquipmentListProps = Parameters<typeof EquipmentList>[0]

// The department's registers (NICU neonates, monthly procedure sheets) and its
// meetings and its equipment: what a department records, outside the Quality Center.
export function RegistersPage() {
  const { language } = useLanguage()
  const en = language === 'en'
  const navigate = useNavigate()
  const { goTo } = useContextualNavigation('/registers')
  const list = useRegisterList()
  const access = useRegisterAccess()
  const { role } = useTenant()
  const [view, setView] = useState('registers')
  const equipment = useResources(view === 'equipment')
  const [equipmentFilters, setEquipmentFilters] = useState(NO_EQUIPMENT_FILTERS)
  // The figures above the list; «no entry for 45+ days» narrows the list to those registers.
  const [staleOnly, setStaleOnly] = useState(false)
  const todayIso = hospitalToday()
  const isQuiet = useCallback((register: Register) => isStaleRegister(register, todayIso), [todayIso])
  const active = list.registers.filter(register => register.status === 'active')
  const entries = list.registers.reduce((sum, register) => sum + (Number(register.entryCount) || 0), 0)
  const indicators = list.registers.reduce((sum, register) => sum + (register.indicators?.length || 0), 0)
  const stale = list.registers.filter(isQuiet)
  // EquipmentList (Quality, still JavaScript) reads its filterEnd default (null) as the prop's type.
  const viewSwitch = <SearchableSelect hideLabel className="registers-view-select" label={en ? 'View' : 'Προβολή'} value={view} onChange={next=>next&&(setView)(next)} options={[{ value: 'registers', label: en ? 'Registers' : 'Μητρώα' }, { value: 'equipment', label: en ? 'Equipment' : 'Εξοπλισμός' }]}/>
  // The department's meetings have their own menu entry («Meetings»).
  const action = view === 'equipment' ? null
    : access.canDefine && <ActionButton tone="primary" label={en ? 'New register' : 'Νέο μητρώο'} onClick={() => navigate('/registers/new')}><Plus size={18} /><span>{en ? 'New register' : 'Νέο μητρώο'}</span></ActionButton>
  // The Division Director reads the registers of many departments, without names (owner, 15/12/2026).
  const overseer = role === ROLES.DIVISION_DIRECTOR
  // Opened from one department of the Division Director's home (?department=, its Greek name).
  const [startDepartment] = useState(() => (typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('department') : null))
  return <Page fill title={overseer ? (en ? 'Department registers' : 'Μητρώα τμημάτων') : (en ? 'Department registers' : 'Μητρώα τμήματος')} subtitle={overseer ? (en ? 'The registers of the departments in your division: their indicators, without names, and their equipment.' : 'Τα μητρώα των τμημάτων της Διεύθυνσής σας: οι δείκτες τους, χωρίς ονόματα, και ο εξοπλισμός τους.') : (en ? 'The cases and monthly sheets your department records, the indicators computed from them, and its equipment.' : 'Τα περιστατικά και τα μηνιαία φύλλα που καταχωρεί το τμήμα σας, οι δείκτες που προκύπτουν από αυτά και ο εξοπλισμός του.')} actions={action}>
    {view === 'registers' && <FigureCards className="registers-figures" label={en ? 'Registers at a glance' : 'Σύνοψη μητρώων'}>
      <span><b>{list.loading ? '—' : active.length}</b> {en ? 'registers in use' : 'μητρώα σε χρήση'}</span>
      <span><b>{list.loading ? '—' : entries}</b> {en ? 'entries' : 'καταχωρίσεις'}</span>
      <span><b>{list.loading ? '—' : indicators}</b> {en ? 'indicators from the registers' : 'δείκτες από τα μητρώα'}</span>
      <button type="button" className={`${stale.length ? 'is-late' : ''}${staleOnly ? ' is-active' : ''}`.trim() || undefined} aria-pressed={staleOnly} onClick={() => setStaleOnly(value => !value)}><b>{list.loading ? '—' : stale.length}</b> {en ? `no entry for ${STALE_DAYS}+ days` : `χωρίς καταχώριση ${STALE_DAYS}+ ημέρες`}</button>
    </FigureCards>}
    <section className="surface registry-workspace workspace-column workspace-fill registers-workspace">
      {view === 'registers' && <RegistersPanel list={list} only={staleOnly ? isQuiet : null} filterEnd={viewSwitch} startDepartment={overseer ? startDepartment : null} />}
      {view === 'equipment' && <EquipmentList list={equipment} filters={equipmentFilters} setFilters={setEquipmentFilters as unknown as EquipmentListProps['setFilters']} filterEnd={viewSwitch as unknown as null} onOpen={row => goTo(`/quality/equipment/${row.id}`)} />}
    </section>
  </Page>
}
