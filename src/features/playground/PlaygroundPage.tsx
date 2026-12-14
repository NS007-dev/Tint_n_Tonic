import { useMemo } from 'react'
import { Link } from 'react-router'
import { PageHeader } from '../../app/PageHeader'
import { EmptyState } from '../../components/EmptyState'
import { useStudioData } from '../../data/StudioDataProvider'
import { usePreferences } from '../../lib/preferences'
import { playgroundPool } from '../../lib/playground/pool'
import { DupeFinder } from './DupeFinder'
import { SkittleGenerator } from './SkittleGenerator'
import { PaletteExplorer } from './PaletteExplorer'
import { useUrlState } from './useUrlState'

const TOOLS = [
  { id: 'dupes', label: 'Dupe finder' },
  { id: 'skittles', label: 'Skittles & random' },
  { id: 'palettes', label: 'Palettes & moods' },
] as const
type ToolId = (typeof TOOLS)[number]['id']

/** /playground — discovery tools that start from a colour, a mood or chance and end at bottles you own. */
export function PlaygroundPage() {
  const { status, polishes } = useStudioData()
  const [prefs] = usePreferences()
  const { get, set } = useUrlState()
  const raw = get('tool')
  const tool: ToolId = TOOLS.some((t) => t.id === raw) ? (raw as ToolId) : 'dupes'
  const pool = useMemo(() => playgroundPool(polishes, prefs.showDemo), [polishes, prefs.showDemo])
  const hiddenSamples = useMemo(() => (prefs.showDemo ? 0 : polishes.filter((p) => p.isDemo).length), [polishes, prefs.showDemo])

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Rediscover your stash"
        title={
          <>
            Colour <span className="scribble italic">Playground</span>
          </>
        }
        subtitle="Find dupes, roll a skittle mani or borrow a mood. Colour matches are approximate: a bottle's colour on screen isn't exactly its colour on a nail."
      />

      <div className="grid grid-cols-3 gap-1 rounded-2xl bg-cream p-1 ring-1 ring-line sm:inline-flex sm:rounded-full" role="tablist" aria-label="Playground tools">
        {TOOLS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tool === t.id}
            onClick={() => set({ tool: t.id })}
            className={`min-w-0 rounded-xl px-2 py-2 text-xs leading-tight transition-colors sm:rounded-full sm:px-4 sm:text-sm sm:whitespace-nowrap ${tool === t.id ? 'bg-paper font-medium text-ink shadow-[var(--shadow-soft)]' : 'text-ink-soft hover:text-ink'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {status === 'loading' ? (
        <div className="skeleton h-72 rounded-3xl" aria-busy="true" aria-label="Loading your stash" />
      ) : pool.length === 0 ? (
        <div className="card">
          <EmptyState
            title="Your playground needs some polish"
            tones={['#F2CFD7', '#D9CBE9', '#F5E4A9']}
            action={
              <Link to="/stash" className="text-cherry underline underline-offset-4">
                Add polishes to My Stash
              </Link>
            }
          >
            {hiddenSamples
              ? `Every tool here works with your own bottles. You have none yet, and the ${hiddenSamples} sample shades are hidden (you can show them in Settings).`
              : 'Every tool here works with the bottles in your stash. Add a few to start playing.'}
          </EmptyState>
        </div>
      ) : (
        <div role="tabpanel" aria-label={TOOLS.find((t) => t.id === tool)!.label}>
          {tool === 'dupes' && <DupeFinder pool={pool} />}
          {tool === 'skittles' && <SkittleGenerator pool={pool} hiddenSamples={hiddenSamples} />}
          {tool === 'palettes' && <PaletteExplorer pool={pool} />}
        </div>
      )}
    </div>
  )
}
