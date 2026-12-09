// @vitest-environment jsdom
// Behavior of the patient clinical record (patient → admission → surveillance
// episode), exercised through the rendered UI on the sample demo hospital.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act } from 'react'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

vi.mock('../src/core/auth/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'owner-1' }, profile: { id: 'owner-1', isPlatformOwner: true, fullName: 'Platform Owner', isDemo: false }, isAuthenticated: true, isDemoSession: false, loading: false }),
}))
let criteriaSets = null
const loadHaiCriteriaSets = vi.fn(async () => criteriaSets)
vi.mock('../src/features/surveillance/haiCriteriaLibraryService', () => ({ loadHaiCriteriaSets: (...args: Parameters<typeof loadHaiCriteriaSets>) => loadHaiCriteriaSets(...args) }))

const { LanguageProvider, loadLanguage } = await import('../src/core/i18n/LanguageContext')
const { FeedbackProvider } = await import('../src/core/feedback/FeedbackContext')
const { TenantProvider, useTenant } = await import('../src/core/tenant/TenantContext')
const { PatientClinicalRecordRoute } = await import('../src/features/surveillance/PatientClinicalRecordRoute')
const { clinicalCases } = await import('../src/features/surveillance/clinicalDemoData')
const { patientDemoData } = await import('../src/features/patients/patientDemoData')
const { laboratorySamples } = await import('../src/features/laboratory/laboratoryDemoData')
const { DEMO_STEP_EVENT } = await import('../src/features/demo/demoScenarioSignals')

const pristineCases = structuredClone(clinicalCases)
const pristinePatients = structuredClone(patientDemoData)
const pristineSamples = structuredClone(laboratorySamples)
const body = () => document.querySelector<HTMLElement>('.entity-record-body')

async function openRecord(path) {
  let api
  function Capture() { api = useTenant(); return null }
  render(<MemoryRouter initialEntries={[path]}><LanguageProvider><FeedbackProvider><TenantProvider><Capture/>
    <Routes>
      <Route path="/patients/:patientId" element={<PatientClinicalRecordRoute patientMode/>}/>
      <Route path="/surveillance/:caseId" element={<PatientClinicalRecordRoute/>}/>
    </Routes>
  </TenantProvider></FeedbackProvider></LanguageProvider></MemoryRouter>)
  await waitFor(() => expect(api?.enterSampleDemo).toBeTypeOf('function'))
  act(() => { api.enterSampleDemo() })
  await waitFor(() => expect(document.querySelector('.entity-record-shell, .record-shell, main, section')).not.toBeNull())
  return api
}
const openSurveillance = async () => {
  await openRecord('/surveillance/SUR-260041')
  await screen.findByRole('tab', { name: /Επιτήρηση & δείγματα/ })
}
const openPatient = async (id = 'PT-260190') => {
  await openRecord(`/patients/${id}`)
  await screen.findByText('Ασθενής & νοσηλεία')
}
// The patient record opens straight on the active (else the latest) admission.
const openAdmission = openPatient
const patientMenu = () => {
  fireEvent.click(screen.getByRole('button', { name: /Ενέργειες ασθενούς/ }))
  return screen.getAllByRole('menuitem').map(item => item.textContent.trim())
}
const openTab = async name => fireEvent.click(await screen.findByRole('tab', { name: new RegExp(name) }))
const openEpisode = async (title = 'Λοίμωξη αιματικής ροής') => {
  await openTab('Επιτήρηση & δείγματα')
  fireEvent.click((await screen.findAllByText(title))[0])
  await screen.findByRole('button', { name: /Ενέργειες επιτήρησης/ })
}
// The sheet reads until «Επεξεργασία φύλλου» of its «⋯»; every action of it is in that menu (owner, 8/11/2026).
// The windows of the surveillance sheet open in it, under their step (owner, 8/11/2026).
const sheetWindow = () => document.querySelector<HTMLElement>('.sheet-inline-forms .observer-dialog-inline')
const sheetMenu = async item => {
  fireEvent.click(screen.getByRole('button', { name: /Ενέργειες επιτήρησης/ }))
  fireEvent.click(await screen.findByRole('menuitem', { name: item }))
}
const STAGE_IDS = { 'Δείγματα': 'samples', 'Αξιολόγηση': 'assessment', 'ΛΣΦΥ / Αντοχή': 'hai', 'Αγωγή': 'therapy', 'Συσκευές': 'devices', 'Απομόνωση': 'isolation', 'Επανεκτίμηση': 'reassessment', 'Έκβαση': 'outcome' }
// The surveillance sheet shows every section on one page (owner, 8/11/2026); the index step scrolls to it.
const openStage = async name => {
  // The index steps are numbered (✓ once done): the label is the step's text after its number.
  const step = screen.getAllByRole('button').find(button => button.textContent.replace(/^\d+/, '').startsWith(name))
  fireEvent.click(step)
  return document.querySelector<HTMLElement>(`[id^="sheet-${STAGE_IDS[name]}-"] .clinical-panel.full-panel`)
}
// Lists are SearchableSelect comboboxes: the options live in the listbox the
// combobox controls (hidden until it opens), each with its label first.
const listboxOf = combobox => document.getElementById(combobox.getAttribute('aria-controls'))
const optionsOf = combobox =>
  [...(listboxOf(combobox)?.querySelectorAll('[role="option"]') || [])].map(
    option => option.querySelector('.searchable-select-option-label')?.textContent ?? option.textContent,
  )
