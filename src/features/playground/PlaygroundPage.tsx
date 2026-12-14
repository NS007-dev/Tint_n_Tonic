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
  { id: 'dupes', label: 'Dupe finder', tone: '#FFB3CB', tilt: -1.5 },
  { id: 'skittles', label: 'Skittles & random', tone: '#FFE27A', tilt: 1 },
  { id: 'palettes', label: 'Palettes & moods', tone: '#BFE3A5', tilt: -0.5 },
] as const

/** "Colour" with every letter dipped in a different bottle. */
const LETTER_TONES = ['#D81E3A', '#7A5BD6', '#E0703B', '#2F8A5B', '#3A78C9', '#C2408A']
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
            {'Colour'.split('').map((ch, i) => (
              <span key={i} style={{ color: LETTER_TONES[i] }}>
                {ch}
              </span>
            ))}{' '}
            Playground
          </>
        }
        subtitle="Find dupes, roll a skittle mani or borrow a mood. Colour matches are approximate: a bottle's colour on screen isn't exactly its colour on a nail."
      />

      <div className="grid grid-cols-3 gap-2.5 sm:inline-grid sm:gap-4" role="tablist" aria-label="Playground tools">
        {TOOLS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tool === t.id}
            onClick={() => set({ tool: t.id })}
            className={`min-w-0 rounded-2xl border border-line-strong px-2 py-2.5 text-[0.95rem] leading-[1.05] font-bold text-[#1F1A2E] transition-[transform,box-shadow] duration-200 [font-stretch:80%] sm:px-5 sm:py-3 sm:text-[1.3rem] sm:whitespace-nowrap ${
              tool === t.id ? 'translate-y-px shadow-[var(--shadow-soft)]' : 'shadow-[var(--shadow-soft)] hover:-translate-y-0.5'
            }`}
            style={{ background: t.tone, rotate: tool === t.id ? '0deg' : `${t.tilt}deg` }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {status === 'loading' ? (
        <div className="skeleton h-72" aria-busy="true" aria-label="Loading your stash" />
      ) : pool.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-ink/50 bg-paper">
          <EmptyState
            title="Your playground needs some polish"
            tones={['#FFB3CB', '#C9B6F2', '#FFE27A']}
            action={
              <Link to="/stash" className="text-link">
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
