// Record codes as the Greek screens show them (owner, 13/12/2026): the stored code stays as it is (SUP-006, QO-2026-01,
// SRV-2026-04, COM-002) and English shows it unchanged; Greek shows a Greek prefix. Search matches both forms.
const GREEK_PREFIXES: Array<[string, string]> = [['SUP-', 'ΠΡΜ-'], ['QO-', 'ΣΤΧ-'], ['SRV-', 'ΕΡΩ-'], ['COM-', 'ΕΠΙ-'], ['DM-', 'ΣΥΝ-'], ['MR-', 'ΑΝΔ-']]

export function localCode(code: string | null | undefined, language: string) {
  const text = String(code || '')
  if (language === 'en') return text
  const match = GREEK_PREFIXES.find(([prefix]) => text.startsWith(prefix))
  return match ? match[1] + text.slice(match[0].length) : text
}
