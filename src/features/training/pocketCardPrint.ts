import { SCORE_COLUMNS, SCORE_TONES, pocketCell, pocketText, type PocketCard, type PocketText } from './pocketCards'

// A pocket card printed on A6 (owner, 06/12/2026): landscape A6 (148 × 105 mm), the front and the back of the card.
// The score cards keep the score table on the front and the clinical response on the back; the other cards put
// their first part on the front and the rest on the back. Each side shrinks its text until it fits the side, so the
// card prints at its real size; a side that still does not fit at the smallest size runs on to one more side.
const esc = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as Record<string, string>)[c])
const TONE_STYLE = ['', 'background:#dff2e6', 'background:#fde9a8', 'background:#d95757;color:#fff']

function scorePart(card: PocketCard, en: boolean) {
  if (!card.score) return ''
  const hasAge = card.score.some(row => row.age)
  const head = `<tr><th>${en ? 'Parameter' : 'Παράμετρος'}</th>${hasAge ? `<th>${en ? 'Age' : 'Ηλικία'}</th>` : ''}${SCORE_COLUMNS.map((column, i) => `<th style="text-align:center;${TONE_STYLE[SCORE_TONES[i]]}">${esc(column)}</th>`).join('')}</tr>`
  const rows = card.score.map((row, r, all) => {
    const first = r === 0 || all[r - 1].param !== row.param
    const span = first ? all.slice(r).findIndex(other => other.param !== row.param) : 0
    const param = first ? `<th rowspan="${span < 0 ? all.length - r : span}">${esc(pocketText(row.param, en))}</th>` : ''
    return `<tr>${param}${hasAge ? `<td class="age">${esc(pocketText(row.age, en))}</td>` : ''}${row.cells.map((cell, i) => `<td style="text-align:center;${TONE_STYLE[SCORE_TONES[i]]}">${esc(pocketCell(cell, en))}</td>`).join('')}</tr>`
  }).join('')
  const notes = (card.notes || []).map(note => `<p class="note">${esc(pocketText(note, en))}</p>`).join('')
  return `<table>${head}${rows}</table>${notes}`
}

function responsePart(card: PocketCard, en: boolean) {
  if (!card.response) return ''
  const warning = card.responseWarning ? `<p class="warn">${esc(pocketText(card.responseWarning, en))}</p>` : ''
  const rows = card.response.map(row => `<tr><th style="${TONE_STYLE[row.tone] || ''}">${esc(pocketText(row.band, en))}</th><td>${esc(pocketText(row.frequency, en))}</td><td>${esc(pocketText(row.action, en))}</td></tr>`).join('')
  return `<h3>${esc(pocketText(card.responseTitle, en))}</h3>${warning}<table><tr><th>${en ? 'Score' : 'Σκορ'}</th><th>${en ? 'Monitoring' : 'Συχνότητα παρακολούθησης'}</th><th>${en ? 'Clinical response' : 'Κλινική ανταπόκριση'}</th></tr>${rows}</table>`
}

const titled = (title: PocketText | undefined, en: boolean) => title ? `<h3>${esc(pocketText(title, en))}</h3>` : ''

// The parts of a card in the order the screen shows them.
export function pocketCardPrintParts(card: PocketCard, en: boolean): string[] {
  const lists = (card.lists || []).map(list => {
    const tag = list.ordered ? 'ol' : 'ul'
    return `${titled(list.title, en)}<${tag}>${list.items.map(item => `<li>${esc(pocketText(item, en))}</li>`).join('')}</${tag}>`
  })
  const tables = (card.tables || []).map(table => `${titled(table.title, en)}<table><tr>${table.columns.map(column => `<th>${esc(pocketText(column, en))}</th>`).join('')}</tr>${table.rows.map(row => `<tr>${row.map((cell, i) => i === 0 ? `<th>${esc(pocketCell(cell, en))}</th>` : `<td>${esc(pocketCell(cell, en))}</td>`).join('')}</tr>`).join('')}</table>`)
  const notes = !card.score && card.notes?.length ? [card.notes.map(note => `<p class="note">${esc(pocketText(note, en))}</p>`).join('')] : []
  const body = card.tablesFirst ? [...tables, ...lists] : [...lists, ...tables]
  return [scorePart(card, en), responsePart(card, en), ...body, ...notes].filter(Boolean)
}

