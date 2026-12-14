import { describe, expect, it } from 'vitest'
import { capabilityCatalogue } from '../src/core/permissions/capabilityCatalogue'
import { readSource } from './helpers/readSource'

describe('capability areas', () => {
  it('puts pharmacy and indicator permissions in their own areas, so the role list names them', () => {
    for (const id of ['view_pharmacy', 'manage_pharmacy', 'record_pharmacy', 'manage_antimicrobial_therapy']) expect(capabilityCatalogue[id]?.domain).toBe('pharmacy')
    for (const id of ['view_indicators', 'manage_indicators']) expect(capabilityCatalogue[id]?.domain).toBe('indicators')
    const panel = readSource('src/features/management/ManagementRolesPanel.tsx')
    expect(panel).toContain("pharmacy:['Φαρμακείο','Pharmacy']")
    expect(panel).toContain("indicators:['Δείκτες','Indicators']")
  })
})

describe('surveillance totals and pending review', () => {
  it('writes the word after a total in lower case and keeps acronyms', async () => {
    const { totalWord } = await import('../src/design-system/RegistryTotals')
    expect(totalWord('Ενεργοί προληπτικοί έλεγχοι')).toBe('ενεργοί προληπτικοί έλεγχοι')
    expect(totalWord('Όλοι')).toBe('όλοι')
    expect(totalWord('MDR / XDR')).toBe('MDR / XDR')
    expect(totalWord('ΜΕΘ')).toBe('ΜΕΘ')
  })
  it('says why a patient has a tick box', () => {
    expect(readSource('src/features/patients/PatientsPage.tsx')).toContain('className="patient-pending-review"')
  })
})

describe('laboratory review fixes', () => {
  it('asks no antibiogram of an environmental sample', async () => {
    const { sampleProgress } = await import('../src/features/laboratory/laboratorySampleProgress')
    const result = { result: 'positive', resultStatus: 'validated', organism: 'Legionella pneumophila' }
    expect(sampleProgress({ subjectType: 'environment', microbiologyResults: [result] } as never).astComplete).toBe(true)
    expect(sampleProgress({ subjectType: 'patient', microbiologyResults: [result] } as never).astComplete).toBe(false)
  })
  it('does not repeat the department under an environmental origin', () => {
    expect(readSource('src/features/laboratory/LaboratoryWorkspace.tsx')).toContain('<small>{originDetail(sample, language)}</small>')
  })
  it('gives a clinical notification of a national-plan disease the national-plan deadline', () => {
    expect(readSource('src/features/laboratory/NotifiableReportsPanel.tsx')).toContain('nationalPlanDisease(row.report)')
  })
  it('writes every total in lower case in one place', () => {
    expect(readSource('src/design-system/RegistryTotals.tsx')).toContain("typeof item.label === 'string' ? totalWord(item.label) : item.label")
  })
})

describe('laboratory inner screens', () => {
  it('opens the linked episode from the sample record', () => {
    expect(readSource('src/features/laboratory/LaboratorySampleSummary.tsx')).toContain('<Link className="lab-episode-link" to={`/surveillance/${encodeURIComponent(String(sample.surveillanceCase))}`}>')
    expect(readSource('src/features/laboratory/LaboratorySampleRecordFunctionalView.tsx')).toContain('canOpenEpisode={can(role, CAPABILITIES.VIEW_SURVEILLANCE')
  })
  it('styles the blank-forms link with the notification menu, wherever the window opens', () => {
    expect(readSource('src/features/reporting/NotifiableDiseasesMenu.css')).toContain('.notifiable-forms-link a{')
  })
})

describe('surveillance inner screens', () => {
  it('lists a saved notification once, on the row of its sample', () => {
    const source = readSource('src/features/surveillance/forms/sections/notifiableSection.tsx')
    expect(source).toContain('report.diseaseCode === finding.rule.id')
    expect(source).toContain("matched.map(report => report?.findingKey)")
  })
  it('keeps the episode form links without underline until hover', () => {
    expect(readSource('src/features/surveillance/forms/episodeForms.css')).toContain('.episode-form-link:hover,.episode-form-link:focus-visible{color:var(--lo-link-hover,var(--text-brand-271));text-decoration:underline}')
  })
  it('shows no English word in the Greek demo attachment', () => {
    expect(readSource('src/features/surveillance/clinicalDemoData.ts')).not.toContain('επισύναψης demo')
  })
  it('lines up optional field captions with required ones in form grids', () => {
    expect(readSource('src/styles/design-system.css')).toContain('.field:has(>.lo-field-label){gap:0}')
    expect(readSource('src/styles/design-system.css')).toContain('.field:has(>.lo-field-label)>:not(.lo-field-label)+*{margin-top:6px}')
    expect(readSource('src/styles/features.css')).toContain('.field:not(:has(>.lo-field-label)){gap:5px!important}')
  })
})

