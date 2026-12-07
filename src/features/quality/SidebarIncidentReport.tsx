import { TriangleAlert } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import './sidebarIncidentReport.css'

// «Αναφορά συμβάντος» at the foot of the menu, on every screen and for every role that may report (owner 02/12/2026:
// «κουμπί για την κάθε οθόνη αλλά με μια διαφορετικότητα»): its own warm colour, so it never reads as a menu entry. It opens
// «Συμβάντα», where the user picks a named or an anonymous report and follows their own reports.
export function SidebarIncidentReport({ label, onOpen }: { label: string, onOpen?: () => void }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const active = pathname === '/quality/my-reports' || pathname === '/quality/report'
  return <button type="button" className={`sidebar-incident-report${active ? ' active' : ''}`} aria-current={active ? 'page' : undefined} title={label}
    onClick={() => { onOpen?.(); navigate('/quality/my-reports') }}>
    <TriangleAlert size={17} aria-hidden="true" /><span className="sidebar-incident-report-label">{label}</span>
  </button>
}
