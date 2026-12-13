import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Heart, Plus, Search, SlidersHorizontal, X } from 'lucide-react'
import { useStudioData } from '../../data/StudioDataProvider'
import { FINISHES, FINISH_LABELS, type Finish } from '../../data/types'
import { COLOR_FAMILIES, type ColorFamily } from '../../lib/color'
import { STASH_SORTS, usePreferences, type StashSort } from '../../lib/preferences'
import { Button } from '../../components/Button'
import { EmptyState } from '../../components/EmptyState'
import { PageHeader } from '../../app/PageHeader'
import { PolishCard } from './PolishCard'
import { usePolishEditor } from './PolishEditorProvider'
import { activeFilterCount, filterAndSortPolishes, SORT_LABELS, type StashSource } from './filtering'

const list = <T extends string>(raw: string | null, allowed: readonly T[]): T[] =>
  (raw ?? '').split(',').filter((x): x is T => (allowed as readonly string[]).includes(x))

export function StashPage() {
  const { polishes, status, toggleFavourite } = useStudioData()
  const { openNew } = usePolishEditor()
  const [prefs, setPrefs] = usePreferences()
  const [params, setParams] = useSearchParams()
  const [showFilters, setShowFilters] = useState(false)

  const filters = {
    query: params.get('q') ?? '',
    finishes: list<Finish>(params.get('finish'), FINISHES),
    families: list<ColorFamily>(
      params.get('family'),
      COLOR_FAMILIES.map((f) => f.id),
    ),
    favouritesOnly: params.get('fav') === '1',
    source: (['mine', 'demo'].includes(params.get('source') ?? '') ? params.get('source') : 'all') as StashSource,
    sort: prefs.stashSort,
  }

  const update = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v)
      else next.delete(k)
    }
    setParams(next, { replace: true })
  }

  const toggleIn = <T extends string>(key: string, current: T[], value: T) => {
    const next = current.includes(value) ? current.filter((x) => x !== value) : [...current, value]
    update({ [key]: next.join(',') || null })
  }

  // When "show samples" is off in Settings, hide demo shades unless explicitly asked for.
  const visiblePool = useMemo(
    () => (prefs.showDemo || filters.source === 'demo' ? polishes : polishes.filter((p) => !p.isDemo)),
    [polishes, prefs.showDemo, filters.source],
  )
  const results = filterAndSortPolishes(visiblePool, filters)

  const ownCount = polishes.filter((p) => !p.isDemo).length
  const demoCount = polishes.length - ownCount
  const filterCount = activeFilterCount(filters)
  const anyFilter = filterCount > 0 || filters.query.length > 0

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Collection"
        title="My Stash"
        subtitle={
          ownCount === 0
            ? 'Every bottle you own, catalogued. Start by adding your first one.'
            : `${ownCount} bottle${ownCount === 1 ? '' : 's'} of your own${demoCount && prefs.showDemo ? ` · ${demoCount} sample shades` : ''}`
        }
        actions={
          <Button onClick={openNew}>
            <Plus size={17} /> Add polish
          </Button>
        }
      />

      <div className="card space-y-4 p-3 sm:p-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <label className="relative flex-1">
            <span className="sr-only">Search your stash</span>
            <Search size={17} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-faint" />
            <input
              type="search"
              className="field rounded-full pl-10"
              placeholder="Search by name, brand, finish, colour, notes…"
              value={filters.query}
              onChange={(e) => update({ q: e.target.value || null })}
            />
          </label>
          <div className="flex gap-2">
            <label className="relative flex-1 sm:flex-none">
              <span className="sr-only">Sort</span>
              <select
                className="field cursor-pointer appearance-none rounded-full pr-9"
                value={prefs.stashSort}
                onChange={(e) => setPrefs({ stashSort: e.target.value as StashSort })}
              >
                {STASH_SORTS.map((s) => (
                  <option key={s} value={s}>
                    {SORT_LABELS[s]}
                  </option>
                ))}
              </select>
              <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-xs text-ink-faint">▾</span>
            </label>
            <Button variant="secondary" onClick={() => setShowFilters((s) => !s)} aria-expanded={showFilters} aria-controls="stash-filters">
              <SlidersHorizontal size={16} /> Filters
              {filterCount > 0 && (
                <span className="ml-0.5 inline-flex size-5 items-center justify-center rounded-full bg-cherry text-[0.7rem] text-cream">{filterCount}</span>
              )}
            </Button>
          </div>
        </div>

        {showFilters && (
          <div id="stash-filters" className="grid animate-fade-up gap-4 border-t border-line pt-4 lg:grid-cols-[auto_1fr]">
            <div className="space-y-3">
              <div>
                <p className="eyebrow mb-2">Show</p>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ['all', 'Everything'],
                      ['mine', 'My bottles'],
                      ['demo', 'Samples'],
                    ] as const
                  ).map(([v, label]) => (
                    <button key={v} type="button" className="chip" aria-pressed={filters.source === v} onClick={() => update({ source: v === 'all' ? null : v })}>
                      {label}
                    </button>
                  ))}
                  <button type="button" className="chip" aria-pressed={filters.favouritesOnly} onClick={() => update({ fav: filters.favouritesOnly ? null : '1' })}>
                    <Heart size={14} fill={filters.favouritesOnly ? 'currentColor' : 'none'} /> Favourites
                  </button>
                </div>
              </div>
              <div>
                <p className="eyebrow mb-2">Colour</p>
                <div className="flex flex-wrap gap-2">
                  {COLOR_FAMILIES.map((f) => {
                    const on = filters.families.includes(f.id)
                    return (
                      <button
                        key={f.id}
                        type="button"
                        title={f.label}
                        aria-label={f.label}
                        aria-pressed={on}
                        onClick={() => toggleIn('family', filters.families, f.id)}
                        className={`size-8 rounded-full shadow-[inset_0_0_0_1px_rgb(0_0_0/0.12)] transition-transform hover:scale-110 ${on ? 'ring-2 ring-cherry ring-offset-2 ring-offset-paper' : ''}`}
                        style={{ background: f.sample }}
                      />
                    )
                  })}
                </div>
              </div>
            </div>
            <div>
              <p className="eyebrow mb-2">Finish</p>
              <div className="flex flex-wrap gap-1.5">
                {FINISHES.map((f) => (
                  <button key={f} type="button" className="chip" aria-pressed={filters.finishes.includes(f)} onClick={() => toggleIn('finish', filters.finishes, f)}>
                    {FINISH_LABELS[f]}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {anyFilter && (
          <div className="flex flex-wrap items-center gap-2 text-sm text-ink-soft">
            <span>
              {results.length} {results.length === 1 ? 'shade' : 'shades'} found
            </span>
            <button
              type="button"
              className="inline-flex items-center gap-1 text-cherry underline-offset-2 hover:underline"
              onClick={() => setParams(new URLSearchParams(), { replace: true })}
            >
              <X size={14} /> Clear all
            </button>
          </div>
        )}
      </div>

      {status === 'loading' ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 xl:grid-cols-6">
          {Array.from({ length: 12 }, (_, i) => (
            <div key={i} className="skeleton h-52" />
          ))}
        </div>
      ) : results.length > 0 ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 xl:grid-cols-6" aria-label="Polishes">
          {results.map((p) => (
            <li key={p.id}>
              <PolishCard polish={p} onToggleFavourite={(id) => void toggleFavourite(id)} />
            </li>
          ))}
        </ul>
      ) : visiblePool.length === 0 ? (
        <div className="card">
          <EmptyState
            title="Your stash is waiting"
            action={
              <Button onClick={openNew}>
                <Plus size={17} /> Add your first polish
              </Button>
            }
          >
            Add a bottle with a photo, hex colour and finish. It will live here, saved in this browser.
          </EmptyState>
        </div>
      ) : (
        <div className="card">
          <EmptyState
            title="Nothing matches"
            tones={['#D9CBE9', '#F3C7B5', '#EBC4D2']}
            action={
              <Button variant="secondary" onClick={() => setParams(new URLSearchParams(), { replace: true })}>
                Clear search & filters
              </Button>
            }
          >
            No shades fit those filters. Try fewer finishes or a broader search.
          </EmptyState>
        </div>
      )}
    </div>
  )
}
