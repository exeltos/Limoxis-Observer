import { ChevronLeft,ChevronRight } from 'lucide-react'
import type { MouseEvent } from 'react'
import { useOptionalLanguage } from '../core/i18n/LanguageContext'
import './TabStripArrows.css'

// The arrows at the ends of a tab bar that scrolls sideways (tablets, phones): each fades the tabs it covers and
// scrolls the bar on a click or tap. The stylesheet shows one only while useTabStrip marks its edge as hiding more
// tabs. A tablist holds only tabs, so the arrows stay out of the accessibility tree and out of the Tab order: the
// keyboard reaches every tab itself and the focused tab scrolls into view.
export function TabStripArrows(){
  const en=(useOptionalLanguage()?.language??(typeof document!=='undefined'?document.documentElement.lang:'el'))==='en'
  const scroll=(event: MouseEvent<HTMLButtonElement>,direction: number)=>{
    const nav=event.currentTarget.closest<HTMLElement>('[role="tablist"]')
    nav?.scrollBy?.({left:direction*Math.max(160,nav.clientWidth*0.6),behavior:'smooth'})
  }
  const before=en?'Previous tabs':'Προηγούμενες καρτέλες',after=en?'More tabs':'Περισσότερες καρτέλες'
  return <span className="tab-strip-arrows" aria-hidden="true">
    <button type="button" className="tab-strip-arrow is-start" tabIndex={-1} title={before} aria-label={before} onClick={event=>scroll(event,-1)}><ChevronLeft aria-hidden="true"/></button>
    <button type="button" className="tab-strip-arrow is-end" tabIndex={-1} title={after} aria-label={after} onClick={event=>scroll(event,1)}><ChevronRight aria-hidden="true"/></button>
  </span>
}
