import './pocketCards.css'
import { useEffect, useState, type ReactNode } from 'react'
import { SearchableSelect } from '../../design-system/SearchableSelect'
import { ExportMenu } from '../../design-system/ExportMenu'
import { Button } from '../../design-system/Button'
import { useTenant } from '../../core/tenant/TenantContext'
import { PocketCardQuiz } from './PocketCardQuiz'
import { pocketQuizAvailable } from './pocketQuizService'
import { printPocketCard } from './pocketCardPrint'
import { POCKET_CARDS, POCKET_GROUPS, SCORE_COLUMNS, SCORE_TONES, pocketCell, pocketText, type PocketCard } from './pocketCards'

// «Κάρτες τσέπης» (owner, 06/12/2026): the hospital's short clinical cards, one at a time, as tables that read on a
// phone or a tablet; the score on the left, its clinical response beside it.
// `onActions`: the page's top bar shows the card's export (print or PDF in A6) and its test (owner, 06/12/2026).
interface TrainingPocketCardsProps { language: string, cards?: readonly PocketCard[], initialKey?: string, onActions?: (actions: ReactNode) => void }
export function TrainingPocketCards({ language, cards = POCKET_CARDS, initialKey, onActions }: TrainingPocketCardsProps) {
  const en = language === 'en'
  const [key, setKey] = useState(initialKey && cards.some(card => card.key === initialKey) ? initialKey : cards[0]?.key || '')
  const [quizKey, setQuizKey] = useState('')
  const organizationId = useTenant().tenant?.id || ''
  const card = cards.find(item => item.key === key) || cards[0]
  // The card's test (owner, 06/12/2026): scored in the hospital's database, so not in the browser-only sample.
  const canQuiz = Boolean(organizationId) && pocketQuizAvailable()
  useEffect(() => {
    if (!onActions || !card) return
    onActions(<>
      <ExportMenu items={[
        { id: 'pocket-print', kind: 'print', label: en ? 'Print A6' : 'Εκτύπωση A6', onClick: () => printPocketCard(card, en) },
        { id: 'pocket-pdf', kind: 'pdf', label: 'PDF A6', onClick: () => printPocketCard(card, en, { pdf: true }) },
      ]}/>
      <Button onClick={() => setQuizKey(card.key)} disabled={!canQuiz} title={canQuiz ? undefined : (en ? 'The test runs in the hospital’s database; it is not available in the sample hospital.' : 'Το τεστ γίνεται στη βάση του νοσοκομείου· δεν υπάρχει στο δείγμα νοσοκομείου.')}>{en ? 'Test' : 'Τεστ'}</Button>
    </>)
  }, [onActions, card, canQuiz, en])
  useEffect(() => () => onActions?.(null), [onActions])
  if (!card) return null
  // One list of the cards under their four groups, instead of two rows of buttons (owner, 06/12/2026).
  const options = POCKET_GROUPS.flatMap(group => cards.filter(item => item.group === group.value).map(item => ({ value: item.key, label: pocketText(item.title, en), section: pocketText(group.label, en) })))
  const listParts = card.lists?.map((list, l) => <section className="pocket-card-part" key={`list-${l}`}>
    {list.title && <h3>{pocketText(list.title, en)}</h3>}
    {list.ordered ? <ol className="pocket-list">{list.items.map((item, i) => <li key={i}>{pocketText(item, en)}</li>)}</ol> : <ul className="pocket-list">{list.items.map((item, i) => <li key={i}>{pocketText(item, en)}</li>)}</ul>}
  </section>)
  const hasAge = Boolean(card.score?.some(row => row.age))
  return <div className="pocket-cards">
    <article className="pocket-card" aria-label={pocketText(card.title, en)}>
      <header className="pocket-card-head">
        {/* The card's title is its choice: the list of the cards under their groups (owner, 06/12/2026). */}
        <div className="pocket-cards-choice"><SearchableSelect label={en ? 'Card' : 'Κάρτα'} hideLabel value={card.key} clearLabel="" options={options} onChange={value => { if (value) setKey(String(value)) }} /><p>{pocketText(card.subtitle, en)}</p></div>
        <small>{pocketText(card.issuer, en)} · {en ? 'Version' : 'Έκδοση'} {card.version}{card.draft && <span className="status-badge warning">{en ? 'Draft for approval' : 'Σχέδιο προς έγκριση'}</span>}{card.source && <span className="pocket-card-source">{en ? 'Source: ' : 'Πηγή: '}{pocketText(card.source, en)}</span>}</small>
      </header>
      {card.warning && <p className="pocket-card-warning">{pocketText(card.warning, en)}</p>}
      <div className="pocket-card-body">
        {card.score && <section className="pocket-card-part">
          <div className="pocket-table-wrap"><table className="pocket-score">
            <colgroup><col className="pocket-col-param" />{hasAge && <col className="pocket-col-age" />}{SCORE_COLUMNS.map((_, i) => <col key={i} />)}</colgroup>
            <thead><tr><th scope="col">{en ? 'Parameter' : 'Παράμετρος'}</th>{hasAge && <th scope="col">{en ? 'Age' : 'Ηλικία'}</th>}{SCORE_COLUMNS.map((column, i) => <th scope="col" key={i} className={`tone-${SCORE_TONES[i]}`}>{column}</th>)}</tr></thead>
            <tbody>{card.score.map((row, r, rows) => <tr key={r}>
              {/* a parameter by age: its name once, over its age rows */}
              {(r === 0 || rows[r - 1].param !== row.param) && <th scope="rowgroup" rowSpan={rows.slice(r).findIndex(other => other.param !== row.param) < 0 ? rows.length - r : rows.slice(r).findIndex(other => other.param !== row.param)}>{pocketText(row.param, en)}</th>}
              {hasAge && <td className="pocket-age">{pocketText(row.age, en)}</td>}
              {row.cells.map((cell, i) => <td key={i} className={`tone-${SCORE_TONES[i]}`}>{pocketCell(cell, en)}</td>)}
            </tr>)}</tbody>
          </table></div>
          {card.notes?.map((note, i) => <p className="pocket-card-note" key={i}>{pocketText(note, en)}</p>)}
        </section>}
        {card.response && <section className="pocket-card-part">
          <h3>{pocketText(card.responseTitle, en)}</h3>
          {card.responseWarning && <p className="pocket-card-warning">{pocketText(card.responseWarning, en)}</p>}
          <table className="pocket-response">
            <thead><tr><th scope="col">{en ? 'Score' : 'Σκορ'}</th><th scope="col">{en ? 'Monitoring' : 'Συχνότητα παρακολούθησης'}</th><th scope="col">{en ? 'Clinical response' : 'Κλινική ανταπόκριση'}</th></tr></thead>
            <tbody>{card.response.map((row, i) => <tr key={i}><th scope="row" className={`tone-${row.tone}`}>{pocketText(row.band, en)}</th><td>{pocketText(row.frequency, en)}</td><td>{pocketText(row.action, en)}</td></tr>)}</tbody>
          </table>
        </section>}
        {!card.tablesFirst && listParts}
        {card.tables?.map((table, t) => <section className="pocket-card-part" key={t}>
          {table.title && <h3>{pocketText(table.title, en)}</h3>}
          <div className="pocket-table-wrap">
          <table className="pocket-plain">
            <thead><tr>{table.columns.map((column, i) => <th scope="col" key={i}>{pocketText(column, en)}</th>)}</tr></thead>
            <tbody>{table.rows.map((row, r) => <tr key={r}>{row.map((cell, i) => i === 0 ? <th scope="row" key={i}>{pocketCell(cell, en)}</th> : <td key={i}>{pocketCell(cell, en)}</td>)}</tr>)}</tbody>
          </table></div>
        </section>)}
        {card.tablesFirst && listParts}
      </div>
      {!card.score && card.notes?.map((note, i) => <p className="pocket-card-note" key={i}>{pocketText(note, en)}</p>)}
    </article>
    {quizKey === card.key && canQuiz && <PocketCardQuiz card={card} organizationId={organizationId} en={en} onClose={() => setQuizKey('')} />}
  </div>
}
