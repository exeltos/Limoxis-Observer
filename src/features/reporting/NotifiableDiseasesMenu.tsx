import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { Info, ListOrdered, Search, X } from 'lucide-react'
import { IconButton } from '../../design-system/IconButton'
import { useLanguage } from '../../core/i18n/LanguageContext'
import { matchesSearch } from '../../core/i18n/searchMatch'
import { EODY_CATALOGUE, EODY_DEADLINES, EODY_FOOTNOTES, EODY_SOURCE, deadlineGroupWords, eodyLabel } from './eodyCatalogue'
import './NotifiableDiseasesMenu.css'

const GAP = 6
const MARGIN = 8
// Below this width (phone) the list takes the whole width of the screen.
const PHONE = 640

// «Υποχρεωτικώς δηλούμενα»: the whole ΕΟΔΥ catalogue of notifiable diseases as a read-only reference,
// in three groups by deadline (immediately, within 24 hours, within a week), with the catalogue's own
// numbers and a search by name (accents and capitals ignored). Closes with Escape or a click elsewhere.
export function NotifiableDiseasesMenu({ className = '' }: { className?: string }) {
  const { t, language } = useLanguage()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [position, setPosition] = useState<{ top: number, left: number, width: number, maxHeight: number } | null>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const id = useId()
  const titleId = `${id}-title`

  const groups = useMemo(() => EODY_DEADLINES.map(deadline => ({
    deadline,
    title: deadlineGroupWords(deadline, language),
    entries: EODY_CATALOGUE.filter(entry => entry.deadline === deadline && matchesSearch(query, [eodyLabel(entry, language), entry.n])),
  })), [language, query])
  const found = groups.reduce((sum, group) => sum + group.entries.length, 0)

  const close = useCallback((focusTrigger = true) => {
    setOpen(false)
    setQuery('')
    if (focusTrigger) triggerRef.current?.focus()
  }, [])

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current
    if (!trigger) return
    const rect = trigger.getBoundingClientRect()
    const viewportWidth = window.innerWidth || document.documentElement.clientWidth
    const viewportHeight = window.innerHeight || document.documentElement.clientHeight
    const width = viewportWidth < PHONE ? viewportWidth - MARGIN * 2 : Math.min(920, viewportWidth - MARGIN * 2)
    const left = Math.max(MARGIN, Math.min(rect.left, viewportWidth - width - MARGIN))
    // Opens upwards only when there is clearly more room above the button than below it.
    const below = viewportHeight - rect.bottom - GAP - MARGIN
    const above = rect.top - GAP - MARGIN
    const up = below < 320 && above > below
    // Too little room on either side (a button low on the screen): the list takes the screen's height, over the button.
    const tall = Math.max(above, below) < 520
    const maxHeight = tall ? viewportHeight - MARGIN * 2 : up ? above : below
    const height = Math.min(maxHeight, popoverRef.current?.offsetHeight || maxHeight)
    const top = tall ? MARGIN : up ? Math.max(MARGIN, rect.top - GAP - height) : rect.bottom + GAP
    setPosition(current => current && current.top === top && current.left === left && current.width === width && current.maxHeight === maxHeight ? current : { top, left, width, maxHeight })
  }, [])

  useLayoutEffect(() => { if (open) updatePosition() }, [open, updatePosition, found])
  const positioned = Boolean(position)
  // The search takes the focus when the list opens, so typing narrows it at once.
  useEffect(() => { if (open && positioned) searchRef.current?.focus() }, [open, positioned])
  useEffect(() => { if (!open) setPosition(null) }, [open])

  useEffect(() => {
    if (!open) return undefined
    function onPointer(event: MouseEvent) {
      const target = event.target as Node
      if (triggerRef.current?.contains(target) || popoverRef.current?.contains(target)) return
      close(false)
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape' && !event.defaultPrevented) close()
    }
    function onViewport() { updatePosition() }
    document.addEventListener('mousedown', onPointer)
    document.addEventListener('keydown', onKey)
    window.addEventListener('resize', onViewport)
    window.addEventListener('scroll', onViewport, true)
    return () => {
      document.removeEventListener('mousedown', onPointer)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', onViewport)
      window.removeEventListener('scroll', onViewport, true)
    }
  }, [open, close, updatePosition])

  // Escape closes the list only (not a window it sits in): the key stops here.
  const onEscape = (event: ReactKeyboardEvent) => {
    if (event.key !== 'Escape' || !open) return
    event.preventDefault()
    event.stopPropagation()
    close()
  }

  const source = language === 'en' ? EODY_SOURCE.replace(/^ΕΟΔΥ/, 'EODY') : EODY_SOURCE
  const popover = open ? (
    <div ref={popoverRef} id={`${id}-list`} className="notifiable-diseases-popover" role="dialog" aria-labelledby={titleId} onKeyDown={onEscape}
      style={position ? { top: position.top, left: position.left, width: position.width, maxHeight: position.maxHeight } : { visibility: 'hidden' }}>
      <header className="notifiable-diseases-head">
        <strong id={titleId}>{t('eodyList.title')}</strong>
        <label className="notifiable-diseases-search">
          <Search size={14} aria-hidden="true" />
          <input ref={searchRef} type="search" value={query} placeholder={t('eodyList.search')} aria-label={t('eodyList.search')} onChange={event => setQuery(event.target.value)} />
        </label>
        <IconButton size="sm" label={t('eodyList.close')} onClick={() => close()}><X size={16} aria-hidden="true" /></IconButton>
      </header>
      <div className="notifiable-diseases-body">
        {found === 0 ? <p className="notifiable-diseases-empty">{t('eodyList.noMatch')}</p> : groups.filter(group => group.entries.length > 0).map(group => (
          <section key={group.deadline} className={`notifiable-diseases-group notifiable-diseases-${group.deadline === '24h' ? 'day' : group.deadline}`} aria-labelledby={`${id}-${group.deadline}`}>
            <h4 id={`${id}-${group.deadline}`}>{group.title} <span>({group.entries.length})</span></h4>
            <ul aria-labelledby={`${id}-${group.deadline}`}>
              {group.entries.map(entry => {
                const notes = entry.notes.map(key => EODY_FOOTNOTES[key][language === 'en' ? 'en' : 'el']).join(' ')
                return (
                  <li key={entry.id} title={notes || undefined}>
                    <span className="notifiable-diseases-number">{entry.n}</span>
                    <span>{eodyLabel(entry, language)}{notes && <Info size={12} aria-hidden="true" />}</span>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>
      <footer className="notifiable-diseases-foot">
        <span>{EODY_FOOTNOTES.biothreat[language === 'en' ? 'en' : 'el']}</span>
        <span>{t('eodyList.source')}: {source}</span>
      </footer>
    </div>
  ) : null

  return (
    <>
      <button ref={triggerRef} type="button" className={`button button-secondary notifiable-diseases-trigger ${className}`.trim()} aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? `${id}-list` : undefined}
        onKeyDown={onEscape} onClick={event => { event.stopPropagation(); if (open) close(false); else setOpen(true) }}>
        <ListOrdered size={14} aria-hidden="true" />
        <span>{t('eodyList.button')}</span>
      </button>
      {popover && createPortal(popover, document.body)}
    </>
  )
}
