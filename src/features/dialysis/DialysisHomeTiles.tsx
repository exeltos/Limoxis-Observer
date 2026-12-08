import { useEffect, useState } from 'react'
import { useTenant } from '../../core/tenant/TenantContext'
import { hospitalToday } from '../../core/dates/hospitalDate'
import { PeriodTiles, type PeriodTile } from '../dashboard/homePeriodTiles'
import { dayCounts, dayRows } from './dialysisModel'
import { loadDialysisState } from './dialysisService'

// «Το τμήμα μου» μιας μονάδας αιμοκάθαρσης (ιδιοκτήτης, 08/12/2026): στη θέση των νούμερων της νοσηλείας, η αιμοκάθαρση
// της ημέρας: συνεδρίες, με καθετήρα, συμβάντα προς έλεγχο, απουσίες. Τα ίδια νούμερα με την καρτέλα «Σήμερα»· κάθε
// πλακίδιο ανοίγει την Αιμοκάθαρση.
export function DialysisHomeTiles({ language, canOpen, onOpen }: { language: string, canOpen: (to: string) => boolean, onOpen: (to: string) => void }) {
  const en = language === 'en'
  const { tenant } = useTenant()
  const [counts, setCounts] = useState<ReturnType<typeof dayCounts> | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let active = true
    // Another hospital: no figures of the previous one while the new ones load.
    setCounts(null); setFailed(false)
    loadDialysisState(tenant?.id).then(state => { if (active) setCounts(dayCounts(state, dayRows(state, hospitalToday()))) }).catch(() => { if (active) setFailed(true) })
    return () => { active = false }
  }, [tenant?.id])
  const value = (count?: number) => failed ? '—' : String(count ?? 0)
  const tile = (key: string, label: string, count: number | undefined, detail: string, tone: PeriodTile['tone'] = null): PeriodTile => ({ key, label, value: value(count), detail, tone: count ? tone : null, to: '/dialysis', change: null })
  const tiles = [
    tile('sessions', en ? 'Sessions today' : 'Συνεδρίες σήμερα', counts?.sessions, en ? 'by the programme' : 'κατά το πρόγραμμα'),
    tile('catheters', en ? 'With a catheter' : 'Με καθετήρα', counts?.catheters, en ? 'of today\'s sessions' : 'από τις σημερινές συνεδρίες', 'warning'),
    tile('suggested', en ? 'Events to review' : 'Συμβάντα προς έλεγχο', counts?.suggested, en ? 'suggested from results' : 'προτάσεις από αποτελέσματα', 'danger'),
    tile('missed', en ? 'Absent' : 'Απουσίες', counts?.missed, en ? 'today' : 'σήμερα'),
  ]
  return <PeriodTiles tiles={tiles} loading={!counts && !failed} comparing={false} language={language} compareText="" canOpen={canOpen} onOpen={onOpen}/>
}
