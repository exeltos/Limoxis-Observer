import './pocketCards.css'
import { useState } from 'react'
import { SegmentedControl } from '../../design-system/SegmentedControl'
import { POCKET_CARDS, SCORE_COLUMNS, SCORE_TONES, pocketCell, pocketText, type PocketCard } from './pocketCards'

// «Κάρτες τσέπης» (owner, 06/12/2026): the hospital's short clinical cards, one at a time, as tables that read on a
// phone or a tablet; the score on the left, its clinical response beside it.
interface TrainingPocketCardsProps { language: string, cards?: readonly PocketCard[], initialKey?: string }
export function TrainingPocketCards({ language, cards = POCKET_CARDS, initialKey }: TrainingPocketCardsProps) {
  const en = language === 'en'
  const [key, setKey] = useState(initialKey && cards.some(card => card.key === initialKey) ? initialKey : cards[0]?.key || '')
  const card = cards.find(item => item.key === key) || cards[0]
  if (!card) return null
  const hasAge = Boolean(card.score?.some(row => row.age))
  return <div className="pocket-cards">
    <SegmentedControl ariaLabel={en ? 'Pocket card' : 'Κάρτα τσέπης'} value={card.key} onChange={setKey} options={cards.map(item => ({ value: item.key, label: pocketText(item.title, en) }))} />
    <article className="pocket-card" aria-labelledby={`pocket-card-${card.key}`}>
      <header className="pocket-card-head">
        <div><h2 id={`pocket-card-${card.key}`}>{pocketText(card.title, en)}</h2><p>{pocketText(card.subtitle, en)}</p></div>
        <small>{pocketText(card.issuer, en)} · {en ? 'Version' : 'Έκδοση'} {card.version}</small>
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
        {card.tables?.map((table, t) => <section className="pocket-card-part" key={t}>
          {table.title && <h3>{pocketText(table.title, en)}</h3>}
          <table className="pocket-plain">
            <thead><tr>{table.columns.map((column, i) => <th scope="col" key={i}>{pocketText(column, en)}</th>)}</tr></thead>
            <tbody>{table.rows.map((row, r) => <tr key={r}>{row.map((cell, i) => i === 0 ? <th scope="row" key={i}>{pocketCell(cell, en)}</th> : <td key={i}>{pocketCell(cell, en)}</td>)}</tr>)}</tbody>
          </table>
        </section>)}
      </div>
    </article>
  </div>
}