const chooseOption = (combobox, label) => {
  fireEvent.focus(combobox)
  const option = [...listboxOf(combobox).querySelectorAll('[role="option"]')].find(
    item => item.querySelector('.searchable-select-option-label')?.textContent === label,
  )
  fireEvent.click(option)
}

beforeEach(() => { localStorage.clear(); criteriaSets = null })
afterEach(async () => {
  cleanup()
  vi.clearAllMocks()
  for (const key of Object.keys(clinicalCases)) delete clinicalCases[key]
  Object.assign(clinicalCases, structuredClone(pristineCases))
  patientDemoData.splice(0, patientDemoData.length, ...structuredClone(pristinePatients))
  laboratorySamples.splice(0, laboratorySamples.length, ...structuredClone(pristineSamples))
  localStorage.clear()
})

describe('patient profile', () => {
  it('names the patient once, in the header, with a neonate age in days and birth data in the summary', async () => {
    await openPatient()
    const sheet = screen.getByText('Ασθενής & νοσηλεία').closest<HTMLElement>('section, article, div.record-section') || document.body
    // The summary does not repeat the name the header already shows.
    expect(within(sheet).queryByText('Ιωαννίδη')).not.toBeInTheDocument()
    expect(screen.getAllByText(/Νεογέννητο Ιωαννίδη/).length).toBeGreaterThan(0)
    expect(within(sheet).getByText('Φύλο · ηλικία')).toBeInTheDocument()
    expect(screen.queryByText('Ονοματεπώνυμο')).not.toBeInTheDocument()
    expect(within(sheet).getByText(/ · \d+ ημέρες/)).toBeInTheDocument()
    expect(within(sheet).getByText('980 g')).toBeInTheDocument()
    expect(within(sheet).getByText(/27 εβδ/)).toBeInTheDocument()
  })

  it('tells the user where to add a missing birth weight for an infant', async () => {
    delete patientDemoData.find(patient => patient.id === 'PT-260190').birthWeightGrams
    await openPatient()
    expect(screen.getByText(/Χωρίς βάρος γέννησης/)).toBeInTheDocument()
  })

  it('shows the clinical-scale risk flags in the record header', async () => {
    await openSurveillance()
    const flags = await screen.findByLabelText('Κλινικές επισημάνσεις')
    expect(within(flags).getByRole('button', { name: 'Κλινική επιδείνωση · NEWS2 8' })).toHaveClass('risk-tone-danger')
  })
})

