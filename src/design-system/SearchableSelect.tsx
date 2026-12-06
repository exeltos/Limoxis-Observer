import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { ChevronDown, X } from 'lucide-react'
import { FieldLabelText, FieldMessage } from './FormValidation'
import type { ValidatedFieldProps } from './types'
import './SearchableSelect.css'

const normalize = (value: unknown) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()

// A select the user can type into: the options narrow to those whose label,
// description or keywords contain the text (accents and case ignored). Follows the
// WAI-ARIA combobox pattern: Arrow keys move through the list, Enter picks,
// Escape closes and restores the current choice.
// options: [{ value, label, description?, keywords? }]
export interface SearchableOption<V extends string | number = string> {
  value: V
  label: string
  description?: ReactNode
  keywords?: string
  // A heading over the options that share it (the pocket cards by group); the list shows it once, above the first.
  section?: string
}

// An option as the list shows it: a recent one under its heading, the typed text as a new value.
type ListedOption<V extends string | number> = Omit<SearchableOption<V>, 'value'> & { value: V | string; group?: string; divider?: boolean; custom?: boolean }

// Each section's heading over its first option.
function withSections<V extends string | number>(list: Array<SearchableOption<V>>): Array<ListedOption<V>> {
  return list.map((option, index) => (option.section && option.section !== list[index - 1]?.section ? { ...option, group: option.section } : option))
}

export interface SearchableSelectProps<V extends string | number = string> extends ValidatedFieldProps {
  label?: string
  value?: V | string | null
  options?: Array<SearchableOption<V>>
  // the chosen value; '' when cleared, or the typed text where custom values are allowed
  onChange?: (value: V | string) => void
  placeholder?: string
  emptyLabel?: string
  clearLabel?: string
  className?: string
  recentValues?: Array<V | string>
  recentLabel?: string
  allowCustom?: boolean
  customLabel?: (text: string) => string
  hideLabel?: boolean
  disabled?: boolean
  limit?: number
}

