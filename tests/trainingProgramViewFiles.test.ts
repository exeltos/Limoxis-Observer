// Η σελίδα ενός προγράμματος (ιδιοκτήτης 01/12/2026, 11/12/2026): όλοι ανοίγουν τα αρχεία κάθε προγράμματος (και του
// γραφείου εκπαίδευσης / του FileMaker), το υλικό του FileMaker δεν εμφανίζεται δύο φορές, όσο δεν ήρθε το αρχείο του
// λέει «Το αρχείο δεν μεταφέρθηκε», και η «Συμμετοχή τμήματος» μετρά τα άτομα που φαίνονται.
import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'

describe('training programme page', () => {
  const view = readSource('src/features/training/TrainingProgramView.tsx')
  it('loads the files of every programme for everyone and gives each one «Άνοιγμα»', () => {
    expect(view).not.toContain('canOpenFiles')
    // No role, department or «manages» condition before the load: only the Demo and a programme without a database id.
    expect(view).toContain("useEffect(()=>{let active=true;if(isDemo||!organizationId||!program.dbId){setFilesLoaded(true);return()=>{active=false}};loadAttachments(organizationId,'training_program',program.dbId)")
    expect(view).toContain('{file.path&&<button type="button" className="training-material-open" onClick={()=>openFile(file.path,file.name)}>')
    expect(view).toContain('getAttachmentUrl(path)')
    expect(view).not.toContain('Τα αρχεία ανοίγουν στους συμμετέχοντες')
  })
  it('lists with «Άνοιγμα» only the material that has something to open; a FileMaker material without its file says so', () => {
    expect(view).toContain('filter((item: TrainingMaterial)=>materialHasOwnFile(item))')
    expect(view).toContain('missingMaterials(program.materials,[...files.map(file=>file.name),...listed.map(item=>item.title)])')
    expect(view).toContain("tr('Το αρχείο δεν μεταφέρθηκε','File not transferred')")
    // Upload next to it only for the head who manages the programme; a completed one asks the reason first.
    expect(view).toContain("{manages&&<button type=\"button\" className=\"training-material-open\" disabled={busy} onClick={()=>chooseMissingFile(item)}>")
    expect(view).toContain("if(locked&&!filesUnlocked){void startAmend('files');return}")
    expect(readSource('src/features/training/TrainingMaterialReader.tsx')).toContain('materials.filter(item => linkOf(item?.url))')
  })
  it('counts the people it lists when the database count has none', () => {
    expect(view).toContain("const shown=row.participation||(people.length?{assigned:people.length,completed:people.filter(person=>person.status==='completed').length}:null)")
  })
})
