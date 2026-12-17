// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'
import { forgetSelectedRows, isLastRecord, lastRecordClass, lastRecordParts, rememberRecordPath } from '../src/core/navigation/lastRecord'

// The record opened last, or just created, is marked in its list (owner, 16/12/2026).
describe('the record opened last is marked in its list', () => {
  beforeEach(() => window.sessionStorage.clear())
  it('remembers the record address and matches the row that leads to it', () => {
    rememberRecordPath('/training/abc%20123/?tab=x')
    expect(isLastRecord('/training/abc 123')).toBe(true)
    expect(lastRecordClass('/training/other')).toBe('')
    expect(lastRecordClass('/training/abc 123')).toBe('registry-row-returned')
    expect([...lastRecordParts()]).toEqual(['abc 123'])
  })
  it('forgets the rows the lists kept, so only the newest record is marked', () => {
    window.sessionStorage.setItem('limoxis.registry.employees.selected', 'E1')
    window.sessionStorage.setItem('limoxis.registry.employees.view', '{}')
    forgetSelectedRows()
    expect(window.sessionStorage.getItem('limoxis.registry.employees.selected')).toBeNull()
    expect(window.sessionStorage.getItem('limoxis.registry.employees.view')).toBe('{}')
  })
  it('is wired into every record page and every list table', () => {
    expect(readSource('src/design-system/EntityRecordShell.tsx')).toContain('useEffect(()=>{forgetSelectedRows();rememberRecordPath(location.pathname)},[location.pathname])')
    const table = readSource('src/design-system/RegistryTable.tsx')
    expect(table).toContain("recentIds.has(String(rowKey(row,index)))")
    expect(readSource('src/core/navigation/useRegistryMemory.ts')).toContain('highlightId===id||recentIds.has(String(id))')
    expect(readSource('src/features/training/TrainingMyView.tsx')).toContain('lastRecordClass(`/training/${programId}`)')
  })
})
