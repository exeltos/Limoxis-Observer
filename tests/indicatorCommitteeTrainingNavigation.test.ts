import {describe,expect,it} from 'vitest'
import { readSource } from './helpers/readSource'

const read=path=>readSource(new URL(`../${path}`,import.meta.url))

describe('indicator committee and training navigation refinements',()=>{
 const indicator=read('src/features/indicators/IndicatorRecordPage.jsx')
 const shell=read('src/design-system/EntityRecordShell.jsx')

 it('removes duplicate period result editing from indicator records',()=>{
  expect(indicator).not.toContain('indicator-period-result')
  expect(indicator).not.toContain('manualValue')
  expect(indicator).not.toContain('Save result')
 })

 it('record headers have no previous/next arrows (owner, 09/12/2026)',()=>{
  expect(shell).not.toContain('effectiveRecordNavigation')
  expect(shell).not.toContain('Προηγούμενη εγγραφή')
 })
})