describe('record arrows', () => {
  // A patient opened from the surveillance list arrives by its episode: the arrows keep walking that list.
  it('walks the list the patient was opened from, by episode, from a patient page reached through it', async () => {
    sessionStorage.setItem('limoxis.registry.surveillance-patients.sequence', JSON.stringify(['SUR-260041', 'SUR-260045', 'SUR-260050']))
    let api
    function Capture() { api = useTenant(); return null }
    function Where() { const { pathname } = useLocation(); return <output data-testid="where">{pathname}</output> }
    const entry = { pathname: '/patients/PT-260184', state: { limoxisFrom: { registry: 'surveillance-patients' }, fromCaseId: 'SUR-260041' } }
    render(<MemoryRouter initialEntries={[entry]}><LanguageProvider><FeedbackProvider><TenantProvider><Capture/><Where/>
      <Routes>
        <Route path="/patients/:patientId" element={<PatientClinicalRecordRoute patientMode/>}/>
        <Route path="/surveillance/:caseId" element={<PatientClinicalRecordRoute/>}/>
      </Routes>
    </TenantProvider></FeedbackProvider></LanguageProvider></MemoryRouter>)
    await waitFor(() => expect(api?.enterSampleDemo).toBeTypeOf('function'))
    act(() => { api.enterSampleDemo() })
    await screen.findByText('Ασθενής & νοσηλεία')
    const nav = document.querySelector<HTMLElement>('.entity-record-sequence')
    expect(nav).toHaveTextContent('1/3')
    expect(within(nav).getByRole('button', { name: 'Προηγούμενη εγγραφή' })).toBeDisabled()
    fireEvent.click(within(nav).getByRole('button', { name: 'Επόμενη εγγραφή' }))
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/surveillance/SUR-260045'))
  })
})

describe('admissions', () => {
  it('opens on the active admission, with transfer and discharge in the patient «…» menu', async () => {
    await openPatient()
    expect(screen.getByRole('tab', { name: /Σύνοψη/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Εξιτήριο/ })).not.toBeInTheDocument()
    const items = patientMenu()
    expect(items).toEqual(expect.arrayContaining(['Μεταφορά σε άλλο τμήμα', 'Εξιτήριο', 'Διαγραφή ασθενούς']))
    expect(items).not.toContain('Νέα νοσηλεία')
    // One «…» menu: «Edit patient» is its first item, with no separate button.
    expect(items[0]).toBe('Επεξεργασία ασθενούς')
    expect(screen.queryByRole('button', { name: 'Επεξεργασία' })).not.toBeInTheDocument()
  })

  it('shows the admissions under the patient name and readmits a discharged patient', async () => {
    await openPatient('PT-260082')
    expect(patientMenu()).not.toContain('Νέα νοσηλεία')
    fireEvent.keyDown(document, { key: 'Escape' })
    fireEvent.click(screen.getByRole('button', { name: /Νοσηλείες ασθενούς/ }))
    expect(screen.getAllByRole('menuitem')[0]).toHaveAttribute('aria-current', 'true')
    fireEvent.click(screen.getByRole('menuitem', { name: /Νέα νοσηλεία/ }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).queryByText('Εξιτήριο τρέχουσας νοσηλείας')).not.toBeInTheDocument()
    expect(within(dialog).getAllByRole('combobox').some(select => optionsOf(select).includes('ΜΕΘ'))).toBe(true)
    cleanup()
    await loadLanguage('en')
    localStorage.setItem('limoxis.language', 'en')
    await openRecord('/patients/PT-260082')
    fireEvent.click(await screen.findByRole('button', { name: /Patient admissions/ }))
    fireEvent.click(screen.getByRole('menuitem', { name: /New admission/ }))
    expect(within(screen.getByRole('dialog')).getAllByRole('combobox').some(select => optionsOf(select).includes('ICU'))).toBe(true)
  })

  it('discharges the active admission first when a new one is added', async () => {
    await openPatient('PT-260184')
    fireEvent.click(screen.getByRole('button', { name: /Νοσηλείες ασθενούς/ }))
    fireEvent.click(screen.getByRole('menuitem', { name: /Νέα νοσηλεία/ }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText(/θα πάρει πρώτα εξιτήριο από την τρέχουσα νοσηλεία \(ΜΕΘ\)/)).toBeInTheDocument()
    const save = within(dialog).getByRole('button', { name: /Αποθήκευση/ })
    expect(save).toBeDisabled()
    const department = within(dialog).getAllByRole('combobox').find(select => optionsOf(select).includes('ΜΕΘ'))
    chooseOption(department, optionsOf(department)[1])
    expect(department).toHaveValue(optionsOf(department)[1])
    // Every admission has its own record number: the save waits for it.
    expect(save).toBeDisabled()
    fireEvent.change(within(dialog).getByLabelText(/Αριθμός φακέλου/), { target: { value: 'ΦΑΚ-2026-9001' } })
    await waitFor(() => expect(save).toBeEnabled())
    fireEvent.click(save)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: /Νοσηλείες ασθενούς/ }))
    const rows = screen.getAllByRole('menuitem').map(item => item.textContent)
    expect(rows.filter(text => /Ενεργός|Ενεργή/.test(text))).toHaveLength(1)
    expect(rows.some(text => /Εξιτήριο/.test(text))).toBe(true)
  })

  it('opens one canonical tab structure for an admission, with the forms tab holding the clinical scales', async () => {
    await openAdmission()
    expect(screen.getAllByRole('tab').map(tab => tab.textContent.trim())).toEqual(['Σύνοψη', 'Επιτήρηση & δείγματα', 'Φόρμες & ερωτηματολόγια', 'Έγγραφα', 'Ιστορικό'])
    await openTab('Φόρμες & ερωτηματολόγια')
    expect(within(body()).getByRole('heading', { name: 'Κλίμακες' })).toBeInTheDocument()
    // The full history table opens from «Όλες οι αξιολογήσεις» (the panel keeps its table, dialogs and sepsis prompt).
    fireEvent.click(await within(body()).findByRole('button', { name: /Όλες οι αξιολογήσεις/ }))
    expect(within(body()).getByRole('heading', { name: 'Κλινικές αξιολογήσεις' })).toBeInTheDocument()
  })

  it('summarises the stay and the current surveillance as info sheets', async () => {
    await openAdmission()
    expect(screen.getByText('Διάρκεια νοσηλείας')).toBeInTheDocument()
    expect(screen.getByText('Τρέχουσα επιτήρηση')).toBeInTheDocument()
  })

  it('shows each patient only their own surveillance episodes', async () => {
    await openAdmission()
    await openTab('Επιτήρηση & δείγματα')
    expect(within(body()).getByText(/LAB-260829-013/)).toBeInTheDocument()
    expect(within(body()).queryByText(/LAB-260771|LAB-260827-001/)).not.toBeInTheDocument()
  })

  it('starts a new surveillance with the progressive flow, tied to the admission', async () => {
    await openAdmission()
    await openTab('Επιτήρηση & δείγματα')
    fireEvent.click(screen.getByRole('button', { name: /Έναρξη νέας επιτήρησης/ }))
    const flow = await screen.findByRole('dialog', { name: 'Επιτήρηση ασθενούς' })
    expect(flow).toHaveClass('observer-dialog')
    expect(within(flow).getByText('Νεογέννητο Ιωαννίδη · PT-260190')).toBeInTheDocument()
    expect(within(flow).getByText('Από την ενεργή νοσηλεία')).toBeInTheDocument()
  })
})

