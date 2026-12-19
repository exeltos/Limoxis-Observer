import { describe, expect, it } from 'vitest'
import { navigationFor, sidebarLayout } from '../src/app/navigation'
import { ROLES } from '../src/core/permissions/roles'
import { readSource } from './helpers/readSource'

// The sidebar order is part of each role's workspace: daily work first, the
// calendar closing the main list, then "More" and the Management Center.
// Hospital leadership (Administrator, Platform Owner in a hospital) has headed
// groups instead; an entry in a group reads `group:key`.
const order = role => navigationFor({ role }).map(item => item.group ? `${item.group}:${item.key}` : item.key)

describe('sidebar order per role', () => {
  it('groups the Hospital Administrator menu under headed groups, the Management Center last', () => {
    expect(order(ROLES.HOSPITAL_ADMIN)).toEqual([
      'overview:dashboard', 'overview:executiveDashboard', 'overview:calendar',
      'clinical:surveillance', 'clinical:laboratory', 'clinical:dialysis', 'clinical:prevention', 'clinical:pharmacy',
      'operations:controls', 'operations:replacements', 'operations:cultureProgramme', 'operations:kitchen',
      'quality:quality', 'quality:qualityMeasures', 'quality:meetings', 'quality:documents', 'quality:library',
      'staff:employees', 'staff:rosters', 'staff:training', 'staff:interviews',
      'management:management',
    ])
    expect(sidebarLayout(ROLES.HOSPITAL_ADMIN, navigationFor({ role: ROLES.HOSPITAL_ADMIN })).map(block => [block.kind, block.id])).toEqual([
      ['group', 'overview'], ['group', 'clinical'], ['group', 'operations'], ['group', 'quality'], ['group', 'staff'], ['group', 'management'],
    ])
  })

  it('gives the Platform Owner in a hospital the same groups, with Pharmacy and Occupational Health', () => {
    const owner = order(ROLES.PLATFORM_OWNER)
    expect(owner.filter(key => !key.startsWith('staff:occupationalHealth'))).toEqual(order(ROLES.HOSPITAL_ADMIN))
    expect(owner).toContain('clinical:pharmacy')
    expect(owner).toContain('staff:occupationalHealth')
  })

  it('keeps the Director on «Indicators» (the executive dashboard), documents, the Library and the calendar, without Home', () => {
    expect(order(ROLES.HOSPITAL_DIRECTOR)).toEqual(['executiveDashboard', 'documents', 'library', 'calendar'])
  })

  it('calls the dashboard «Home» and the executive dashboard «Indicators»; the indicators list stays only for roles without it', () => {
    const labels = role => navigationFor({ role }).map(item => item.label || item.key)
    expect(labels(ROLES.HOSPITAL_ADMIN).slice(0, 2)).toEqual(['sidebarNav.home', 'sidebarNav.indicators'])
    for (const role of [ROLES.HOSPITAL_ADMIN, ROLES.PLATFORM_OWNER, ROLES.HOSPITAL_DIRECTOR]) expect(order(role).join(' '), role).not.toMatch(/(^|[: ])indicators( |$)/)
    expect(navigationFor({ role: ROLES.INFECTION_CONTROL_MEMBER }).map(item => item.key)).toContain('indicators')
    // The pharmacy sees its indicators in the «Indicators» tab of Pharmacy.
    expect(navigationFor({ role: ROLES.PHARMACY }).map(item => item.key)).not.toContain('indicators')
    // «Indicators & objectives» holds the indicators: one entry, never both.
    for (const role of [ROLES.INFECTION_CONTROL_LEAD, ROLES.QUALITY_MANAGER]) {
      const keys = navigationFor({ role }).map(item => item.key)
      expect(keys, role).toContain('qualityMeasures')
      expect(keys, role).not.toContain('indicators')
    }
  })

  it('gives the department roles one calendar (their own), and the demo the grouped menu', () => {
    for (const role of [ROLES.DEPARTMENT_MANAGER, ROLES.DEPARTMENT_USER, ROLES.LINK_NURSE]) {
      const keys = navigationFor({ role }).map(item => item.key)
      expect(keys, role).toContain('departmentCalendar')
      expect(keys, role).not.toContain('calendar')
      // Their meetings have an entry of their own, right after the calendar.
      expect(keys.indexOf('departmentMeetings'), role).toBe(keys.indexOf('departmentCalendar') + 1)
    }
    expect(sidebarLayout(ROLES.DEMO, navigationFor({ role: ROLES.DEMO })).every(block => block.kind === 'group')).toBe(true)
  })

  it('puts the staff screens of every role that sees three or more of them under one «Staff» group', () => {
    for (const role of Object.values(ROLES)) {
      const items = navigationFor({ role })
      const staff = items.filter(item => ['employees', 'training', 'interviews', 'occupationalHealth'].includes(item.key))
      // Two staff screens stay in the list: a group would only add a click.
      if (staff.length === 2) expect(staff.some(item => item.group === 'staff'), role).toBe(false)
      if (staff.length < 3) continue
      expect(staff.every(item => item.group === 'staff'), role).toBe(true)
      expect(sidebarLayout(role, items).filter(block => block.kind === 'group' && block.id === 'staff'), role).toHaveLength(1)
    }
    expect(order(ROLES.HR_OFFICE)).toEqual(['dashboard', 'staff:employees', 'staff:interviews', 'staff:training', 'calendar', 'more:documents', 'more:library'])
  })

  it('shows «More» once at most', () => {
    for (const role of Object.values(ROLES)) expect(sidebarLayout(role, navigationFor({ role })).filter(block => block.kind === 'more').length, role).toBeLessThanOrEqual(1)
  })

  it('puts the calendar after the daily work of every role', () => {
    for (const role of Object.values(ROLES)) {
      const keys = navigationFor({ role }).filter(item => !item.group && item.key !== 'management').map(item => item.key)
      if (!keys.includes('calendar')) continue
      expect(keys.at(-1), role).toBe('calendar')
    }
  })

  it('leads each specialised role with its own module', () => {
    expect(order(ROLES.LABORATORY).slice(0, 2)).toEqual(['dashboard', 'laboratory'])
    expect(order(ROLES.OCCUPATIONAL_PHYSICIAN).slice(0, 2)).toEqual(['dashboard', 'occupationalHealth'])
    expect(order(ROLES.LINK_NURSE)[0]).toBe('myDepartment')
  })

  it('merges patients and surveillance, documents and regulations, committees and meetings for every role', () => {
    for (const role of Object.values(ROLES)) {
      const keys = navigationFor({ role }).map(item => item.key)
      for (const gone of ['patients', 'regulations', 'committees', 'reportIncident']) expect(keys, role).not.toContain(gone)
    }
  })
})

