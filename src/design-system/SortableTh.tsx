import type { SortState } from './useTableSort'

// A header cell with the ▲▼ arrows of RegistryTable, for a hand-built table that sorts its whole list with useTableSort.
export function SortableTh({ sortKey, label, sort, onSort }: { sortKey: string, label: string, sort: SortState, onSort: (key: string) => void }) {
  const on = sort.key === sortKey
  return <th aria-sort={on ? (sort.dir === 'desc' ? 'descending' : 'ascending') : 'none'}><button type="button" className="registry-sort" onClick={() => onSort(sortKey)}>{label}<span className="registry-sort-arrows" aria-hidden="true"><i className={on && sort.dir === 'asc' ? 'on' : ''}>▲</i><i className={on && sort.dir === 'desc' ? 'on' : ''}>▼</i></span></button></th>
}