describe('management inner screens', () => {
  it('names every laboratory action in the role table', () => {
    const panel = readSource('src/features/management/ManagementRolesPanel.tsx')
    expect(panel).toContain("propose:['Πρόταση','Propose'],resolve:['Απόφαση','Decide']")
  })
  it('opens a role record without the Management tabs, like a user record', () => {
    expect(readSource('src/features/management/ManagementPage.tsx')).toContain('<ManagementRolesPanel onRecordOpen={setUserOpen}/>')
    expect(readSource('src/features/management/ManagementRolesPanel.tsx')).toContain('onRecordOpen?.(Boolean(selectedRole))')
  })
  it('titles the list item dialog with its list and a department as a department', () => {
    const panel = readSource('src/features/management/LibrariesPanel.tsx')
    expect(panel).toContain("eyebrow={activeCategory?t(activeCategory[1]):t('libraries')}")
    expect(panel).toContain("'librariesPanel.editDepartmentTitle'")
    expect(panel).not.toContain("t('librariesPanel.localLibraryEntryNote')")
  })
})

describe('dialysis inner screens', () => {
  it('shows a code-only patient once, opens today rows and keeps the two marks alike', async () => {
    const { patientName, patientTitle } = await import('../src/features/dialysis/dialysisModel')
    expect(patientTitle({ firstName: 'AIM-0001', lastName: 'Ασθενής', code: 'AIM-0001' })).toBe('AIM-0001')
    expect(patientName({ firstName: 'Maria', lastName: 'Papa', code: 'AIM-0002' })).toBe('Papa Maria')
    expect(patientTitle({ firstName: 'Maria', lastName: 'Papa', code: 'AIM-0002' })).toBe('Papa Maria · AIM-0002')
    const views = readSource('src/features/dialysis/DialysisViews.tsx')
    expect(views).not.toContain(`<Button variant="ghost" onClick={() => onMark(row.patient, date, 'missed')}>`)
    expect(views).toContain("{lastCensus && span === '1' ? <Pencil size={15} /> : <Plus size={15} />}")
    expect(views.match(/className: 'clickable-row'/g)?.length).toBe(2)
    expect(readSource('src/features/dialysis/dialysisModel.ts')).toContain("'Έναρξη ενδοφλέβιου αντιβιοτικού'")
  })
})

describe('prevention inner screens', () => {
  it('rounds the rates, keeps one subtitle, writes the bundle source in Greek and pads the waste period', () => {
    const tables = readSource('src/features/prevention/PreventionTables.tsx')
    expect(tables).not.toContain('Number(x.indicator).toLocaleString')
    expect(tables).toContain('fmtNumber(x.indicator, language)')
    const details = readSource('src/features/prevention/PreventionRecordDetails.tsx')
    expect(details).not.toContain("subtitle={en ? 'WHO 5 Moments' : '5 Στιγμές του ΠΟΥ'}")
    expect(details).toContain('className="who-record-table"\n          sortable={false}')
    expect(details).toContain("const SOURCE_EL: Record<string, string> = { WHO: 'ΠΟΥ' }")
    expect(details).not.toContain('· v${record.templateVersion')
    const waste = readSource('src/features/prevention/WasteEntryEditor.tsx')
    expect(waste).toContain('dayLabel(value, language)')
    expect(waste).toContain('`${fmtDate(start)} – ${fmtDate(end)}`')
  })
})

describe('pharmacy inner screens', () => {
  it('names the month of the figures, starts a new period empty, puts delete in the record menu and formats numbers', () => {
    const page = readSource('src/features/pharmacy/PharmacyPage.tsx')
    expect(page).toContain("kpis.month && { key: 'period', always: true, value: 0, display: `${formatPeriod(kpis.month, en)}:`, label: '' }")
    expect(page).not.toContain('<td>{row.quantityGrams} g</td>')
    const record = readSource('src/features/pharmacy/DispensingRecordPage.tsx')
    expect(record).toContain("antibioticItemId: '', product: '',")
    expect(record).toContain("{en ? 'Choose an antibiotic' : 'Επιλέξτε αντιβιοτικό'}")
    expect(record).toContain('<Button recordMenu variant="secondary" disabled={busy} onClick={remove.onClick}>')
    const indicators = readSource('src/features/pharmacy/PharmacyIndicators.tsx')
    expect(indicators).toContain('`${d}/${m}/${y}`')
    expect(indicators).not.toContain('maximumFractionDigits: 2')
  })
})

