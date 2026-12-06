import './pocketCards.css'
import { useEffect, useState } from 'react'
import { ObserverDialog } from '../../design-system/ObserverDialog'
import { Button } from '../../design-system/Button'
import { formatDay } from '../../core/i18n/formatDay'
import { hospitalToday } from '../../core/dates/hospitalDate'
import { pocketText, type PocketCard } from './pocketCards'
import { pocketQuizError, startPocketQuiz, submitPocketQuiz, type PocketQuizResult, type PocketQuizStart } from './pocketQuizService'

// The quiz of a pocket card (owner, 06/12/2026): 4 multiple-choice questions in random order, pass mark 3/4. The
// database scores it and writes it to the user's training (history, competence, the employee's certificates). After
// the result each question shows whether the chosen answer was right; the right answer itself is never sent.
interface PocketCardQuizProps { card: PocketCard, organizationId: string, en: boolean, onClose: () => void }
export function PocketCardQuiz({ card, organizationId, en, onClose }: PocketCardQuizProps) {
  const [quiz, setQuiz] = useState<PocketQuizStart | null>(null)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [result, setResult] = useState<PocketQuizResult | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [round, setRound] = useState(0)
  useEffect(() => {
    let live = true
    setQuiz(null); setAnswers({}); setResult(null); setError('')
    startPocketQuiz(organizationId, card.key).then(data => { if (live) setQuiz(data) }).catch(err => { if (live) setError(pocketQuizError(err, en)) })
    return () => { live = false }
  }, [organizationId, card.key, en, round])
  const questions = quiz?.questions || []
  const complete = questions.length > 0 && questions.every(question => answers[question.key])
  const submit = async () => {
    setBusy(true); setError('')
    try { setResult(await submitPocketQuiz(organizationId, card.key, answers)) } catch (err) { setError(pocketQuizError(err, en)) } finally { setBusy(false) }
  }
  const history = result || quiz
  const practice = Boolean(history?.practice)
  const certificate = history?.certificate
  const attempts = history?.attempts || []
  const validNow = certificate?.validUntil ? certificate.validUntil >= hospitalToday() : Boolean(certificate)
  const footer = result
    ? <><Button variant="secondary" onClick={onClose}>{en ? 'Close' : 'Κλείσιμο'}</Button><Button onClick={() => setRound(value => value + 1)}>{en ? 'New attempt' : 'Νέα προσπάθεια'}</Button></>
    : <><Button variant="secondary" onClick={onClose}>{en ? 'Cancel' : 'Ακύρωση'}</Button><Button onClick={submit} loading={busy} disabled={!complete}>{en ? 'Submit' : 'Υποβολή'}</Button></>
  return <ObserverDialog
    title={`${en ? 'Test' : 'Τεστ'}: ${pocketText(card.title, en)}`}
    subtitle={<span className="pocket-quiz-subtitle">{questions.length || 4} {en ? 'questions · pass mark 3/4 · certificate for 12 months' : 'ερωτήσεις · βάση 3/4 · πιστοποιητικό για 12 μήνες'}{card.draft && <span className="status-badge warning">{en ? 'Draft for approval' : 'Σχέδιο προς έγκριση'}</span>}</span>}
    onClose={onClose} footer={footer} width="standard" closeOnBackdrop={false}>
    <div className="pocket-quiz">
      {practice && <p className="pocket-quiz-status" role="note">{en ? 'Practice test: you are not an employee of this hospital, so nothing is recorded and no certificate is issued.' : 'Τεστ δοκιμής: δεν είστε εργαζόμενος του νοσοκομείου, οπότε δεν καταγράφεται τίποτα και δεν βγαίνει πιστοποιητικό.'}</p>}
      {certificate && <p className={`pocket-quiz-status ${validNow ? 'is-valid' : 'is-expired'}`}>{validNow
        ? (en ? `Certificate valid until ${formatDay(certificate.validUntil, 'en')}` : `Πιστοποιητικό σε ισχύ έως ${formatDay(certificate.validUntil, 'el')}`)
        : (en ? `Certificate expired on ${formatDay(certificate.validUntil, 'en')}` : `Το πιστοποιητικό έληξε στις ${formatDay(certificate.validUntil, 'el')}`)}</p>}
      {result && <p className={`pocket-quiz-result ${result.passed ? 'is-pass' : 'is-fail'}`} role="status">
        <strong>{result.passed ? (en ? 'Passed' : 'Επιτυχία') : (en ? 'Not passed' : 'Δεν περάσατε')}</strong> · {result.correct}/{result.total} ({result.score}%)
        {practice ? '' : result.passed ? (en ? ' · the certificate is in your training and in your employee record.' : ' · το πιστοποιητικό μπήκε στην εκπαίδευσή σας και στην καρτέλα του εργαζομένου.') : (en ? ' · read the card again and try once more.' : ' · διαβάστε ξανά την κάρτα και δοκιμάστε πάλι.')}
      </p>}
      {error && <p className="pocket-quiz-error" role="alert">{error}</p>}
      {!quiz && !error && <p className="pocket-quiz-loading">{en ? 'Loading the test…' : 'Φόρτωση του τεστ…'}</p>}
      {questions.length > 0 && <ol className="pocket-quiz-questions">
        {questions.map(question => {
          const verdict = result?.results?.[question.key]
          return <li key={question.key} className={verdict === undefined ? '' : verdict ? 'is-right' : 'is-wrong'}>
            <fieldset disabled={Boolean(result) || busy}>
              <legend>{en ? question.textEn : question.text}{verdict !== undefined && <span className="pocket-quiz-mark">{verdict ? (en ? '✓ Right' : '✓ Σωστό') : (en ? '✗ Wrong' : '✗ Λάθος')}</span>}</legend>
              {question.options.map(option => <label key={option.id} className={`check-option${answers[question.key] === option.id ? ' is-chosen' : ''}`}>
                <input type="radio" name={`pocket-quiz-${question.key}`} value={option.id} checked={answers[question.key] === option.id} onChange={() => setAnswers(current => ({ ...current, [question.key]: option.id }))} />
                <span>{en ? option.textEn : option.text}</span>
              </label>)}
            </fieldset>
          </li>
        })}
      </ol>}
      {attempts.length > 0 && <details className="pocket-quiz-attempts">
        <summary>{en ? `Your attempts (${attempts.length})` : `Οι προσπάθειές σας (${attempts.length})`}</summary>
        <ul>{attempts.map(attempt => <li key={attempt.key}>{formatDay(attempt.date, en ? 'en' : 'el')} · {attempt.score ?? '—'}% · {attempt.passed ? (en ? 'Passed' : 'Επιτυχία') : (en ? 'Not passed' : 'Δεν πέρασε')}</li>)}</ul>
      </details>}
    </div>
  </ObserverDialog>
}
