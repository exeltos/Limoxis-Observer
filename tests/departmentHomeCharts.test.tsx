// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/react'
import { PositivesChart } from '../src/features/dashboard/DepartmentHomeCharts'
import { hospitalToday } from '../src/core/dates/hospitalDate'

afterEach(cleanup)

const shift = (day: string, days: number) => { const d = new Date(`${day}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10) }

// Weeks that have not begun yet are not read as zero (owner, 16/12/2026).
describe('Positive samples chart', () => {
  it('marks the weeks still to come and says so on hover', () => {
    const today = hospitalToday()
    const rows = [{ start: shift(today, -7), mdr: 1, other: 0 }, { start: shift(today, 7), mdr: 0, other: 0 }] as never
    const compare = [{ start: shift(today, -37), mdr: 0, other: 1 }, { start: shift(today, -30), mdr: 2, other: 0 }] as never
    const { container } = render(<PositivesChart rows={rows} compareRows={compare} bucket="week" from={shift(today, -7)} en={false} label="Θετικά" compareLabel="Νοέμβριος" />)
    expect(container.querySelectorAll('.dephome-chart-ahead')).toHaveLength(1)
    expect(container.querySelectorAll('.dephome-axis-ahead')).toHaveLength(1)
    const hits = container.querySelectorAll('rect[fill="transparent"]')
    fireEvent.mouseEnter(hits[1])
    expect(container.querySelector('.viz-tooltip')?.textContent).toContain('Δεν έχει έρθει ακόμη')
    expect(container.querySelector('.viz-tooltip')?.textContent).toContain('Νοέμβριος: 2')
    fireEvent.mouseEnter(hits[0])
    expect(container.querySelector('.viz-tooltip')?.textContent).not.toContain('Δεν έχει έρθει ακόμη')
  })
})
