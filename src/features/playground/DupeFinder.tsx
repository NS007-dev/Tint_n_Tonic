import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ImagePlus, Layers, Palette as PaletteIcon, Pipette } from 'lucide-react'
import { ColorField } from '../../components/ColorField'
import { ImageColorPicker } from '../../components/ImageColorPicker'
import { NailCanvas } from '../../components/NailCanvas'
import { NailSwatch } from '../../components/NailSwatch'
import { useStudioData } from '../../data/StudioDataProvider'
import { FINISH_LABELS, type Polish } from '../../data/types'
import { describeDistance, normalizeHex } from '../../lib/color'
import { resolveLayers } from '../../lib/layering/compose'
import { CLOSE_DE, MAX_DE, findDupes, type DupeTarget, type LayeredMatch, type SingleMatch } from '../../lib/playground/dupes'
import { PolishPicker } from '../lab/PolishPicker'
import { DemoBadge } from '../stash/DemoBadge'
import { PolishLine } from './PolishLine'
import { useUrlState } from './useUrlState'

type Source = 'colour' | 'photo' | 'polish'
const SOURCES: { id: Source; label: string; icon: typeof Pipette }[] = [
  { id: 'colour', label: 'A colour', icon: PaletteIcon },
  { id: 'photo', label: 'From a photo', icon: ImagePlus },
  { id: 'polish', label: 'One of my polishes', icon: Pipette },
]

const dELabel = (dE: number) => `${describeDistance(dE)} · ΔE ${dE.toFixed(1)}`

