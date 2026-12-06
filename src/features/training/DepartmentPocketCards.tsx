import { Contact } from 'lucide-react'
import { departmentPocketCardKeys, pocketCard, pocketText } from './pocketCards'

// The department's pocket cards on its home (owner, 06/12/2026): one short line under the announcements, each card a
// link to «Εκπαίδευση › Κάρτες τσέπης» opened on it. A line, not a card, so the home still fits one screen.
interface DepartmentPocketCardsProps { departments: readonly (string | null | undefined)[], language: string, canOpen: (to: string) => boolean, onOpen: (to: string, options?: { state?: unknown }) => void }
export function DepartmentPocketCards({ departments, language, canOpen, onOpen }: DepartmentPocketCardsProps) {
  const en = language === 'en'
  const keys = departmentPocketCardKeys(departments)
  if (!keys.length || !canOpen('/training')) return null
  return <div className="dephome-pocket-cards">
    <strong><Contact size={14} aria-hidden="true"/>{en ? 'Pocket cards' : 'Κάρτες τσέπης'}</strong>
    {keys.map(key => <button type="button" className="text-button" key={key} onClick={() => onOpen('/training', { state: { trainingView: 'cards', pocketCard: key } })}>{pocketText(pocketCard(key)?.title, en)}</button>)}
  </div>
}
