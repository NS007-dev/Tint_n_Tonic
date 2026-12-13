import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Search } from 'lucide-react'
import type { Polish } from '../../data/types'
import { FINISH_LABELS } from '../../data/types'
import { useStudioData } from '../../data/StudioDataProvider'
import { usePreferences } from '../../lib/preferences'
import { hueSortKey } from '../../lib/color'
import { Modal } from '../../components/Modal'
import { NailSwatch } from '../../components/NailSwatch'
import { EmptyState } from '../../components/EmptyState'
import { matchesQuery } from '../stash/filtering'

interface PolishPickerProps {
  open: boolean
  title: string
  description?: string
  onClose: () => void
  onPick: (polish: Polish) => void
}

/** Choose a polish from the stash: your own bottles first, labelled samples after (if shown). */
export function PolishPicker({ open, title, description, onClose, onPick }: PolishPickerProps) {
  const { polishes } = useStudioData()
  const [prefs] = usePreferences()
  const [query, setQuery] = useState('')

  const { own, samples } = useMemo(() => {
    const byHue = (a: Polish, b: Polish) => hueSortKey(a.hex) - hueSortKey(b.hex)
    const match = polishes.filter((p) => matchesQuery(p, query))
    return {
      own: match.filter((p) => !p.isDemo).sort(byHue),
      samples: prefs.showDemo ? match.filter((p) => p.isDemo).sort(byHue) : [],
    }
  }, [polishes, query, prefs.showDemo])

  const hasAny = polishes.some((p) => !p.isDemo || prefs.showDemo)

  const grid = (list: Polish[]) => (
    <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
      {list.map((p) => (
        <li key={p.id}>
          <button
            type="button"
            onClick={() => {
              onPick(p)
              setQuery('')
            }}
            className="group flex w-full flex-col items-center rounded-2xl px-1.5 pt-3 pb-2 text-center ring-1 ring-transparent transition-colors hover:bg-cream hover:ring-line focus-visible:ring-cherry"
          >
            <span className="transition-transform group-hover:-translate-y-0.5">
              <NailSwatch hex={p.hex} finish={p.finish} opacity={p.opacity} secondaryHex={p.secondaryHex} size={30} />
            </span>
            <span className="mt-1.5 line-clamp-2 text-[0.8rem] leading-tight text-ink">{p.name}</span>
            <span className="text-[0.68rem] text-ink-faint">{FINISH_LABELS[p.finish]}</span>
          </button>
        </li>
      ))}
    </ul>
  )

  return (
    <Modal open={open} onClose={onClose} title={title} description={description} size="lg">
      {!hasAny ? (
        <EmptyState title="Your stash is empty" action={<Link to="/stash" className="text-cherry underline underline-offset-4">Go to My Stash</Link>}>
          The Lab layers polishes you own. Add a bottle first.
        </EmptyState>
      ) : (
        <div className="space-y-5">
          <label className="relative block">
            <span className="sr-only">Search polishes</span>
            <Search size={16} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-faint" />
            <input type="search" className="field rounded-full pl-10" placeholder="Search by name, brand, finish, colour…" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <section aria-label="Your polishes">
            <p className="eyebrow mb-2">Your polishes</p>
            {own.length ? grid(own) : <p className="text-sm text-ink-soft">{query ? 'None of your polishes match.' : 'You haven’t added any polishes of your own yet.'}</p>}
          </section>
          {samples.length > 0 && (
            <section aria-label="Sample shades">
              <p className="eyebrow mb-1">Sample shades</p>
              <p className="mb-2 text-xs text-ink-faint">Bundled demo polishes, handy for experimenting. They’re not part of your own collection.</p>
              {grid(samples)}
            </section>
          )}
          {!own.length && !samples.length && query && <p className="text-sm text-ink-soft">Nothing matches “{query}”.</p>}
        </div>
      )}
    </Modal>
  )
}