/** Dupe finder: target colour → closest bottles, then simulated two-layer stacks. URL: src, hex, polish. */
export function DupeFinder({ pool }: { pool: Polish[] }) {
  const { get, set } = useUrlState()
  const { getPolish } = useStudioData()
  const source: Source = (['colour', 'photo', 'polish'] as const).find((s) => s === get('src')) ?? 'colour'
  const hex = normalizeHex(get('hex') ?? '')
  const polishId = get('polish')
  const targetPolish = polishId ? getPolish(polishId) : undefined
  const targetUsable = targetPolish && pool.some((p) => p.id === targetPolish.id)
  const [picking, setPicking] = useState(false)

  // a photo chosen for sampling stays in memory only (never stored)
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  useEffect(() => () => void (photoUrl && URL.revokeObjectURL(photoUrl)), [photoUrl])

  const target: (DupeTarget & { label: string; polish?: Polish }) | null =
    source === 'polish'
      ? targetPolish && targetUsable
        ? { hex: targetPolish.hex, finish: targetPolish.finish, excludeId: targetPolish.id, label: targetPolish.name, polish: targetPolish }
        : null
      : hex
        ? { hex, label: hex }
        : null

  // recompute only when the target or the pool really changes (the target object is rebuilt every render)
  const targetKey = target ? `${target.hex}|${target.finish ?? ''}|${target.excludeId ?? ''}` : ''
  const result = useMemo(() => {
    if (!targetKey) return null
    const [h, finish, excludeId] = targetKey.split('|')
    return findDupes({ hex: h, finish: (finish || undefined) as DupeTarget['finish'], excludeId: excludeId || undefined }, pool)
  }, [targetKey, pool])
  const groups = result && {
    close: result.singles.filter((m) => m.tier === 'close'),
    otherFinish: result.singles.filter((m) => m.tier === 'close-other-finish'),
    approximate: result.singles.filter((m) => m.tier === 'approximate'),
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-start">
      {/* ---- target ---- */}
      <section className="card min-w-0 space-y-4 p-5 sm:p-6" aria-labelledby="dupe-target">
        <h2 id="dupe-target" className="font-serif text-2xl text-ink">
          What are you trying to match?
        </h2>
        <div className="grid grid-cols-3 gap-1 rounded-2xl bg-cream p-1 ring-1 ring-line" role="radiogroup" aria-label="Match from">
          {SOURCES.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={source === id}
              onClick={() => set({ src: id }, { replace: true })}
              className={`flex min-w-0 flex-col items-center gap-1 rounded-xl px-1.5 py-2 text-center text-xs leading-tight transition-colors sm:text-sm ${source === id ? 'bg-paper font-medium text-ink shadow-[var(--shadow-soft)]' : 'text-ink-soft hover:text-ink'}`}
            >
              <Icon size={16} aria-hidden />
              {label}
            </button>
          ))}
        </div>

        {source === 'colour' && <ColorField label="Target colour" value={hex ?? '#B04A6A'} onChange={(h) => set({ hex: h }, { replace: true })} hint="Type a hex code or use the colour picker." />}

        {source === 'photo' && (
          <div className="space-y-2">
            {photoUrl ? (
              <>
                <ImageColorPicker src={photoUrl} alt="Your photo" onPick={(h) => set({ hex: h }, { replace: true })} />
                <p className="text-xs text-ink-faint">Tap the colour you want to match. The photo stays on this device and isn't saved. Lighting changes colours, so treat matches as a starting point.</p>
              </>
            ) : (
              <p className="text-sm text-ink-soft">Choose a photo (a nail, a dress, a sunset…), then tap the colour you want.</p>
            )}
            <button type="button" className="chip" onClick={() => fileRef.current?.click()}>
              <ImagePlus size={15} /> {photoUrl ? 'Choose another photo' : 'Choose a photo'}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="sr-only"
              tabIndex={-1}
              aria-label="Choose a photo to sample"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) setPhotoUrl(URL.createObjectURL(f))
                e.target.value = ''
              }}
            />
          </div>
        )}

        {source === 'polish' && (
          <div className="space-y-2">
            {targetPolish && targetUsable ? <PolishLine polish={targetPolish} size={30} /> : <p className="text-sm text-ink-soft">{polishId && !targetUsable ? 'That polish is no longer available here.' : 'Find dupes for a bottle you already own.'}</p>}
            <button type="button" className="chip" onClick={() => setPicking(true)}>
              <Pipette size={15} /> {targetPolish ? 'Choose a different polish' : 'Choose a polish'}
            </button>
          </div>
        )}

        {target && (
          <div className="flex items-center gap-3 rounded-2xl bg-cream px-3 py-2.5 ring-1 ring-line" data-testid="dupe-target-summary">
            <NailSwatch hex={target.hex} finish={target.polish?.finish} opacity={target.polish?.opacity} secondaryHex={target.polish?.secondaryHex} size={34} />
            <div className="min-w-0">
              <p className="eyebrow">Matching</p>
              <p className="truncate text-sm text-ink">
                {target.polish ? `${target.polish.name} (${FINISH_LABELS[target.polish.finish].toLowerCase()})` : <span className="font-mono">{target.hex}</span>}
              </p>
            </div>
          </div>
        )}
      </section>

      {/* ---- results ---- */}
      <section className="min-w-0 space-y-4" aria-label="Matches" aria-live="polite">
        {!target || !groups || !result ? (
          <div className="card p-6 text-sm text-ink-soft">Choose a colour, a photo or one of your polishes to see the closest shades in your stash.</div>
        ) : !result.singles.length && !result.layered.length ? (
          <div className="card p-6">
            <h3 className="font-serif text-xl text-ink">Nothing close in your stash</h3>
            <p className="mt-1 text-sm text-ink-soft">No bottle comes within ΔE {MAX_DE} of this colour, and no simple layering idea gets close either. It might be one to look out for.</p>
          </div>
        ) : (
          <>
            <MatchGroup title="Close matches" note={target.finish ? `ΔE under ${CLOSE_DE} and the same finish.` : `ΔE under ${CLOSE_DE}. Finish isn't known for a typed or sampled colour.`} matches={groups.close} tone="close" />
            <MatchGroup
              title="Close colour, different finish"
              note="The colour is close, but the finish will look different on the nail."
              matches={groups.otherFinish}
              tone="finish"
              showFinish
            />
            <MatchGroup title="Approximate matches" note={`Related shades (ΔE ${CLOSE_DE}–${MAX_DE}): in the same direction, but visibly different.`} matches={groups.approximate} tone="approx" showFinish={!!target.finish} />
            {result.layered.length > 0 && <LayeredGroup matches={result.layered} pool={pool} />}
          </>
        )}
      </section>

      <PolishPicker
        open={picking}
        title="Find dupes for…"
        onClose={() => setPicking(false)}
        onPick={(p) => {
          set({ polish: p.id, src: 'polish' }, { replace: true })
          setPicking(false)
        }}
      />
    </div>
  )
}