describe('indicator source in English', () => {
  it('translates the known words and keeps the decree number', async () => {
    const { indicatorSourceLabel } = await import('../src/features/indicators/indicatorSource')
    expect(indicatorSourceLabel('Φαρμακείο · ΕΟΔΥ / WHO ATC-DDD · ΥΑ Υ1.Γ.Π.114971/ΦΕΚ Β 388/2014', true)).toBe('Pharmacy · EODY / WHO ATC-DDD · Ministerial Decision Υ1.Γ.Π.114971/Gov. Gazette B 388/2014')
    expect(indicatorSourceLabel('Φαρμακείο · WHO AWaRe 2021', false)).toBe('Φαρμακείο · WHO AWaRe 2021')
    expect(indicatorSourceLabel('Επιτήρηση ΜΕΝΝ · CDC/NHSN (κατηγορία βάρους γέννησης)', true)).toBe('NICU surveillance · CDC/NHSN (birth-weight category)')
    expect(readSource('src/features/pharmacy/PharmacyIndicators.tsx')).toContain('indicatorSourceLabel(row.source, en)')
  })
})

describe('controls inner screens', () => {
  it('names later checks, translates the list, keeps one field height and one cancel word', () => {
    expect(readSource('src/features/controls/ControlDepartmentCards.tsx')).toContain("<b>{card.todayLater}</b> {en ? 'later' : 'αργότερα'}</span>")
    const page = readSource('src/features/controls/ControlsPage.tsx')
    expect(page).toContain('controlTypeLabel(item.category,language,lists.controlTypes)')
    expect(page).not.toContain("<small>{[item.category,item.equipment||item.location]")
    expect(readSource('src/features/controls/controlEditor.css')).toContain('.control-editor-grid .field-with-message-label > input {\n  height: 42px;')
    expect(readSource('src/features/controls/controlDemoData.ts')).toContain("descriptionEn:'Visual check of disinfection compliance on high-touch surfaces.'")
    expect(readSource('src/features/controls/ControlRecordPage.tsx')).toContain('(en&&record.descriptionEn)||record.description')
    for (const file of ['src/features/pharmacy/DispensingRecordPage.tsx', 'src/features/quality/resources/SupplierRecordPage.tsx', 'src/features/regulations/RichTextEditor.tsx', 'src/features/demo/DemoScenarioCards.tsx']) expect(readSource(file)).not.toContain("'Άκυρο'")
  })
})

describe('control deviation actions in English', () => {
  it('shows the English actions only while the Greek text is the base one', async () => {
    const { deviationActions } = await import('../src/features/controls/controlCriticality')
    const record = { responseConfig: { deviationActions: 'Ενημέρωση', deviationActionsEn: 'Inform' } }
    expect(deviationActions(record, 'ΜΕΘ', 'en')).toBe('Inform')
    expect(deviationActions(record, 'ΜΕΘ')).toBe('Ενημέρωση')
    expect(deviationActions({ ...record, assignments: { ΜΕΘ: { responseOverride: { deviationActions: 'Άλλο' } } } }, 'ΜΕΘ', 'en')).toBe('Άλλο')
  })
})

describe('culture programme', () => {
  it('judges nothing before the first sample, so an empty hospital has no missed culture', async () => {
    const { cultureYear } = await import('../src/features/surveillance/culturePlan')
    const item = { id: 'a', code: 'A', title: 'Αέρας', department: '', group: 'air', sampleTypes: ['air'], claimed: [], every: 6 }
    const months = cultureYear(item, [], 2026, new Date('2026-12-14T12:00:00'), '2026-12-14')
    expect(months.filter(cell => cell.state === 'missed')).toHaveLength(0)
    expect(months[11].state).toBe('due')
    expect(readSource('src/features/surveillance/CultureProgrammePage.tsx')).toContain('data.rounds[0]?.day || hospitalDate(today)')
  })
  it('names departments and titles in the screen language, one date form, singular counts and the group on the calendar', () => {
    const page = readSource('src/features/surveillance/CultureProgrammePage.tsx')
    expect(page).toContain('departmentNameLabel(departments, name, language)')
    expect(page).toContain('(en && item.titleEn) || item.title')
    expect(page).toContain("`${day.slice(8, 10)}/${day.slice(5, 7)}`")
    expect(page).toContain("plural(rows.length, en ? 'point' : 'σημείο', en ? 'points' : 'σημεία')")
    expect(page).toContain('{roundName(round, item, en, dep)} · {round.samples.length}')
    expect(readSource('src/features/surveillance/cultureProgrammeService.ts')).toContain("titleEn: 'Air cultures'")
    expect(readSource('src/features/controls/controlDemoData.ts')).toContain("titleEn:'Surface cultures'")
    expect(readSource('src/features/surveillance/cultureProgramme.css')).toContain('.culture-year td .culture-round small{font-size:10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}')
  })
})