describe('surveillance tree and samples', () => {
  it('labels each episode with its HAI type and nests a new follow-up sample under its parent', async () => {
    await openSurveillance()
    await openTab('Επιτήρηση & δείγματα')
    expect(within(body()).getByText('Λοίμωξη αιματικής ροής')).toBeInTheDocument()
    const parent = within(body()).getByText(/LAB-260771/).closest<HTMLElement>('.sv-sample-node')
    fireEvent.click(within(parent).getByRole('button', { name: /Επανέλεγχος/ }))
    const followUp = screen.getByRole('dialog', { name: 'Αίτημα επανελέγχου δείγματος' })
    // A follow-up is a request to the laboratory, never sent empty: the site comes first.
    fireEvent.click(within(followUp).getByRole('button', { name: /Αποστολή αιτήματος/ }))
    expect(within(followUp).getByText(/Συμπληρώστε:/).closest('.form-missing-summary')).toHaveTextContent('Ανατομική θέση / προέλευση')
    expect(within(body()).queryByText(/LAB-260771-R1/)).toBeNull()
    fireEvent.change(within(followUp).getByLabelText('Ανατομική θέση / προέλευση'), { target: { value: 'Περιφερική φλέβα' } })
    // The three core questions of the epidemiological history come with a culture; «Άγνωστο» is a valid answer.
    await waitFor(() => expect(within(followUp).getAllByRole('radio', { name: 'Άγνωστο' })).toHaveLength(3))
    for (const unknown of within(followUp).getAllByRole('radio', { name: 'Άγνωστο' })) fireEvent.click(unknown)
    fireEvent.click(within(followUp).getByRole('button', { name: /Αποστολή αιτήματος/ }))
    const child = await waitFor(() => {
      const node = within(body()).getByText(/LAB-260771-R1/).closest<HTMLElement>('.sv-sample-node')
      expect(node).toHaveClass('is-followup')
      return node
    })
    expect(child).toHaveTextContent('Επανέλεγχος 1')
    expect(parent.contains(child)).toBe(true)
  })

  it('does not offer to start a surveillance from a negative sample', async () => {
    // A stay without a surveillance episode: an episode of the same stay would adopt its samples.
    const unlinked = { ...structuredClone(laboratorySamples.find(sample => sample.id === 'LAB-260124-002')), surveillanceCase: null, ast: [], critical: false, resistance: null, organism: null }
    laboratorySamples.unshift({ ...unlinked, id: 'LAB-NEG-1', result: 'negative' }, { ...unlinked, id: 'LAB-POS-1', result: 'positive', organism: 'Escherichia coli' })
    await openPatient('PT-260082')
    await openTab('Επιτήρηση & δείγματα')
    const negative = within(body()).getByText(/LAB-NEG-1/).closest<HTMLElement>('.sv-sample')
    expect(negative.querySelector('.sample-negative-note')).toHaveAttribute('title', 'Ένα αρνητικό αποτέλεσμα δεν μπορεί να ξεκινήσει επιτήρηση.')
    expect(within(negative).queryByRole('button', { name: /Έναρξη επιτήρησης/ })).not.toBeInTheDocument()
    expect(within(within(body()).getByText(/LAB-POS-1/).closest<HTMLElement>('.sv-sample')).getByRole('button', { name: /Έναρξη επιτήρησης/ })).toBeInTheDocument()
  })

  it('requests a sample from the episode: the laboratory records the collection and the result', async () => {
    await openSurveillance()
    await openEpisode()
    await sheetMenu(/Νέο δείγμα/)
    const dialog = await screen.findByRole('region', { name: 'Αίτημα δείγματος' })
    expect(within(dialog).queryByPlaceholderText('ηη/μμ/εεεε')).toBeNull()
    expect(within(dialog).queryByText('Ώρα λήψης')).toBeNull()
    expect(within(dialog).getByText('Προτεραιότητα')).toBeInTheDocument()
  })
})

