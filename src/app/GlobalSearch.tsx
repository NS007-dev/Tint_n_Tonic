import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { ArrowRight, Search } from 'lucide-react'
import { useStudioData } from '../data/StudioDataProvider'
import { FINISH_LABELS } from '../data/types'
import { NailSwatch } from '../components/NailSwatch'
import { matchesQuery } from '../features/stash/filtering'
import { usePreferences } from '../lib/preferences'

const MAX_RESULTS = 6

/**
 * Header search. Shows quick matches from the stash; Enter on "See all"
 * (or with nothing highlighted) opens My Stash filtered by the query.
 * Press "/" anywhere to focus it.
 */
export function GlobalSearch({ autoFocus, onDone }: { autoFocus?: boolean; onDone?: () => void }) {
  const { polishes } = useStudioData()
  const [prefs] = usePreferences()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const inputRef = useRef<HTMLInputElement>(null)
  const listId = useId()

  const results = useMemo(() => {
    if (!query.trim()) return []
    const pool = prefs.showDemo ? polishes : polishes.filter((p) => !p.isDemo)
    return pool.filter((p) => matchesQuery(p, query)).slice(0, MAX_RESULTS)
  }, [query, polishes, prefs.showDemo])

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus()
  }, [autoFocus])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (e.key === '/' && !e.metaKey && !e.ctrlKey && !/INPUT|TEXTAREA|SELECT/.test(t.tagName) && !t.isContentEditable) {
        e.preventDefault()
        inputRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const finish = (path: string) => {
    navigate(path)
    setQuery('')
    setOpen(false)
    setActive(-1)
    inputRef.current?.blur()
    onDone?.()
  }

  const seeAll = () => finish(`/stash?q=${encodeURIComponent(query.trim())}`)
  const optionCount = results.length + 1 // + "see all"

  return (
    <div className="relative w-full">
      <Search size={16} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-faint" />
      <input
        ref={inputRef}
        type="search"
        role="combobox"
        aria-expanded={open && !!query.trim()}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        aria-label="Search your stash"
        placeholder="Search shades, brands, finishes…"
        className="h-10 w-full rounded-2xl border border-ink/30 bg-paper pr-10 pl-10 text-sm text-ink placeholder:text-ink-faint focus:border-line-strong focus:shadow-[var(--shadow-soft)] focus:outline-none"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value)
          setOpen(true)
          setActive(-1)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => window.setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => {
          if (!query.trim()) return
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            setActive((a) => (a + 1) % optionCount)
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setActive((a) => (a <= 0 ? optionCount - 1 : a - 1))
          } else if (e.key === 'Enter') {
            e.preventDefault()
            if (active >= 0 && active < results.length) finish(`/stash/${results[active].id}`)
            else seeAll()
          } else if (e.key === 'Escape') {
            setOpen(false)
          }
        }}
      />
      <kbd className="pointer-events-none absolute top-1/2 right-3 hidden -translate-y-1/2 mono rounded-lg border border-ink/30 bg-cream px-1.5 text-[0.65rem] text-ink-soft lg:block">/</kbd>

      {open && query.trim() && (
        <ul
          id={listId}
          role="listbox"
          className="absolute inset-x-0 top-12 z-40 animate-fade-up overflow-hidden rounded-2xl border border-line-strong bg-paper p-1.5 shadow-[var(--shadow-lift)]"
        >
          {results.length === 0 && <li className="px-3 py-3 text-sm text-ink-soft">No shades match “{query.trim()}”.</li>}
          {results.map((p, i) => (
            <li
              key={p.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={active === i}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => finish(`/stash/${p.id}`)}
              onMouseEnter={() => setActive(i)}
              className={`flex cursor-pointer items-center gap-3 rounded-xl px-2.5 py-1.5 ${active === i ? 'bg-[var(--sec-soft)]' : ''}`}
            >
              <NailSwatch hex={p.hex} finish={p.finish} opacity={p.opacity} secondaryHex={p.secondaryHex} size={18} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-ink">{p.name}</span>
                <span className="block truncate text-xs text-ink-faint">
                  {p.brand || 'Unknown brand'} · {FINISH_LABELS[p.finish]}
                </span>
              </span>
            </li>
          ))}
          <li
            id={`${listId}-${results.length}`}
            role="option"
            aria-selected={active === results.length}
            onMouseDown={(e) => e.preventDefault()}
            onClick={seeAll}
            onMouseEnter={() => setActive(results.length)}
            className={`mt-1 flex cursor-pointer items-center justify-between rounded-xl border-t border-line px-3 py-2 text-sm text-cherry ${active === results.length ? 'bg-[var(--sec-soft)]' : ''}`}
          >
            See all results in My Stash <ArrowRight size={15} />
          </li>
        </ul>
      )}
    </div>
  )
}
