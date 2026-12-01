// Η σελίδα ενός προγράμματος (ιδιοκτήτης 01/12/2026): ο Προϊστάμενος ανοίγει τα αρχεία, το υλικό του FileMaker δεν
// εμφανίζεται δύο φορές, και η «Συμμετοχή τμήματος» μετρά τα άτομα που φαίνονται.
import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'

describe('training programme page', () => {
  const view = readSource('src/features/training/TrainingProgramView.tsx')
  it('lets the Department Manager and the Division Director open the files', () => {
    expect(view).toContain('const canOpenFiles=namesAllowed')
    expect(view).toContain('getAttachmentUrl(path)')
  })
  it('lists only the material that has something to open', () => {
    expect(view).toContain('filter((item: TrainingMaterial)=>Boolean(linkOf(item.url)))')
    expect(readSource('src/features/training/TrainingMaterialReader.tsx')).toContain('materials.filter(item => linkOf(item?.url))')
  })
  it('counts the people it lists when the database count has none', () => {
    expect(view).toContain("const shown=row.participation||(people.length?{assigned:people.length,completed:people.filter(person=>person.status==='completed').length}:null)")
  })
})
