import { useEffect, useMemo, useRef } from 'react'
import { Link } from 'react-router'
import { Sparkles } from 'lucide-react'
import { Button } from '../../components/Button'
import { NailSwatch } from '../../components/NailSwatch'
import type { Polish } from '../../data/types'
import { matchPaletteToStash } from '../../data/palettes'
import { MOODS, MOOD_LABELS, SEASONS, SEASON_LABELS, filterPalettes, isMood, isSeason, playgroundPalettes, surprisePalette, type PlaygroundPalette } from '../../data/playgroundPalettes'
import { describeDistance } from '../../lib/color'
import { tierFor } from '../../lib/playground/dupes'
import { newSeed } from '../../lib/playground/generators'
import { DemoBadge } from '../stash/DemoBadge'
import { useUrlState } from './useUrlState'

/** Seasonal and mood palettes, each matched to the closest bottles in the stash. URL: season, mood, palette. */
export function PaletteExplorer({ pool }: { pool: Polish[] }) {
  const { get, set } = useUrlState()
  const seasonRaw = get('season')
  const moodRaw = get('mood')
  const season = isSeason(seasonRaw) ? seasonRaw : null
  const mood = isMood(moodRaw) ? moodRaw : null
  const chosenId = get('palette')
  const all = useMemo(() => playgroundPalettes(), [])
  const list = filterPalettes(all, { season, mood })
  const chosen = chosenId ? all.find((p) => p.id === chosenId) : undefined
  // the surprise pick is shown first, even if the filters would hide it
  const ordered = chosen ? [chosen, ...list.filter((p) => p.id !== chosen.id)] : list

  const surprise = () => {
    const p = surprisePalette(list.length ? list : all, newSeed(), chosenId)
    if (p) set({ palette: p.id })
  }

  return (
    <div className="space-y-5">
      <div className="card space-y-3 p-4 sm:p-5">
        <FilterRow label="Season" options={SEASONS.map((s) => ({ id: s, label: SEASON_LABELS[s] }))} value={season} onChange={(v) => set({ season: v, palette: null }, { replace: true })} />
        <FilterRow label="Mood" options={MOODS.map((m) => ({ id: m, label: MOOD_LABELS[m] }))} value={mood} onChange={(v) => set({ mood: v, palette: null }, { replace: true })} />
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Button onClick={surprise}>
            <Sparkles size={16} /> Surprise me
          </Button>
          <span className="text-xs text-ink-faint">
            {list.length} palette{list.length === 1 ? '' : 's'}
            {season || mood ? ' match' : ''} · matches to your stash are approximate (ΔE)
          </span>
        </div>
      </div>

      {ordered.length === 0 ? (
        <div className="card p-6 text-sm text-ink-soft">No palette has that combination yet. Try another season or mood.</div>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2" aria-label="Palettes">
          {ordered.map((p) => (
            <li key={p.id} className="min-w-0">
              <PaletteCard palette={p} pool={pool} highlighted={p.id === chosen?.id} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function FilterRow({ label, options, value, onChange }: { label: string; options: { id: string; label: string }[]; value: string | null; onChange: (v: string | null) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={label}>
      <span className="w-16 shrink-0 text-xs font-medium text-ink-soft">{label}</span>
      <button type="button" className="chip" aria-pressed={!value} onClick={() => onChange(null)}>
        Any
      </button>
      {options.map((o) => (
        <button key={o.id} type="button" className="chip" aria-pressed={value === o.id} onClick={() => onChange(value === o.id ? null : o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

function PaletteCard({ palette, pool, highlighted }: { palette: PlaygroundPalette; pool: Polish[]; highlighted: boolean }) {
  const matches = useMemo(() => matchPaletteToStash(palette, pool), [palette, pool])
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    if (highlighted) ref.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })
  }, [highlighted])
  return (
    <article ref={ref} className={`card h-full overflow-hidden ${highlighted ? 'ring-2 ring-cherry' : ''}`} data-testid="palette-card" data-palette={palette.id}>
      <div className="flex h-14" aria-hidden>
        {palette.colors.map((c, i) => (
          <span key={`${c}${i}`} className="flex-1" style={{ background: c }} />
        ))}
      </div>
      <div className="p-4 sm:p-5">
        {highlighted && <p className="eyebrow text-cherry">Your surprise palette</p>}
        <h3 className="font-serif text-xl text-ink">{palette.name}</h3>
        <p className="mt-0.5 font-serif text-sm text-ink-soft italic">{palette.mood}</p>
        <p className="mt-1.5 flex flex-wrap gap-1 text-[0.68rem] text-ink-faint">
          {palette.season && <span className="rounded-full bg-cream px-2 py-0.5 ring-1 ring-line">{SEASON_LABELS[palette.season]}</span>}
          {palette.moods.map((m) => (
            <span key={m} className="rounded-full bg-cream px-2 py-0.5 ring-1 ring-line">
              {MOOD_LABELS[m]}
            </span>
          ))}
        </p>
        <p className="mt-3 mb-1.5 text-xs text-ink-faint">Closest bottles you have</p>
        <ul className="grid grid-cols-5 gap-1">
          {matches.map(({ hex, match }, i) => {
            const tier = match ? tierFor(match.dE, null) : null
            return (
              <li key={`${hex}${i}`} className="flex min-w-0 flex-col items-center text-center">
                <span className="mb-1 h-1.5 w-7 rounded-full ring-1 ring-black/5" style={{ background: hex }} aria-hidden />
                {match && tier ? (
                  <Link to={`/stash/${match.polish.id}`} className="group flex min-w-0 flex-col items-center" title={`${match.polish.name}: ${describeDistance(match.dE).toLowerCase()} to ${hex} (ΔE ${match.dE.toFixed(1)})`}>
                    <NailSwatch hex={match.polish.hex} finish={match.polish.finish} opacity={match.polish.opacity} secondaryHex={match.polish.secondaryHex} size={26} />
                    <span className="mt-0.5 line-clamp-2 w-full text-[0.65rem] leading-tight text-ink-soft">{match.polish.name}</span>
                    <span className={`text-[0.6rem] ${tier === 'approximate' ? 'text-ink-faint' : 'text-[#2f5a2b]'}`}>{tier === 'approximate' ? 'approx.' : 'close'}</span>
                    {match.polish.isDemo && <DemoBadge className="mt-0.5 !px-1 !text-[0.5rem]" />}
                  </Link>
                ) : (
                  <span className="mt-1 text-[0.62rem] leading-tight text-ink-faint">Nothing close</span>
                )}
              </li>
            )
          })}
        </ul>
      </div>
    </article>
  )
}