describe('surveillance episode journey', () => {
  it('reads without buttons until «Επεξεργασία φύλλου», which opens the step\'s form', async () => {
    await openSurveillance()
    await openEpisode()
    let panel = await openStage('ΛΣΦΥ / Αντοχή')
    expect(within(panel).queryAllByRole('button')).toHaveLength(0)
    await sheetMenu(/Επεξεργασία φύλλου/)
    panel = await openStage('ΛΣΦΥ / Αντοχή')
    // Every step opens with its form: no «New HAI assessment» to press first.
    expect(within(panel).queryAllByRole('button')).toHaveLength(0)
    expect(sheetWindow()).toHaveAccessibleName(/ΛΣΦΥ/)
    fireEvent.click(screen.getByRole('button', { name: /Τέλος επεξεργασίας/ }))
    expect(within(await openStage('ΛΣΦΥ / Αντοχή')).queryAllByRole('button')).toHaveLength(0)
  })
  it('shows assessment signs, risk factors and classification through the library labels', async () => {
    await openSurveillance()
    await openEpisode()
    await openStage('Αξιολόγηση')
    // The assessment is edited in place on the sheet: its form shows the stored values by their labels.
    const panel = document.querySelector(`[id^="sheet-${STAGE_IDS['Αξιολόγηση']}-"]`)
    for (const label of ['Λοίμωξη', 'Πυρετός >38°C', 'Υπόταση', 'Κεντρικός φλεβικός καθετήρας']) expect(panel).toHaveTextContent(label)
  })

  it('derives MDR from validated microbiology instead of offering manual classification, and tells the Demo guide', async () => {
    const steps = []
    const listener = event => steps.push(`${event.detail.key}/${event.detail.step}`)
    window.addEventListener(DEMO_STEP_EVENT, listener)
    await openSurveillance()
    await openEpisode()
    await sheetMenu(/Επεξεργασία φύλλου/)
    const panel = await openStage('ΛΣΦΥ / Αντοχή')
    window.removeEventListener(DEMO_STEP_EVENT, listener)
    expect(steps).toContain('clabsi_classification/hai')
    expect(document.querySelector('[data-demo-step="clabsi_classification:hai"]')).toHaveTextContent(/ΛΣΦΥ \/ Αντοχή/)
    expect(within(panel).getByText('Παράγεται από επικυρωμένα μικροβιολογικά δεδομένα και αντιβιογράμματα.')).toBeInTheDocument()
    expect(within(panel).queryAllByRole('button')).toHaveLength(0)
    expect(sheetWindow()).toBeTruthy()
  })

  it('builds the HAI options from the centrally governed criteria sets of the organization', async () => {
    criteriaSets = { custom_bsi: { labelEl: 'Τοπικός ορισμός BSI', labelEn: 'Local BSI definition', source: 'Local' } }
    await openSurveillance()
    await openEpisode()
    await sheetMenu(/Επεξεργασία φύλλου/)
    await openStage('ΛΣΦΥ / Αντοχή')
    await waitFor(() => expect(loadHaiCriteriaSets).toHaveBeenCalledWith('demo-hospital'))
    await waitFor(() => expect(within(sheetWindow()).getAllByRole('combobox').some(select => optionsOf(select).some(text => /Τοπικός ορισμός BSI/.test(text)))).toBe(true))
  })

  it('offers the neonatal/infant CLABSI definition for an infant', async () => {
    await openRecord('/surveillance/SUR-260045')
    await screen.findByRole('tab', { name: /Επιτήρηση & δείγματα/ })
    await openTab('Επιτήρηση & δείγματα')
    fireEvent.click(document.querySelector('.sv-episode-head'))
    await screen.findByRole('button', { name: /Ενέργειες επιτήρησης/ })
    await sheetMenu(/Επεξεργασία φύλλου/)
    await openStage('ΛΣΦΥ / Αντοχή')
    const definitions = await waitFor(() => {
      const select = within(sheetWindow()).getAllByRole('combobox').find(item => optionsOf(item).some(text => text.startsWith('CLABSI')))
      expect(select).toBeDefined()
      return optionsOf(select)
    })
    const neonatal = definitions.findIndex(text => text.startsWith('CLABSI (νεογνική/βρεφική ≤1 έτους)'))
    const adult = definitions.findIndex((text, index) => index !== neonatal && text.startsWith('CLABSI'))
    expect(neonatal).toBeGreaterThanOrEqual(0)
    expect(neonatal).toBeLessThan(adult)
  })

  it('records administration only for an approved active therapy', async () => {
    clinicalCases['SUR-260041'].therapy[0].status = 'active'
    clinicalCases['SUR-260041'].therapy.push({ id: 'TX-PENDING', antimicrobial: 'Colistin', dose: '9 MU', route: 'IV', startedAt: '2026-08-27', status: 'active', approvalStatus: 'pending' })
    await openSurveillance()
    await openEpisode()
    const panel = await openStage('Αγωγή')
    fireEvent.click(within(panel).getByText('Κεφταζιδίμη/Αβιμπακτάμη'))
    expect(within(sheetWindow()).getByRole('button', { name: 'Καταγραφή χορήγησης' })).toBeInTheDocument()
    fireEvent.click(within(sheetWindow()).getAllByRole('button', { name: /Κλείσιμο/ })[0])
    fireEvent.click(within(panel).getByText('Κολιστίνη'))
    const detail = sheetWindow()
    expect(within(detail).getByRole('button', { name: 'Έγκριση' })).toBeInTheDocument()
    expect(within(detail).getByRole('button', { name: 'Απόρριψη' })).toBeInTheDocument()
    expect(within(detail).queryByRole('button', { name: 'Καταγραφή χορήγησης' })).not.toBeInTheDocument()
  })

  it('requires a reason before deleting a surveillance', async () => {
    await openSurveillance()
    await openEpisode()
    fireEvent.click(screen.getByRole('button', { name: /Ενέργειες επιτήρησης/ }))
    fireEvent.click(screen.getByRole('menuitem', { name: /Διαγραφή επιτήρησης/ }))
    const dialog = screen.getByRole('dialog')
    const confirm = within(dialog).getAllByRole('button').at(-1)
    expect(confirm).toBeDisabled()
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'Λάθος καταχώριση' } })
    expect(confirm).toBeEnabled()
  })

  it('requires a reason before reopening a completed surveillance', async () => {
    Object.assign(clinicalCases['SUR-260041'], { status: 'completed', outcome: { status: 'resolved', date: '2026-08-30' } })
    await openSurveillance()
    await openEpisode()
    fireEvent.click(screen.getByRole('button', { name: /Επαναφορά σε ενεργή επιτήρηση/ }))
    const dialog = screen.getByRole('dialog')
    const confirm = within(dialog).getAllByRole('button').at(-1)
    expect(confirm).toBeDisabled()
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'Νέο θετικό δείγμα' } })
    expect(confirm).toBeEnabled()
  })
})