// Front: the head of the card and its first part; back: the rest.
export function pocketCardPrintHtml(card: PocketCard, en: boolean) {
  const parts = pocketCardPrintParts(card, en)
  const meta = `${esc(pocketText(card.issuer, en))} · ${en ? 'Version' : 'Έκδοση'} ${esc(card.version)}${card.draft ? ` · <b>${en ? 'Draft for approval' : 'Σχέδιο προς έγκριση'}</b>` : ''}${card.source ? ` · ${en ? 'Source: ' : 'Πηγή: '}${esc(pocketText(card.source, en))}` : ''}`
  const head = `<header><h2>${esc(pocketText(card.title, en))}</h2><span>${esc(pocketText(card.subtitle, en))}</span></header>${card.warning ? `<p class="warn">${esc(pocketText(card.warning, en))}</p>` : ''}`
  const back = parts.slice(1)
  const side = (content: string, front: boolean) => `<section class="side"><div class="fit">${front ? head : `<header class="small"><h2>${esc(pocketText(card.title, en))}</h2></header>`}${content}</div><footer>${meta}</footer></section>`
  const sides = [side(parts[0] || '', true), ...(back.length ? [side(back.join(''), false)] : [])]
  return `<!doctype html><html lang="${en ? 'en' : 'el'}"><head><meta charset="utf-8"><title>${esc(pocketText(card.title, en))}</title><style>
@page{size:148mm 105mm;margin:0}
*{box-sizing:border-box}
html,body{margin:0;background:#fff}
body{font-family:Arial,Helvetica,sans-serif;color:#17324a;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.side{width:148mm;height:105mm;padding:4mm 5mm 3mm;display:flex;flex-direction:column;overflow:hidden;page-break-after:always;break-after:page}
.side:last-child{page-break-after:auto;break-after:auto}
.fit{flex:1;min-height:0;overflow:hidden;font-size:9pt;line-height:1.25}
header{display:flex;justify-content:space-between;align-items:baseline;gap:3mm;border-bottom:.4mm solid #1d3a52;padding-bottom:1mm;margin-bottom:1.5mm}
header h2{margin:0;font-size:1.35em}
header span{font-size:.85em;color:#5d7083;text-align:right}
header.small h2{font-size:1.05em}
h3{margin:1.5mm 0 .8mm;font-size:1.05em}
table{width:100%;border-collapse:collapse;margin-bottom:1mm}
th,td{border:.2mm solid #9fb1c1;padding:.4mm .8mm;vertical-align:top;text-align:left}
th{font-weight:700;background:#f2f5f8}
td.age{color:#b42318;font-weight:700}
ol,ul{margin:0 0 1mm;padding-left:4.5mm}
li{margin:0 0 .4mm}
p{margin:0 0 1mm}
.note{color:#5d7083;font-size:.9em}
.warn{color:#b42318;font-weight:700}
footer{font-size:6pt;color:#5d7083;border-top:.2mm solid #cbd8e3;padding-top:.8mm;margin-top:1mm}
.pdf-hint{margin:0 auto 6mm;max-width:148mm;padding:2mm 4mm;background:#17324a;color:#fff;font-size:9pt;text-align:center}
@media print{.pdf-hint{display:none}}
@media screen{body{background:#e9eef2;padding:6mm}.side{background:#fff;margin:0 auto 6mm;box-shadow:0 1px 4px rgba(0,0,0,.2)}}
</style></head><body>${sides.join('')}</body></html>`
}

// `pdf`: the same page with a line on saving it as PDF from the print window (as the other exports do).
export function printPocketCard(card: PocketCard, en: boolean, { pdf = false }: { pdf?: boolean } = {}) {
  const win = window.open('', '_blank', 'width=760,height=640')
  if (!win) return false
  win.document.open()
  const hint = `<p class="pdf-hint">${en ? 'For a PDF file, choose “Save as PDF” in the print window.' : 'Για αρχείο PDF, επιλέξτε «Αποθήκευση ως PDF» στον εκτυπωτή.'}</p>`
  win.document.write(pdf ? pocketCardPrintHtml(card, en).replace('<body>', `<body>${hint}`) : pocketCardPrintHtml(card, en))
  win.document.close()
  win.focus()
  // The CSP blocks scripts in the new window, so the fitting runs from here.
  setTimeout(() => { fitPocketCardSides(win.document); win.print() }, 250)
  return true
}

// Each side: smaller text until it fits (down to 5.5pt); still too long, the side grows onto another side.
export function fitPocketCardSides(doc: Document) {
  doc.querySelectorAll<HTMLElement>('.fit').forEach(box => {
    let size = 9
    while (box.scrollHeight > box.clientHeight + 1 && size > 5.5) { size -= 0.25; box.style.fontSize = `${size}pt` }
    if (box.scrollHeight > box.clientHeight + 1) { (box.parentNode as HTMLElement).style.height = 'auto'; box.style.overflow = 'visible' }
  })
}