describe('«Βιβλιοθήκη» (Library) in the menu', () => {
  it('is open to every role, staff users included, next to the documents', () => {
    for (const role of Object.values(ROLES)) expect(navigationFor({ role }).map(item => item.key), role).toContain('library')
    for (const role of Object.values(ROLES)) {
      const keys = navigationFor({ role }).map(item => item.key)
      if (keys.includes('documents')) expect(keys.indexOf('library'), role).toBe(keys.indexOf('documents') + 1)
    }
  })
})

describe('shift roster in the menu (owner, 8/11/2026)', () => {
  it('is its own entry for the department manager, inside «Staff» for the administrator, hidden for the others', async () => {
    const { navigationFor } = await import('../src/app/navigation')
    const keyOf = role => navigationFor({ role }).find(item => item.key === 'rosters')
    expect(keyOf(ROLES.DEPARTMENT_MANAGER)).toMatchObject({ group: undefined })
    expect(keyOf(ROLES.HOSPITAL_ADMIN)).toMatchObject({ group: 'staff' })
    // The department's people see the published roster and send requests (owner, 8/11/2026).
    expect(keyOf(ROLES.DEPARTMENT_USER)).toMatchObject({ group: undefined })
    // Not the Link Nurse (owner, 17/12/2026).
    for (const role of [ROLES.HR_OFFICE, ROLES.QUALITY_MANAGER, ROLES.LINK_NURSE]) expect(keyOf(role)).toBeUndefined()
  })
})

describe('shift roster closed to the HR office (owner, 8/11/2026)', () => {
  it('keeps the HR office out of the route and the editors', async () => {
    expect(readSource('src/app/App.jsx')).toContain('excludeRoles={[ROLES.HR_OFFICE,ROLES.LINK_NURSE]} enabled={rostersForMember(tenant,membership)}><RostersPage/>')
    expect(readSource('src/features/rosters/RostersPage.jsx')).not.toMatch(/WRITERS(?::[^=]*)? = new Set\(\[[^\]]*HR_OFFICE/)
    const sql = readSource('supabase/manual/20261108_department_rosters_without_hr.sql')
    expect(sql.split('commit;')[0]).not.toContain('hr_office')
  })
})
