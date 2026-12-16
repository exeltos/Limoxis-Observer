import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'

// Every list table sorts from its column headers (▲▼), as a common rule (owner, 16/12/2026). A table may switch the
// arrows off only for a small detail table; that number must not grow, and the lists below keep their arrows.
const files: string[] = []
const walk = (dir: string) => { for (const entry of fs.readdirSync(dir, { withFileTypes: true })) { const full = path.join(dir, entry.name); if (entry.isDirectory()) walk(full); else if (/\.tsx$/.test(entry.name)) files.push(full) } }
walk('src/features')

describe('list tables sort from their headers', () => {
  it('does not add tables without header arrows', () => {
    const off = files.reduce((total, file) => total + (readSource(file).match(/sortable=\{false\}/g) || []).length, 0)
    expect(off).toBeLessThanOrEqual(35)
  })
  it('sorts training, employees and interviews from the headers', () => {
    const training = readSource('src/features/training/TrainingMyView.tsx')
    expect(training).toContain('sort={programSort.sort} onSort={programSort.onSort}')
    expect(training).toContain('sort={ownSort.sort} onSort={ownSort.onSort}')
    expect(readSource('src/features/interviews/InterviewsPage.tsx')).toContain('<RegistryTable sort={sort} onSort={onSort} bare rows={sorted.slice(')
    const employees = readSource('src/features/employees/EmployeesPage.tsx')
    expect(employees).toContain('<SortableTh sortKey="name"')
    expect(employees).toContain('const pagedRows=sorted.slice(')
  })
})