export function SearchableSelect<V extends string | number = string>({
  label,
  value,
  options = [],
  onChange,
  placeholder = '',
  emptyLabel = '',
  clearLabel = '',
  className = '',
  recentValues = [],
  recentLabel = '',
  allowCustom = false,
  customLabel = text => `«${text}»`,
  hideLabel = false,
  disabled = false,
  required = false,
  error = '',
  hint = '',
  fieldKey,
  limit = 0,
}: SearchableSelectProps<V>) {
  const baseId = useId().replace(/:/g, '')
  const inputId = `${baseId}-input`,
    listId = `${baseId}-list`
  const selected: ListedOption<V> | null =
    options.find(option => String(option.value) === String(value)) ||
    (allowCustom && String(value ?? '').trim() ? { value: value as V | string, label: String(value) } : null)
  const [open, setOpen] = useState(false),
    [query, setQuery] = useState<string | null>(null),
    [activeIndex, setActiveIndex] = useState(-1)
  const listRef = useRef<HTMLUListElement>(null),
    controlRef = useRef<HTMLDivElement>(null),
    openOnPress = useRef(false)
  const [place, setPlace] = useState<CSSProperties | null>(null)
  const text = query ?? selected?.label ?? ''
  // limit: a long list (hundreds of employees) shows the first matches only; typing narrows it.
  const matches = useMemo(() => {
    const all = findMatches()
    return limit > 0 && all.length > limit ? all.slice(0, limit) : all
    function findMatches(): Array<ListedOption<V>> {
    const needle = normalize(query)
    if (!needle) {
      const recent = recentValues
        .map(item => options.find(option => String(option.value) === String(item)))
        .filter(Boolean)
        .slice(0, 5)
      if (!recent.length) return withSections(options)
      const recentSet = new Set(recent.map(option => String(option.value)))
      return [
        ...recent.map((option, index) => ({ ...option, group: index === 0 ? recentLabel : '' })),
        ...options
          .filter(option => !recentSet.has(String(option.value)))
          .map((option, index) => ({ ...option, divider: index === 0 })),
      ]
    }
    const found = withSections(options.filter(option =>
      normalize(
        `${option.label} ${option.description || ''} ${option.keywords || ''} ${option.value}`,
      ).includes(needle),
    ))
    const typed = String(query).trim()
    if (allowCustom && typed && !options.some(option => normalize(option.label) === needle))
      // Enter keeps the first library match; the typed text comes last.
      return [...found, { value: typed, label: customLabel(typed), custom: true, divider: found.length > 0 }]
    return found
    }
  }, [options, query, recentValues, recentLabel, allowCustom, customLabel, limit])
  const optionId = (index: number) => `${baseId}-option-${index}`

  // The list floats over the page (fixed) like MultiSelect's, so a scrolling
  // table or dialog never clips it; it opens upwards when there is no room
  // below and follows the field when something scrolls.
  useEffect(() => {
    if (!open) return undefined
    function measure() {
      const rect = controlRef.current?.getBoundingClientRect()
      if (!rect) return
      const width = Math.max(rect.width, 240)
      const below = window.innerHeight - rect.bottom
      const upward = below < 280 && rect.top > below
      const alignEnd = rect.left + width > window.innerWidth - 16
      setPlace({
        width,
        maxHeight: Math.min(260, (upward ? rect.top : below) - 12),
        ...(upward ? { top: 'auto', bottom: window.innerHeight - rect.top + 4 } : { top: rect.bottom + 4, bottom: 'auto' }),
        ...(alignEnd ? { left: 'auto', right: window.innerWidth - rect.right } : { left: rect.left, right: 'auto' }),
      })
    }
    measure()
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', measure, true)
    return () => {
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', measure, true)
    }
  }, [open])

  function close() {
    setOpen(false)
    setQuery(null)
    setActiveIndex(-1)
  }
  function choose(option: ListedOption<V>) {
    onChange?.(option.value)
    close()
  }
  function move(step: number) {
    if (!matches.length) return
    const next = open ? (activeIndex + step + matches.length) % matches.length : 0
    setOpen(true)
    setActiveIndex(next)
    listRef.current?.querySelector(`#${optionId(next)}`)?.scrollIntoView?.({ block: 'nearest' })
  }
  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      move(1)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      move(-1)
    } else if (event.key === 'Enter') {
      if (open && matches[activeIndex]) {
        event.preventDefault()
        choose(matches[activeIndex])
      }
    } else if (event.key === 'Escape') {
      if (open || query !== null) {
        event.preventDefault()
        event.stopPropagation()
        close()
      }
    }
  }

  return (
    <div
      className={`searchable-select ${className}`.trim()}
      data-field-key={fieldKey}
      data-invalid={error ? 'true' : undefined}
    >
      {!hideLabel && (
        <label htmlFor={inputId}>
          <span className="lo-field-label">
            <FieldLabelText label={label} required={required} />
          </span>
        </label>
      )}
      <div className="searchable-select-control" ref={controlRef}>
        <input
          id={inputId}
          type="text"
          role="combobox"
          aria-label={hideLabel ? label : undefined}
          aria-invalid={error ? true : undefined}
          aria-required={required || undefined}
          disabled={disabled}
          autoComplete="off"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listId}
          aria-activedescendant={open && activeIndex >= 0 ? optionId(activeIndex) : undefined}
          value={text}
          placeholder={placeholder}
          onChange={event => {
            setQuery(event.target.value)
            setOpen(true)
            setActiveIndex(event.target.value ? 0 : -1)
          }}
          // A form pointing at a missing field focuses it quietly (data-quiet-focus):
          // the list stays closed so the field's message stays in view.
          onFocus={event => {
            if (!event.target.dataset.quietFocus) setOpen(true)
          }}
          // Focus opens the list on the press itself, so whether it was already open
          // is read before that: a second click on an open field closes it.
          onMouseDown={() => {
            openOnPress.current = open
          }}
          onClick={() => {
            if (openOnPress.current) close()
            else setOpen(true)
            openOnPress.current = false
          }}
          onBlur={() => {
            // A typed name is kept on leaving the field: the library entry it
            // spells, or the text itself where custom values are allowed.
            const typed = String(query ?? '').trim()
            if (allowCustom && typed && typed !== String(value ?? '')) {
              const exact = options.find(option => normalize(option.label) === normalize(typed))
              onChange?.(exact ? exact.value : typed)
            } else if (allowCustom && query !== null && !typed && String(value ?? '') !== '') {
              // Text erased and the field left: the value is cleared.
              onChange?.('')
            }
            close()
          }}
          onKeyDown={onKeyDown}
        />
        {selected && clearLabel ? (
          <button
            type="button"
            className="searchable-select-clear"
            aria-label={clearLabel}
            title={clearLabel}
            onMouseDown={event => event.preventDefault()}
            onClick={() => {
              onChange?.('')
              close()
            }}
          >
            <X size={14} aria-hidden="true" />
          </button>
        ) : (
          <ChevronDown className="searchable-select-chevron" size={15} aria-hidden="true" />
        )}
      </div>
      <ul
        id={listId}
        ref={listRef}
        role="listbox"
        aria-label={label}
        className="searchable-select-list"
        hidden={!open}
        style={place ? { position: 'fixed', zIndex: 1200, margin: 0, ...place } : undefined}
      >
        {matches.map((option, index) => [
          option.group ? (
            <li key={`group-${option.value}`} className="searchable-select-group" role="presentation">
              {option.group}
            </li>
          ) : null,
          <li
            key={`${option.custom ? 'custom-' : ''}${option.value}`}
            id={optionId(index)}
            role="option"
            aria-selected={String(option.value) === String(value)}
            className={`searchable-select-option${index === activeIndex ? ' active' : ''}${option.divider ? ' divider' : ''}${option.custom ? ' custom' : ''}`}
            onMouseDown={event => event.preventDefault()}
            onMouseEnter={() => setActiveIndex(index)}
            onClick={() => choose(option)}
          >
            <span className="searchable-select-option-label">{option.label}</span>
            {option.description && (
              <small className="searchable-select-option-description">{option.description}</small>
            )}
          </li>,
        ])}
        {!matches.length && emptyLabel && (
          <li className="searchable-select-empty" role="presentation">
            {emptyLabel}
          </li>
        )}
      </ul>
      <FieldMessage error={error} hint={hint} />
    </div>
  )
}