describe('clinical data and documents', () => {
  // The clinical picture is part of the Summary.
  it('translates clinical terms instead of showing raw keys', async () => {
    await openSurveillance()
    await openTab('Σύνοψη')
    expect(screen.getAllByText('Λοίμωξη').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Κλινική βελτίωση').length).toBeGreaterThan(0)
    expect(screen.queryByText('infection')).not.toBeInTheDocument()
    expect(screen.queryByText('clinicalImprovement')).not.toBeInTheDocument()
  })

  it('lets documents be added to an admission without a surveillance', async () => {
    await openPatient('PT-260082')
    await openTab('Έγγραφα')
    expect(within(body()).getByText('Επισυνάψεις')).toBeInTheDocument()
    expect(within(body()).getByRole('button', { name: /Προσθήκη επισύναψης/ })).toBeInTheDocument()
  })

  it('keeps documents added in demo with the surveillance', async () => {
    await openSurveillance()
    await openTab('Έγγραφα')
    fireEvent.click(screen.getByRole('button', { name: /Προσθήκη επισύναψης/ }))
    fireEvent.change(screen.getByRole('dialog').querySelector('input[type="file"]'), { target: { files: [new File(['%PDF'], 'culture.pdf', { type: 'application/pdf' })] } })
    const save = within(screen.getByRole('dialog')).getByRole('button', { name: 'Αποθήκευση' })
    await waitFor(() => expect(save).toBeEnabled())
    fireEvent.click(save)
    expect(await screen.findByText('culture.pdf')).toBeInTheDocument()
    await openTab('Ιστορικό')
    await openTab('Έγγραφα')
    expect(screen.getByText('culture.pdf')).toBeInTheDocument()
  })
})

describe('surveillance episode record: header scale chips and printing', () => {
  it('opens the «Κλίμακες» section of the forms tab from a header chip (NEWS2 / Braden / GCS)', async () => {
    await openSurveillance()
    const chip = await screen.findByRole('button', { name: /NEWS2/ })
    expect(chip).toHaveClass('clinical-risk-flag')
    fireEvent.click(chip)
    expect(await screen.findByRole('tab', { name: /Φόρμες & ερωτηματολόγια/, selected: true })).toBeInTheDocument()
    const scales = document.querySelector<HTMLElement>('[data-section="scales"]')
    expect(within(scales).getByRole('heading', { name: 'Κλίμακες' })).toBeInTheDocument()
    expect(await within(scales).findAllByText(/NEWS2/)).not.toHaveLength(0)
  })

  it('prints the episode as a report: numbered sections, plain words, the «printed by» line, no tabs', async () => {
    await openSurveillance()
    await act(async () => { window.dispatchEvent(new Event('beforeprint')) })
    const report = document.querySelector('[data-record-report]')
    expect(report).not.toBeNull()
    expect([...report.querySelectorAll('h2')].map(heading => heading.textContent)).toEqual(['Περίληψη', '1. Στοιχεία ασθενούς', '2. Επιτήρηση', '3. Δείγματα και αποτελέσματα', '4. Δέσμες πρόληψης συσκευών', '5. Κλίμακες', '6. Δηλωτέα νοσήματα', '7. Συμβάντα', '8. Επιδημιολογικό ιστορικό', '9. Συνδέεται με έξαρση', '10. Πηγή έκθεσης προσωπικού', '11. Έγγραφα', '12. Ιστορικό'])
    expect(report.querySelector('[data-report-section="samples"]')).toHaveTextContent('LAB-260771')
    expect(report.querySelector('[data-report-section="samples"]')).toHaveTextContent('Ανθεκτικό')
    expect(report.querySelector('.record-report-meta')).toHaveTextContent('Ημερομηνία εκτύπωσης')
    expect(report.querySelector('.record-report-meta')).toHaveTextContent('Εκτυπώθηκε από')
    expect(report.querySelector('.record-report-end')).toHaveTextContent('Εμπιστευτικό — περιέχει δεδομένα υγείας')
    expect(report.querySelector('table,button,[class*="badge"]')).toBeNull()
    expect(screen.queryByRole('tab')).toBeNull()
    await act(async () => { window.dispatchEvent(new Event('afterprint')) })
    expect(document.querySelector('[data-record-report]')).toBeNull()
    expect(screen.getByRole('tab', { name: /Σύνοψη/ })).toHaveAttribute('aria-selected', 'true')
  })
})