const TONES = { close: 'bg-[#e4f0e1] text-[#2f5a2b]', finish: 'bg-butter-soft text-ink-soft', approx: 'bg-lilac-soft text-ink-soft' }

function MatchGroup({ title, note, matches, tone, showFinish }: { title: string; note: string; matches: SingleMatch[]; tone: keyof typeof TONES; showFinish?: boolean }) {
  if (!matches.length) return null
  return (
    <div className="card p-4 sm:p-5" data-testid={`group-${tone}`}>
      <h3 className="font-serif text-xl text-ink">{title}</h3>
      <p className="mb-2 text-xs text-ink-faint">{note}</p>
      <ul className="space-y-0.5">
        {matches.map((m) => (
          <li key={m.polish.id}>
            <PolishLine
              polish={m.polish}
              extra={
                <span className="flex shrink-0 flex-col items-end gap-0.5 text-right">
                  <span className={`rounded-full px-2 py-0.5 text-[0.7rem] font-medium ${TONES[tone]}`}>{dELabel(m.dE)}</span>
                  {showFinish && <span className="text-[0.7rem] text-ink-faint">{FINISH_LABELS[m.polish.finish]}</span>}
                </span>
              }
            />
          </li>
        ))}
      </ul>
    </div>
  )
}

function LayeredGroup({ matches, pool }: { matches: LayeredMatch[]; pool: Polish[] }) {
  const byId = useMemo(() => new Map(pool.map((p) => [p.id, p])), [pool])
  return (
    <div className="card border border-dashed border-cherry-soft/60 p-4 sm:p-5" data-testid="group-layered">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-serif text-xl text-ink">Layering ideas</h3>
        <span className="rounded-full bg-cherry/10 px-2 py-0.5 text-[0.7rem] font-semibold tracking-wide text-cherry uppercase">Simulated estimate</span>
      </div>
      <p className="mb-3 text-xs text-ink-faint">
        Two bottles from your stash{pool.some((p) => p.isDemo) ? ' (samples are labelled)' : ''}, layered and simulated with the Layering Lab's model. On paper these come out closer than any single bottle, but they're estimates, not exact matches.
      </p>
      <ul className="space-y-3">
        {matches.map((m) => (
          <li key={`${m.base.id}+${m.topper.id}`} className="flex items-center gap-3 rounded-2xl bg-cream p-2.5 ring-1 ring-line">
            <div className="shrink-0">
              <NailCanvas layers={resolveLayers(m.layers, (id) => byId.get(id))} topCoat="glossy" size={44} label={`Simulated ${m.base.name} under ${m.topper.name}`} />
            </div>
            <div className="min-w-0 flex-1 space-y-1 text-sm">
              <Stack label="Base" polish={m.base} coats={m.base.coats} />
              <Stack label="Topper" polish={m.topper} coats={m.topperCoats} />
            </div>
            <span className="shrink-0 rounded-full bg-cherry/10 px-2 py-0.5 text-[0.7rem] font-medium text-cherry">≈ ΔE {m.dE.toFixed(1)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Stack({ label, polish, coats }: { label: string; polish: Polish; coats: number }): ReactNode {
  return (
    <p className="min-w-0">
      <span className="flex items-center gap-1 text-[0.7rem] text-ink-faint">
        <Layers size={11} className="shrink-0" aria-hidden />
        {label} · {coats} coat{coats > 1 ? 's' : ''}
      </span>
      <span className="flex min-w-0 items-center gap-1.5">
        <span className="truncate text-ink">{polish.name}</span>
        {polish.isDemo && <DemoBadge className="shrink-0" />}
      </span>
    </p>
  )
}
