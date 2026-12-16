// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { TileChange, periodTiles } from '../src/features/dashboard/homePeriodTiles'

afterEach(cleanup)

// «Νέα επεισόδια / απομονώσεις» shows each figure's change, never their sum (owner, 16/12/2026).
describe('Two-figure tile change', () => {
  it('writes the change of each figure apart', () => {
    const { container } = render(<TileChange change={{ value: 3, second: 3, worseUp: true }} en={false} compareText="Νοέμβριος" />)
    expect(container.textContent).toBe('▲ +3 / +3')
    expect(container.querySelector('.is-worse')).not.toBeNull()
  })
  it('keeps the single figure as it was', () => {
    const { container } = render(<TileChange change={{ value: 3, worseUp: true, percentOf: 2 }} en={false} compareText="Νοέμβριος" />)
    expect(container.textContent).toBe('▲ +3 (+150%)')
  })
  it('the surveillance tile passes both changes', () => {
    const tiles = periodTiles({ newSurveillance: 3, newIsolation: 3, compare: { newSurveillance: 0, newIsolation: 0 } } as never, { language: 'el', moduleEnabled: () => true })
    const tile = tiles.find(item => item.key === 'surveillance')
    expect(tile?.change).toMatchObject({ value: 3, second: 3 })
  })
})
