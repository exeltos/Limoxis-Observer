import { useEffect,useRef,type RefObject } from 'react'

// Scrolls the bar so that its active tab is in view, clear of the arrow over each edge.
function revealActive(nav: HTMLElement){
  const tab=nav.querySelector('[aria-selected="true"]')
  if(!tab||nav.scrollWidth<=nav.clientWidth)return
  const box=nav.getBoundingClientRect(),own=tab.getBoundingClientRect(),edge=44
  if(own.left<box.left+edge)nav.scrollLeft-=box.left+edge-own.left
  else if(own.right>box.right-edge)nav.scrollLeft+=own.right-box.right+edge
}

// A tab bar that is one sideways-scrolling line (tablets, phones): keeps the active tab in view and
// marks the edges that hide more tabs (tab-strip-more-start / tab-strip-more-end), where the stylesheet shows
// the fading arrows of TabStripArrows (--tab-strip-scroll keeps them at the bar's edges while it scrolls).
export function useTabStrip(activeKey: unknown): RefObject<HTMLElement>{
  const ref=useRef<HTMLElement>(null)
  useEffect(()=>{
    const nav=ref.current
    if(!nav)return undefined
    const mark=()=>{const end=nav.scrollWidth-nav.clientWidth;nav.classList.toggle('tab-strip-more-start',end>1&&nav.scrollLeft>1);nav.classList.toggle('tab-strip-more-end',end>1&&nav.scrollLeft<end-1);nav.style.setProperty('--tab-strip-scroll',`${nav.scrollLeft}px`)}
    mark()
    nav.addEventListener('scroll',mark,{passive:true})
    const observer=typeof ResizeObserver==='function'?new ResizeObserver(mark):null
    observer?.observe(nav)
    // Labels and counts that arrive later widen the tabs without resizing the bar (and can push the active tab out of view).
    const changes=typeof MutationObserver==='function'?new MutationObserver(()=>{revealActive(nav);mark()}):null
    changes?.observe(nav,{childList:true,subtree:true,characterData:true})
    return()=>{nav.removeEventListener('scroll',mark);observer?.disconnect();changes?.disconnect()}
  },[])
  useEffect(()=>{if(ref.current)revealActive(ref.current)},[activeKey])
  return ref
}
