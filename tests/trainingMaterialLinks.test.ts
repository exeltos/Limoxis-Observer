// «Προσθήκη συνδέσμου» στο εκπαιδευτικό υλικό (ιδιοκτήτης 11/12/2026): ποιος βλέπει το κουμπί, ο έλεγχος του
// συνδέσμου, το Demo (προσθήκη, σύνδεσμος σε υλικό του FileMaker, αφαίρεση) και η σύνδεση με τις οθόνες.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'
import { configureDataEnvironment } from '../src/core/data/dataEnvironment'
import { canAddMaterialLinks, isImportedMaterial, isMaterialLink, materialLinkValid, normalizeMaterialLink, removeMaterialLinkAsync, saveMaterialLinkAsync, MATERIAL_LINK_MAX_LENGTH } from '../src/features/training/trainingMaterialLinks'
import { loadTrainingState } from '../src/features/training/trainingData'
import { amendmentSummary } from '../src/features/training/trainingAmendments'
import { fileTooLargeMessage } from '../src/core/attachments/uploadLimits'

describe('the link of a training material', () => {
  it('accepts only http:// or https:// with a host, trimmed, without spaces, up to 1000 characters', () => {
    expect(materialLinkValid('https://youtu.be/abc')).toBe(true)
    expect(materialLinkValid('  https://onedrive.live.com/?id=1&x=2  ')).toBe(true)
    expect(normalizeMaterialLink('  https://youtu.be/abc  ')).toBe('https://youtu.be/abc')
    expect(materialLinkValid('http://intranet.local/video')).toBe(true)
    for (const bad of ['', '   ', 'youtu.be/abc', 'javascript:alert(1)', 'ftp://a.b/c', 'https://', 'https:// a.b', 'https://a b.c', 'data:text/html,x', 'https://a.b/"x"'])
      expect(materialLinkValid(bad), bad).toBe(false)
    expect(materialLinkValid(`https://a.b/${'x'.repeat(MATERIAL_LINK_MAX_LENGTH)}`)).toBe(false)
    expect(materialLinkValid(`https://a.b/${'x'.repeat(MATERIAL_LINK_MAX_LENGTH - 12)}`)).toBe(true)
  })

  it('tells a link from a Demo file and a FileMaker material', () => {
    expect(isMaterialLink({ url: 'https://a.b' })).toBe(true)
    expect(isMaterialLink({ url: 'data:text/plain;base64,eA==' })).toBe(false)
    expect(isMaterialLink({ url: '' })).toBe(false)
    expect(isImportedMaterial({ id: 'MAT-FM-900101-2' })).toBe(true)
    expect(isImportedMaterial({ id: 'MAT-LINK-1' })).toBe(false)
  })

  it('is offered to whoever adds material: the training office and the head of the programme’s department', () => {
    expect(canAddMaterialLinks({ managesTraining: true })).toBe(true)
    expect(canAddMaterialLinks({ managesDepartmentProgram: true })).toBe(true)
    expect(canAddMaterialLinks({})).toBe(false)
  })

  it('a video over the limit of the training material points to «Προσθήκη συνδέσμου» (EL/EN)', () => {
    const video = { name: 'lecture.mp4', type: 'video/mp4', size: 300 * 1024 * 1024 }
    expect(fileTooLargeMessage(video, undefined, 'el', 'training_material')).toContain('προσθέστε τον σύνδεσμο με «Προσθήκη συνδέσμου»')
    expect(fileTooLargeMessage(video, undefined, 'en', 'training_material')).toContain('add it with “Add link”')
    // Elsewhere the advice stays as it was.
    expect(fileTooLargeMessage(video)).toContain('αντί για το αρχείο')
  })
})

