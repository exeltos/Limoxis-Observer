import './pocketCards.css'
import { pocketCardForScale, pocketResponse, pocketText } from './pocketCards'

// The hospital's pocket card beside a recorded score (owner, 06/12/2026): under the EWS/PEWS/MEWS result, the
// card's monitoring and clinical response for that score, so the nurse reads the same thing the card says.
interface PocketCardResponseProps { scale: string, score: number | null | undefined, parts?: Record<string, unknown> | null, en?: boolean }
export const scoreHasThree = (parts?: Record<string, unknown> | null) => Object.entries(parts || {}).some(([key, value]) => key !== 'supplementalOxygen' && Number(value) === 3)
export function PocketCardResponse({ scale, score, parts, en = false }: PocketCardResponseProps) {
  const card = pocketCardForScale(scale)
  if (!card || score == null || !Number.isFinite(Number(score))) return null
  const row = pocketResponse(card, Number(score), scoreHasThree(parts))
  if (!row) return null
  return <section className={`pocket-response-note tone-${row.tone}`} aria-label={en ? 'Clinical response' : 'Κλινική ανταπόκριση'}>
    <header><strong>{pocketText(card.responseTitle, en)}</strong><small>{en ? 'Pocket card' : 'Κάρτα τσέπης'} · {pocketText(card.issuer, en)} · {en ? 'Version' : 'Έκδοση'} {card.version}</small></header>
    <dl>
      <div><dt>{en ? 'Score' : 'Σκορ'}</dt><dd>{pocketText(row.band, en)}</dd></div>
      <div><dt>{en ? 'Monitoring' : 'Συχνότητα παρακολούθησης'}</dt><dd>{pocketText(row.frequency, en)}</dd></div>
      <div><dt>{en ? 'Clinical response' : 'Κλινική ανταπόκριση'}</dt><dd>{pocketText(row.action, en)}</dd></div>
    </dl>
  </section>
}
