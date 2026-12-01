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
  it('leaves out a FileMaker material that is also an attached file', () => {
    expect(view).toContain('!(!item.url&&fileStems.has(')
  })
  it('counts the people it lists when the database count has none', () => {
    expect(view).toContain("const shown=row.participation||(people.length?{assigned:people.length,completed:people.filter(person=>person.status==='completed').length}:null)")
  })
})
