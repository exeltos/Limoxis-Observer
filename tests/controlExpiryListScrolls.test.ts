import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'

// The medicines/supplies entry: the card clips what overflows, so the list must scroll inside it.
// The main part of the entry (.control-exec-main) takes the room left and the groups are the scroller.
describe('the medicines and supplies list scrolls to its last item', () => {
  it('the main part of the entry is not held to its content height', () => {
    expect(readSource('src/styles/design-system.css')).toContain('.control-execution-page-editor:has(.control-expiry-entry)>*:not(.control-exec-main){flex:none}')
    const css = readSource('src/features/controls/controlsScreens.css')
    expect(css).toContain('.control-execution-page-editor:has(.control-expiry-entry)>.control-exec-main:is(div,#lo-control-form){flex:1;min-height:0;display:flex;flex-direction:column}')
    expect(css).toContain('.control-expiry-groups:is(div,#lo-control-form){flex:1;min-height:0;overflow:auto')
    expect(readSource('src/features/controls/ControlExecutionForm.tsx')).toContain('control-exec-main')
  })
})
