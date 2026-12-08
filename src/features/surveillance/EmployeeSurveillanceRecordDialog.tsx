import './surveillanceScreens.css'
import { useEffect, useRef, useState } from 'react'
import { Pencil, Trash2, XCircle } from 'lucide-react'
import { ChoiceChips } from '../../design-system/ChoiceChips'
import { StatusBadge } from '../../design-system/StatusBadge'
import { YesNoField } from '../../design-system/YesNoField'
import { ObserverDialog, DialogActions } from '../../design-system/ObserverDialog'
import { Button } from '../../design-system/Button'
import { OverflowMenu } from '../../design-system/OverflowMenu'
import { ManualDateField } from '../../design-system/ManualDateField'
import { useFeedback } from '../../core/feedback/FeedbackContext'
import { useTenant } from '../../core/tenant/TenantContext'
import { can, CAPABILITIES } from '../../core/permissions/roles'
import { loadEmployeeSurveillanceSamples, sampleTypeLabel } from '../laboratory/laboratoryCloudService'
import {
  cancelLaboratoryRequest,
  deleteLaboratoryRequest,
  laboratoryRequestEditable,
  updateLaboratoryRequest,
} from '../laboratory/laboratoryRequestManagementService'
import { updateEmployeeSurveillanceFollowup } from './employeeSurveillanceCloudService'
import { ChoiceField } from '../../design-system/ChoiceField'
import { EMPLOYEE_SCREENING_TYPES, priorityOptions } from './surveillanceOptions'
import './employeeLabRequest.css'
import type { EmployeeSurveillanceRecord, RequestEditorState, ScreeningSample } from './employeeSurveillanceTypes'
import type { Handler } from './surveillanceTypes'

export const isPositive = (row: EmployeeSurveillanceRecord) => ['positive', 'positive_recheck'].includes(row.resultStatus ?? '')
export const hasFollowup = (row: EmployeeSurveillanceRecord) =>
  Boolean(
    row.intervention ||
    row.interventionType ||
    row.noIntervention ||
    row.recheckDue ||
    row.noRecheck ||
    row.recheckDate,
  )
export const hasPositiveHistory = (samples: ScreeningSample[]) =>
  samples.some(
    (sample: ScreeningSample) =>
      (sample.finalizedAt || sample.resultStatus === 'validated') && sample.result === 'positive',
  )
export const compactCode = (value: unknown) => {
  const code = String(value || '')
  if (code.startsWith('LAB-EMP-') && code.length > 18) return `LE-${code.slice(-6).toUpperCase()}`
  if (code.startsWith('ESUR-')) {
    const parts = code.split('-')
    if (parts.length >= 3) return `ES-${parts[1]}-${parts.at(-1)!.slice(-4)}`
  }
  return code
}