describe('the Demo: add, fill a FileMaker material, remove', () => {
  beforeAll(() => configureDataEnvironment({ mode: 'demo', demoAccountId: 'training-material-links-test' }))
  afterAll(() => configureDataEnvironment({ mode: 'production' }))

  it('adds a link at the end, fills the FileMaker material without its file and removes both the right way', async () => {
    const program = loadTrainingState().programs.find(item => item.id === 'TRN-FM-900101')!
    expect(program.status).toBe('completed')
    await expect(saveMaterialLinkAsync(null, program, { title: 'x', url: 'youtube.com' })).rejects.toThrow('TRAINING_MATERIAL_LINK_INVALID')
    await expect(saveMaterialLinkAsync(null, program, { title: ' ', url: 'https://youtu.be/a' })).rejects.toThrow('TRAINING_MATERIAL_TITLE_REQUIRED')
    let state = await saveMaterialLinkAsync(null, program, { title: 'Βίντεο', url: ' https://youtu.be/a ', reason: 'Προστέθηκε το βίντεο' })
    let materials = state.programs.find(item => item.id === program.id)!.materials
    const added = materials[materials.length - 1]
    expect(added).toMatchObject({ title: 'Βίντεο', type: 'link', url: 'https://youtu.be/a' })
    expect(added.id).toMatch(/^MAT-LINK-/)
    const amendment = (state.departmentAmendments as { kind: string, reason: string, changes: Record<string, unknown> }[])[0]
    expect(amendment).toMatchObject({ kind: 'files', reason: 'Προστέθηκε το βίντεο' })
    expect(amendmentSummary(amendment as never, false)).toBe('Σύνδεσμος: Βίντεο')
    // The FileMaker material keeps its title; only its link is filled.
    state = await saveMaterialLinkAsync(null, program, { materialKey: 'MAT-FM-900101-2', title: 'Άλλος τίτλος', url: 'https://onedrive.live.com/x' })
    expect(state.programs.find(item => item.id === program.id)!.materials.find(item => item.id === 'MAT-FM-900101-2')).toMatchObject({ title: 'ΠΑΡΟΥΣΙΑΣΗ', url: 'https://onedrive.live.com/x' })
    await expect(saveMaterialLinkAsync(null, program, { materialKey: 'MAT-NONE', url: 'https://a.b' })).rejects.toThrow('TRAINING_MATERIAL_NOT_FOUND')
    // Removing: the FileMaker material stays without a link; the added link leaves the list.
    const current = state.programs.find(item => item.id === program.id)!
    state = await removeMaterialLinkAsync(null, current, current.materials.find(item => item.id === 'MAT-FM-900101-2')!)
    materials = state.programs.find(item => item.id === program.id)!.materials
    expect(materials.find(item => item.id === 'MAT-FM-900101-2')).toMatchObject({ title: 'ΠΑΡΟΥΣΙΑΣΗ', url: '' })
    state = await removeMaterialLinkAsync(null, current, added)
    expect(state.programs.find(item => item.id === program.id)!.materials.some(item => item.id === added.id)).toBe(false)
    // A material without a link is never removed this way.
    await expect(removeMaterialLinkAsync(null, current, { id: 'MAT-FM-900101-2', title: 'ΠΑΡΟΥΣΙΑΣΗ', type: '', url: '' })).rejects.toThrow('TRAINING_MATERIAL_NOT_FOUND')
  })
})

describe('the screens', () => {
  const view = readSource('src/features/training/TrainingProgramView.tsx')
  const page = readSource('src/features/training/TrainingProductionPage.tsx')
  const links = readSource('src/features/training/TrainingMaterialLinks.tsx')

  it('the head who manages the programme gets «Προσθήκη συνδέσμου» beside the upload and «Σύνδεσμος» beside a missing file', () => {
    expect(view).toContain('const editableFiles=manages&&(!locked||filesUnlocked)')
    expect(view).toContain('extraActions={addLink}')
    expect(view).toContain('{manages&&<button type="button" className="training-material-open" disabled={busy} onClick={()=>openLinkDialog(item)}>')
    // A completed or cancelled training: the reason first, as for the upload.
    expect(view).toContain("function openLinkDialog(material: TrainingMaterial|null){\n  if(locked&&!filesUnlocked){void startAmend('files');return}")
    // Remove only while the material is editable; everyone else only opens the link.
    expect(view).toContain('onRemove={removeLink}')
    expect(view).toContain('isMaterialLink(item)?<MaterialLinkItem key={item.id} en={en} item={item}/>')
  })

  it('the training office gets the same on every programme (ProgramRecord)', () => {
    expect(page).toContain('extraActions={<AddMaterialLinkButton en={en} disabled={linkBusy} onClick={()=>setLinkOpen(true)}/>}')
    expect(page).toContain('<MaterialLinkItem key={m.id} en={en} item={m} busy={linkBusy} onRemove={removeLink}/>')
  })

  it('opens links in a new tab without the opener, asks a title and a valid link, confirms a removal', () => {
    expect(links).toContain('<a href={url} target="_blank" rel="noopener noreferrer">')
    expect(page).not.toContain('rel="noreferrer"')
    expect(view).not.toContain('rel="noreferrer"')
    expect(links).toContain("valid:materialLinkValid(url)")
    expect(links).toContain("!material&&{key:'title'")
    expect(view).toContain("confirm({title:tr('Αφαίρεση συνδέσμου','Remove link')")
    expect(page).toContain("confirm({title:en?'Remove link':'Αφαίρεση συνδέσμου'")
  })
})
