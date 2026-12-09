import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Scale } from 'lucide-react'
import { FilterSelect } from '../../design-system/FilterBar'
import { SignalBadge } from '../../design-system/StatusBadge'
import { useLanguage } from '../../core/i18n/LanguageContext'
import { matchesSearch } from '../../core/i18n/searchMatch'
import { loadRegister } from '../legislation/legislationService'
import { KINDS, REGISTER_STATES, buildRegister, codeLabel, isFoodText, kindLabel, registerExport, registerStateLabel, registerStateTone } from '../legislation/legislationModel'
import { ComplianceBar } from '../legislation/LegislationPage'
import { KitchenList } from './KitchenShared'
import type { RegisterEntry } from '../legislation/legislationModel'
import '../legislation/legislation.css'

// The food, hygiene, HACCP and ISO 22000 texts of the platform's legislation library, as the
// hospital's register keeps them (Σχέδιο HACCP › Νομοθεσία). The kitchen manager marks each
// requirement in the text's record (/kitchen/legislation/:id), without Quality access.
export function useFoodLegislation(organizationId: string | null | undefined, active: boolean) {
  const [state, setState] = useState<{ loading: boolean, entries: RegisterEntry[] }>({ loading: true, entries: [] })
  const reload = useCallback(() => loadRegister(organizationId)
    .then(data => setState({ loading: false, entries: buildRegister(data.versions, data.rows).filter(entry => isFoodText(entry.text)).sort((a, b) => a.text.code.localeCompare(b.text.code)) }))
    .catch(error => { console.error(error); setState({ loading: false, entries: [] }) }), [organizationId])
  useEffect(() => { if (active) void reload() }, [active, reload])
  return state
}

// «4 από 6»: the requirements that comply out of those that apply (a partial one counts as not yet).
export const foodComplianceText = (entry: RegisterEntry, language: string) => {
  const { compliant, assessable } = entry.summary
  return language === 'en' ? `${compliant} of ${assessable}` : `${compliant} από ${assessable}`
}

export const foodLegislationExport = (entries: RegisterEntry[], language: string) => ({ ...registerExport(entries, language), name: language === 'en' ? 'kitchen-legislation' : 'nomothesia-kouzinas' })

export function filterFoodLegislation(entries: RegisterEntry[], query: string, state: string, language: string, kind = 'all') {
  return entries.filter(entry => (state === 'all' || entry.state === state) && (kind === 'all' || entry.text.kind === kind) && matchesSearch(query, [entry.text.code, codeLabel(entry.text.code, language), entry.text.title, entry.text.reference, kindLabel(entry.text.kind, language), registerStateLabel(entry.state, language), foodComplianceText(entry, language)]))
}

interface PanelProps { entries: RegisterEntry[], loading: boolean, query: string, state: string, kind: string, onFilters: (next: { query?: string, state?: string, kind?: string }) => void, onOpen: (id: string) => void, switcher?: ReactNode }
export function KitchenLegislationPanel({ entries, loading, query, state, kind, onFilters, onOpen, switcher = null }: PanelProps) {
  const { language } = useLanguage()
  const en = language === 'en'
  const rows = useMemo(() => filterFoodLegislation(entries, query, state, language, kind).map(entry => ({ ...entry, id: entry.text.id })), [entries, query, state, kind, language])
  // The kinds the texts have (regulations, guidelines, standards…), for the «Kind» filter.
  const kinds = KINDS.filter(item => entries.some(entry => entry.text.kind === item.value))
  return <KitchenList rows={rows} query={query} onQueryChange={value => onFilters({ query: value })} placeholder={en ? 'Search…' : 'Αναζήτηση…'} end={switcher}
    activeFilters={(state !== 'all' ? 1 : 0) + (kind !== 'all' ? 1 : 0)} onClear={() => onFilters({ query: '', state: 'all', kind: 'all' })} initialPageSize={25}
    filters={<><FilterSelect label={en ? 'Kind' : 'Είδος'} value={kind} onChange={value => onFilters({ kind: value })}><option value="all">{en ? 'All' : 'Όλα'}</option>{kinds.map(item => <option key={item.value} value={item.value}>{item.label[en ? 1 : 0]}</option>)}</FilterSelect><FilterSelect label={en ? 'Status' : 'Κατάσταση'} value={state} onChange={value => onFilters({ state: value })}><option value="all">{en ? 'All' : 'Όλες'}</option>{REGISTER_STATES.map(item => <option key={item.value} value={item.value}>{item.label[en ? 1 : 0]}</option>)}</FilterSelect></>}
    columns={[{ key: 'text', label: en ? 'Text' : 'Κείμενο' }, { key: 'kind', label: en ? 'Kind' : 'Είδος' }, { key: 'compliance', label: en ? 'Compliance' : 'Συμμόρφωση' }, { key: 'state', label: en ? 'Status' : 'Κατάσταση' }]}
    empty={!loading && !rows.length} emptyIcon={Scale}
    emptyTitle={en ? 'No food legislation yet' : 'Δεν υπάρχει ακόμη νομοθεσία τροφίμων'} emptyText={en ? 'The texts appear here when the platform publishes them.' : 'Τα κείμενα εμφανίζονται εδώ όταν τα δημοσιεύει η πλατφόρμα.'}
    rowProps={row => ({ className: 'registry-row-clickable', onClick: () => onOpen(row.text.id) })}
    renderRow={row => <>
      <td><strong>{row.text.title}</strong><small>{[codeLabel(row.text.code, language), row.text.reference].filter(Boolean).join(' · ')}</small></td>
      <td>{kindLabel(row.text.kind, language)}</td>
      <td>{row.state === 'new' || row.state === 'not_applicable' ? '—' : <><ComplianceBar summary={row.summary} language={language} /><small>{foodComplianceText(row, language)}</small></>}</td>
      <td><SignalBadge tone={registerStateTone(row.state)}>{registerStateLabel(row.state, language)}</SignalBadge></td>
    </>} />
}