// Requested materials are stored as comma-separated codes (e.g. "nasalSwab, handSwab").
export const REQUEST_MATERIALS = EMPLOYEE_SCREENING_TYPES
export function splitMaterials(value: unknown) {
  return String(value || '')
    .split(',')
    .map(part => part.trim())
    .filter(Boolean)
}
export function materialLabels(value: unknown, en: boolean) {
  return splitMaterials(value)
    .map(code => {
      const item = REQUEST_MATERIALS.find(row => row.id === code)
      return item ? (en ? item.en : item.el) : code
    })
    .join(', ')
}
export function toggleMaterial(value: unknown, code: string) {
  const current = splitMaterials(value)
  return (current.includes(code) ? current.filter(item => item !== code) : [...current, code]).join(
    ', ',
  )
}
interface EmployeeSurveillanceRecordDialogProps {
  organizationId: string | null | undefined
  record: EmployeeSurveillanceRecord
  samples?: ScreeningSample[]
  canManage: boolean
  t: (key: string) => string
  language: string
  fmt: (value: unknown) => string
  onClose: Handler
  onUpdated: Handler
  onSaveFollowup?: Handler
}
export function EmployeeSurveillanceRecordDialog({
  organizationId,
  record,
  samples = [],
  canManage,
  t,
  language,
  fmt,
  onClose,
  onUpdated,
  onSaveFollowup,
}: EmployeeSurveillanceRecordDialogProps) {
  const { notify, notifyError, confirm } = useFeedback()
  const { role, membership, isDemo } = useTenant()
  const en = language === 'en'
  const canManageLab =
    !isDemo &&
    can(
      role,
      CAPABILITIES.MANAGE_LAB_SAMPLES,
      membership?.capabilities ?? [],
      membership?.customCapabilities ?? [],
    )
  const samplesRef = useRef(samples)
  samplesRef.current = samples
  const sampleSignature = (samples || []).map(sample => sample.id).join('|')
  const [editMode, setEditMode] = useState(false)
  const [saving, setSaving] = useState(false)
  const [selected, setSelected] = useState(record)
  const [resolvedSamples, setResolvedSamples] = useState(samples)
  const [requestEditor, setRequestEditor] = useState<RequestEditorState | null>(null)
  const [requestSaving, setRequestSaving] = useState(false)
  const [intervention, setIntervention] = useState(record.intervention || '')
  const [interventionType, setInterventionType] = useState(record.interventionType || '')
  const [interventionStart, setInterventionStart] = useState(record.interventionStart || '')
  const [interventionEnd, setInterventionEnd] = useState(record.interventionEnd || '')
  const [noIntervention, setNoIntervention] = useState(Boolean(record.noIntervention))
  const [recheckDate, setRecheckDate] = useState(record.recheckDue || record.recheckDate || '')
  const [noRecheck, setNoRecheck] = useState(Boolean(record.noRecheck))
  const [correctionReason, setCorrectionReason] = useState('')

  async function reloadSamples() {
    if (!organizationId || !record?.recordId) return
    try {
      const rows = await loadEmployeeSurveillanceSamples(organizationId, [record.recordId])
      setResolvedSamples(
        (rows || []).filter(sample => sample.employeeSurveillanceId === record.recordId) as ScreeningSample[],
      )
    } catch (error) {
      notifyError(error, 'load', { operation: 'employee_surveillance_laboratory_load' })
    }
  }

  useEffect(() => {
    const supplied = samplesRef.current || []
    if (supplied.length) {
      setResolvedSamples(supplied)
      return
    }
    if (!organizationId || !record?.recordId) {
      setResolvedSamples([])
      return
    }
    let alive = true
    loadEmployeeSurveillanceSamples(organizationId, [record.recordId])
      .then(rows => {
        if (alive)
          setResolvedSamples(
            (rows || []).filter(sample => sample.employeeSurveillanceId === record.recordId) as ScreeningSample[],
          )
      })
      .catch(error => {
        if (alive) {
          setResolvedSamples([])
          notifyError(error, 'load', { operation: 'employee_surveillance_laboratory_load' })
        }
      })
    return () => {
      alive = false
    }
  }, [organizationId, record?.recordId, sampleSignature, notifyError])

  const followupEligible =
    isPositive(selected) ||
    selected.resultStatus === 'cleared' ||
    hasFollowup(selected) ||
    hasPositiveHistory(resolvedSamples)
  // Until the laboratory has a validated result, "no follow-up needed" is premature.
  const resultKnown =
    ['negative', 'positive', 'cleared'].includes(selected.resultStatus ?? '') ||
    resolvedSamples.some(
      sample => sample.result && (sample.finalizedAt || sample.resultStatus === 'validated'),
    )

  function loadFollowup(row: EmployeeSurveillanceRecord) {
    setIntervention(row.intervention || '')
    setInterventionType(row.interventionType || '')
    setInterventionStart(row.interventionStart || '')
    setInterventionEnd(row.interventionEnd || '')
    setNoIntervention(Boolean(row.noIntervention))
    setRecheckDate(row.recheckDue || row.recheckDate || '')
    setNoRecheck(Boolean(row.noRecheck))
    setCorrectionReason('')
  }
  function startEdit() {
    loadFollowup(selected)
    setEditMode(true)
  }
  function cancelEdit() {
    loadFollowup(selected)
    setEditMode(false)
  }
  function editRequest(sample: ScreeningSample) {
    setRequestEditor({
      sample,
      source: sample.source || '',
      priority: sample.priority || 'routine',
      sampleType: sample.type || 'surveillance',
    })
  }

  const currentRecheck = selected.recheckDue || selected.recheckDate || ''
  const existingChanged =
    hasFollowup(selected) &&
    ((selected.intervention || '') !== intervention.trim() ||
      (selected.interventionType || '') !== interventionType ||
      (selected.interventionStart || '') !== interventionStart ||
      (selected.interventionEnd || '') !== interventionEnd ||
      Boolean(selected.noIntervention) !== noIntervention ||
      currentRecheck !== recheckDate ||
      Boolean(selected.noRecheck) !== noRecheck)
  const saveDisabled = saving || Boolean(existingChanged && !correctionReason.trim())

  async function saveFollowup() {
    if (saveDisabled) return
    setSaving(true)
    const patch = {
      intervention,
      interventionType,
      interventionStart,
      interventionEnd,
      noIntervention,
      recheckDue: recheckDate,
      recheckDate,
      noRecheck,
      correctionReason,
    }
    try {
      const updated = onSaveFollowup
        ? await onSaveFollowup(selected, patch)
        : await updateEmployeeSurveillanceFollowup(organizationId, selected, patch)
      setSelected(updated)
      setEditMode(false)
      setCorrectionReason('')
      onUpdated?.(updated)
      notify(en ? 'Follow-up saved.' : 'Η παρακολούθηση αποθηκεύτηκε.', 'success')
    } catch (error) {
      notifyError(error, 'save', { operation: 'employee_surveillance_followup_update' })
    } finally {
      setSaving(false)
    }
  }

  async function saveRequest() {
    if (!requestEditor || requestSaving) return
    setRequestSaving(true)
    try {
      await updateLaboratoryRequest(organizationId as string, requestEditor.sample.recordId!, {
        source: requestEditor.source,
        priority: requestEditor.priority,
        sampleType: requestEditor.sampleType,
      })
      await reloadSamples()
      setRequestEditor(null)
      notify(en ? 'Laboratory request updated.' : 'Το αίτημα εργαστηρίου ενημερώθηκε.', 'success')
    } catch (error) {
      notifyError(error, 'save', { operation: 'employee_laboratory_request_update' })
    } finally {
      setRequestSaving(false)
    }
  }

  async function cancelRequest(sample: ScreeningSample) {
    const ok = await confirm({
      title: en ? 'Cancel laboratory request' : 'Ακύρωση αιτήματος εργαστηρίου',
      message: en ? 'The pending request will be cancelled.' : 'Το εκκρεμές αίτημα θα ακυρωθεί.',
      confirmLabel: en ? 'Cancel request' : 'Ακύρωση αιτήματος',
      danger: true,
    })
    if (!ok) return
    try {
      await cancelLaboratoryRequest(organizationId as string, sample.recordId!)
      await reloadSamples()
      notify(en ? 'Laboratory request cancelled.' : 'Το αίτημα εργαστηρίου ακυρώθηκε.', 'success')
    } catch (error) {
      notifyError(error, 'save', { operation: 'employee_laboratory_request_cancel' })
    }
  }

  async function deleteRequest(sample: ScreeningSample) {
    const ok = await confirm({
      title: en ? 'Delete laboratory request' : 'Διαγραφή αιτήματος εργαστηρίου',
      message: en
        ? 'Delete this request permanently? This is only allowed before Laboratory receives it or records a result.'
        : 'Να διαγραφεί οριστικά το αίτημα; Επιτρέπεται μόνο πριν το παραλάβει το Εργαστήριο ή καταχωριστεί αποτέλεσμα.',
      confirmLabel: en ? 'Delete' : 'Διαγραφή',
      danger: true,
    })
    if (!ok) return
    try {
      await deleteLaboratoryRequest(organizationId as string, sample.recordId!)
      await reloadSamples()
      notify(en ? 'Laboratory request deleted.' : 'Το αίτημα εργαστηρίου διαγράφηκε.', 'success')
    } catch (error) {
      notifyError(error, 'delete', { operation: 'employee_laboratory_request_delete' })
    }
  }

  return (
    <ObserverDialog
      eyebrow={en ? 'Employee screening record' : 'Καρτέλα ελέγχου εργαζομένου'}
      title={en ? selected.employeeNameEn : selected.employeeName}
      subtitle={`${compactCode(selected.id)} · ${en ? selected.departmentEn : selected.department}`}
      width="standard"
      className="employee-screening-record-card"
      onClose={onClose}
      footer={
        editMode ? (
          <DialogActions
            onCancel={cancelEdit}
            onSave={saveFollowup}
            saveLabel={en ? 'Save changes' : 'Αποθήκευση αλλαγών'}
            disabled={saveDisabled}
            showCancel
          />
        ) : canManage && followupEligible ? (
          <Button variant="secondary" onClick={startEdit}>
            {hasFollowup(selected)
              ? en
                ? 'Edit'
                : 'Επεξεργασία'
              : en
                ? 'Record follow-up'
                : 'Καταγραφή παρακολούθησης'}
          </Button>
        ) : null
      }
    >
      <div className="employee-record-status-strip">
        <div>
          <small className="lo-field-label">{en ? 'Screening type' : 'Τύπος ελέγχου'}</small>
          <strong>{(selected.screeningTypes || []).map((type: string) => t(type)).join(', ') || '—'}</strong>
        </div>
        <div>
          <small className="lo-field-label">{en ? 'Result' : 'Αποτέλεσμα'}</small>
          <strong>{t(selected.resultStatus || 'pending')}</strong>
        </div>
        <div>
          <small className="lo-field-label">{en ? 'Status' : 'Κατάσταση'}</small>
          <strong>{t(selected.status || 'active')}</strong>
        </div>
      </div>
      {followupEligible && (
        <div className="employee-screening-flow">
          <div className="screening-flow-step done">
            <span>01</span>
            <strong>{en ? 'Positive result' : 'Θετικό αποτέλεσμα'}</strong>
            <small>{en ? 'Completed' : 'Ολοκληρώθηκε'}</small>
          </div>
          <div className={`screening-flow-step ${hasFollowup(selected) ? 'done' : 'current'}`}>
            <span>02</span>
            <strong>{en ? 'Intervention' : 'Παρέμβαση'}</strong>
            <small>{en ? 'Optional' : 'Προαιρετικό'}</small>
          </div>
          <div
            className={`screening-flow-step ${currentRecheck || selected.noRecheck ? 'done' : ''}`}
          >
            <span>03</span>
            <strong>{en ? 'Recheck' : 'Επανέλεγχος'}</strong>
            <small>{en ? 'Optional' : 'Προαιρετικό'}</small>
          </div>
          <div
            className={`screening-flow-step ${selected.resultStatus === 'cleared' ? 'done' : ''}`}
          >
            <span>04</span>
            <strong>{en ? 'Outcome' : 'Έκβαση'}</strong>
            <small>
              {selected.resultStatus === 'cleared'
                ? en
                  ? 'Completed'
                  : 'Ολοκληρώθηκε'
                : en
                  ? 'Open'
                  : 'Ανοιχτό'}
            </small>
          </div>
        </div>
      )}
      <section className="employee-record-section">
        <div className="followup-section-title">
          <strong>{en ? 'Laboratory results' : 'Εργαστηριακά αποτελέσματα'}</strong>
          <span>
            {en
              ? 'Laboratory is the source of truth for results. Pending requests can be corrected before receipt.'
              : 'Το εργαστήριο αποτελεί την πηγή αλήθειας για τα αποτελέσματα. Τα εκκρεμή αιτήματα μπορούν να διορθωθούν πριν την παραλαβή.'}
          </span>
        </div>
        <div className="employee-sample-list">
          {resolvedSamples.length ? (
            resolvedSamples.map(sample => {
              const editable = canManageLab && laboratoryRequestEditable(sample)
              const actions = editable
                ? [
                    {
                      id: 'edit',
                      label: en ? 'Edit request' : 'Επεξεργασία αιτήματος',
                      icon: Pencil,
                      onClick: () => editRequest(sample),
                    },
                    {
                      id: 'cancel',
                      label: en ? 'Cancel request' : 'Ακύρωση αιτήματος',
                      icon: XCircle,
                      onClick: () => cancelRequest(sample),
                    },
                    {
                      id: 'delete',
                      label: en ? 'Delete request' : 'Διαγραφή αιτήματος',
                      icon: Trash2,
                      tone: 'danger',
                      separatorBefore: true,
                      onClick: () => deleteRequest(sample),
                    },
                  ]
                : []
              return (
                <div key={sample.recordId || sample.id} className="employee-sample-row">
                  <div className="employee-sample-main">
                    <strong className="employee-code-compact" title={sample.id}>
                      {compactCode(sample.id)}
                    </strong>
                    <span>
                      {sampleTypeLabel(sample.type, t)}
                      {sample.source ? ` · ${materialLabels(sample.source, en)}` : ''}
                    </span>
                  </div>
                  <div className="employee-lab-actions">
                    <StatusBadge tone={sample.result === 'negative' ? 'success' : 'neutral'}>
                      {sample.result ? t(sample.result) : t(sample.status!)}
                    </StatusBadge>
                    {sample.organism && <small>{sample.organism}</small>}
                    {actions.length > 0 && (
                      <OverflowMenu
                        label={
                          en ? 'Laboratory request actions' : 'Ενέργειες αιτήματος εργαστηρίου'
                        }
                        items={actions}
                      />
                    )}
                  </div>
                </div>
              )
            })
          ) : (
            <div className="inline-empty">{t('noData')}</div>
          )}
        </div>
      </section>
      {followupEligible && (
        <section className="employee-record-section followup-highlight">
          <div className="followup-section-title">
            <strong>{en ? 'Intervention & recheck' : 'Παρέμβαση & επανέλεγχος'}</strong>
            <span>
              {en
                ? 'Recording follow-up is optional and can be corrected with a reason.'
                : 'Η καταγραφή παρακολούθησης είναι προαιρετική και μπορεί να διορθωθεί με αιτιολόγηση.'}
            </span>
          </div>
          {!editMode && (
            <div className="followup-read-grid">
              <div>
                <small>{en ? 'Intervention' : 'Παρέμβαση'}</small>
                <strong>
                  {selected.noIntervention
                    ? en
                      ? 'No intervention planned'
                      : 'Δεν προγραμματίστηκε παρέμβαση'
                    : selected.interventionType ||
                      selected.intervention ||
                      (en ? 'Not recorded' : 'Δεν έχει καταγραφεί')}
                </strong>
                {selected.intervention && selected.interventionType && (
                  <span>{selected.intervention}</span>
                )}
                {selected.interventionStart && (
                  <span>
                    {en ? 'Start' : 'Έναρξη'}: {fmt(selected.interventionStart)}
                  </span>
                )}
                {selected.interventionEnd && (
                  <span>
                    {en ? 'End' : 'Λήξη'}: {fmt(selected.interventionEnd)}
                  </span>
                )}
              </div>
              <div>
                <small>{en ? 'Recheck' : 'Επανέλεγχος'}</small>
                <strong>
                  {selected.noRecheck
                    ? en
                      ? 'No recheck planned'
                      : 'Δεν προγραμματίστηκε επανέλεγχος'
                    : currentRecheck
                      ? fmt(currentRecheck)
                      : en
                        ? 'Not scheduled'
                        : 'Δεν έχει προγραμματιστεί'}
                </strong>
              </div>
            </div>
          )}
          {editMode && (
            <div className="employee-followup-edit-grid">
              <YesNoField
                className="entry-span-2 followup-choice-row"
                label={en ? 'Intervention planned' : 'Προγραμματίζεται παρέμβαση'}
                value={!noIntervention}
                onChange={planned => {
                  setNoIntervention(!planned)
                  if (!planned) {
                    setIntervention('')
                    setInterventionType('')
                    setInterventionStart('')
                    setInterventionEnd('')
                  }
                }}
              />
              {!noIntervention && (
                <>
                  <label className="field">
                    <span className="lo-field-label">{en ? 'Intervention type' : 'Τύπος παρέμβασης'}</span>
                    <input
                      value={interventionType}
                      onChange={e => setInterventionType(e.target.value)}
                      placeholder={en ? 'Choose or type…' : 'Επιλέξτε ή πληκτρολογήστε…'}
                    />
                  </label>
                  <label className="field">
                    <span className="lo-field-label">
                      {en ? 'Intervention details' : 'Λεπτομέρειες παρέμβασης'}
                    </span>
                    <input
                      value={intervention}
                      onChange={e => setIntervention(e.target.value)}
                      placeholder={en ? 'Optional notes' : 'Προαιρετικές σημειώσεις'}
                    />
                  </label>
                  <ManualDateField
                    className="field"
                    label={en ? 'Start' : 'Έναρξη'}
                    value={interventionStart}
                    onChange={setInterventionStart}
                  />
                  <ManualDateField
                    className="field"
                    label={en ? 'End' : 'Λήξη'}
                    value={interventionEnd}
                    onChange={setInterventionEnd}
                  />
                </>
              )}
              <YesNoField
                className="entry-span-2 followup-choice-row"
                label={en ? 'Recheck planned' : 'Προγραμματίζεται επανέλεγχος'}
                value={!noRecheck}
                onChange={planned => {
                  setNoRecheck(!planned)
                  if (!planned) setRecheckDate('')
                }}
              />
              {!noRecheck && (
                <div className="entry-span-2">
                  <ManualDateField
                    className="field"
                    label={en ? 'Recheck date' : 'Ημερομηνία επανελέγχου'}
                    value={recheckDate}
                    onChange={setRecheckDate}
                  />
                </div>
              )}
              {hasFollowup(selected) && (
                <label className="field entry-span-2">
                  <span className="lo-field-label">{en ? 'Correction reason' : 'Αιτιολογία διόρθωσης'}</span>
                  <textarea
                    rows={2}
                    value={correctionReason}
                    onChange={e => setCorrectionReason(e.target.value)}
                    placeholder={
                      en
                        ? 'Required when changing an existing follow-up'
                        : 'Απαιτείται κατά την τροποποίηση υπάρχουσας παρακολούθησης'
                    }
                  />
                </label>
              )}
            </div>
          )}
        </section>
      )}
      {!followupEligible && (
        <div className="source-truth-note employee-record-note">
          {resultKnown
            ? en
              ? 'This screening does not require follow-up.'
              : 'Αυτός ο έλεγχος δεν απαιτεί παρακολούθηση.'
            : en
              ? 'Awaiting the laboratory result. Follow-up is decided once the result is validated.'
              : 'Αναμένεται το εργαστηριακό αποτέλεσμα. Η ανάγκη παρακολούθησης κρίνεται μετά την επικύρωσή του.'}
        </div>
      )}
      {requestEditor && (
        <ObserverDialog
          width="standard"
          eyebrow={en ? 'Laboratory request' : 'Αίτημα εργαστηρίου'}
          title={compactCode(requestEditor.sample.id)}
          subtitle={
            en
              ? 'Corrections are allowed only while the request is pending and has no result.'
              : 'Διορθώσεις επιτρέπονται μόνο όσο το αίτημα είναι εκκρεμές και δεν έχει αποτέλεσμα.'
          }
          onClose={() => !requestSaving && setRequestEditor(null)}
          footer={
            <DialogActions
              onCancel={() => setRequestEditor(null)}
              onSave={saveRequest}
              saveLabel={
                requestSaving
                  ? en
                    ? 'Saving…'
                    : 'Αποθήκευση…'
                  : en
                    ? 'Save changes'
                    : 'Αποθήκευση αλλαγών'
              }
              disabled={requestSaving}
            />
          }
        >
          <div className="employee-lab-request-editor">
            <div className="entry-span-2 lab-request-materials">
              <ChoiceChips
                label={en ? 'Requested examination / material' : 'Ζητούμενος έλεγχος / υλικό'}
                options={REQUEST_MATERIALS.map(item => ({
                  value: item.id,
                  label: en ? item.en : item.el,
                }))}
                selected={splitMaterials(requestEditor.source)}
                onToggle={id =>
                  setRequestEditor(v => ({ ...v!, source: toggleMaterial(v!.source, id) }))
                }
              />
              {splitMaterials(requestEditor.source)
                .filter(code => !REQUEST_MATERIALS.some(item => item.id === code))
                .map(code => (
                  <small key={code} className="field-hint">
                    {en ? 'Other' : 'Άλλο'}: {code}
                  </small>
                ))}
            </div>
            <ChoiceField
              label={en ? 'Request type' : 'Τύπος αιτήματος'}
              value={requestEditor.sampleType}
              onChange={value => setRequestEditor(v => ({ ...v!, sampleType: value }))}
              options={[
                { value: 'surveillance', label: en ? 'Surveillance' : 'Επιτήρηση' },
                { value: 'screening', label: en ? 'Screening' : 'Προληπτικός έλεγχος' },
                { value: 'other', label: en ? 'Other' : 'Άλλο' },
              ]}
            />
            <ChoiceField
              label={en ? 'Priority' : 'Προτεραιότητα'}
              value={requestEditor.priority}
              onChange={value => setRequestEditor(v => ({ ...v!, priority: value }))}
              options={priorityOptions(language)}
            />
          </div>
        </ObserverDialog>
      )}
    </ObserverDialog>
  )
}
