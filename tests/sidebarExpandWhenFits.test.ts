import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'

describe('left menu keeps every group open when it fits', () => {
  it('opens all groups and folds to one open group only when the menu would scroll', () => {
    const nav = readSource('src/app/SidebarNavigation.tsx')
    expect(nav).toContain('const [expandAll,setExpandAll]=useState(true)')
    expect(nav).toContain('if(expandAll&&nav&&nav.scrollHeight>nav.clientHeight+1)setExpandAll(false)')
    expect(nav).toContain("window.addEventListener('resize',again)")
    expect(nav).toContain('const isOpen=(id: string)=>expandAll?!closedGroups.includes(id):openGroup===id')
    expect(nav).toContain('open={isOpen(block.id||\'\')}')
  })
  it('is explained in the Help Center in both languages', () => {
    expect(readSource('src/core/help/helpManual.ts')).toContain("['Το αριστερό μενού',")
    expect(readSource('src/core/help/helpManualEn.ts')).toContain("['The left menu',")
  })
})
