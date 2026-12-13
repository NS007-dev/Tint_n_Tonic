import { useId, useMemo } from 'react'
import { Link } from 'react-router'
import type { Finish, Polish, TopCoat } from '../../data/types'
import { FINISHES, FINISH_LABELS, TOP_COATS, TOP_COAT_LABELS } from '../../data/types'
import { useStudioData } from '../../data/StudioDataProvider'
import { topCoatOf } from '../../data/combinationRepo'
import { usePreferences } from '../../lib/preferences'
import { hueSortKey } from '../../lib/color'
import { lookForCombination, lookForPolish, type TryOnLook } from '../../lib/tryon/overlayRender'
import { NailSwatch } from '../../components/NailSwatch'
import { CombinationPreview } from '../lab/CombinationPreview'

export type LookChoice =
  | { kind: 'polish'; polishId: string; finish: Finish | null; topCoat: TopCoat }
  | { kind: 'combination'; combinationId: string; topCoat: TopCoat | null }

/** Turns the picker's choice into a renderable look via the Phase 3 engine. */
export function useLook(choice: LookChoice | null): { look: TryOnLook | null; label: string } {
  const { getPolish, getCombination } = useStudioData()
  return useMemo(() => {
    if (!choice) return { look: null, label: '' }
    if (choice.kind === 'polish') {
      const p = getPolish(choice.polishId)
      return p ? { look: lookForPolish(p, { finish: choice.finish ?? p.finish, topCoat: choice.topCoat }), label: p.name } : { look: null, label: '' }
    }
    const c = getCombination(choice.combinationId)
    return c ? { look: lookForCombination(c, getPolish, choice.topCoat ?? topCoatOf(c)), label: c.name } : { look: null, label: '' }
  }, [choice, getPolish, getCombination])
}

export function firstChoice(polishes: Polish[], showDemo: boolean): LookChoice | null {
  const pool = polishes.filter((p) => !p.isDemo || showDemo)
  const p = pool.find((x) => !x.isDemo) ?? pool[0]
  return p ? { kind: 'polish', polishId: p.id, finish: null, topCoat: 'glossy' } : null
}

interface Props {
  choice: LookChoice | null
  onChange: (c: LookChoice) => void
  intensity: number
  onIntensity: (v: number) => void
}

export function LookPicker({ choice, onChange, intensity, onIntensity }: Props) {
  const { polishes, combinations, getPolish, getCombination } = useStudioData()
  const [prefs] = usePreferences()
  const ids = useId()
  const pool = useMemo(
    () => polishes.filter((p) => !p.isDemo || prefs.showDemo).sort((a, b) => Number(a.isDemo) - Number(b.isDemo) || hueSortKey(a.hex) - hueSortKey(b.hex)),
    [polishes, prefs.showDemo],
  )
  const tab = choice?.kind ?? 'polish'

  if (!pool.length) {
    return (
      <p className="rounded-2xl bg-cream/70 p-4 text-sm text-ink-soft ring-1 ring-line">
        Try-On paints polishes from your stash.{' '}
        <Link to="/stash" className="text-cherry underline underline-offset-4">
          Add a polish
        </Link>{' '}
        first.
      </p>
    )
  }

  const selectedPolish = choice?.kind === 'polish' ? getPolish(choice.polishId) : undefined
  const selectedCombo = choice?.kind === 'combination' ? getCombination(choice.combinationId) : undefined
  const currentTopCoat: TopCoat =
    choice?.kind === 'polish' ? choice.topCoat : choice?.kind === 'combination' ? (choice.topCoat ?? (selectedCombo ? topCoatOf(selectedCombo) : 'none')) : 'glossy'

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-1 rounded-full bg-cream p-1 ring-1 ring-line" role="tablist" aria-label="What to try on">
        {(['polish', 'combination'] as const).map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            disabled={k === 'combination' && !combinations.length}
            onClick={() => {
              if (k === 'polish' && tab !== 'polish') onChange(firstChoice(pool, true)!)
              if (k === 'combination' && combinations[0]) onChange({ kind: 'combination', combinationId: combinations[0].id, topCoat: null })
            }}
            className={`rounded-full px-3 py-1.5 text-sm transition-colors disabled:opacity-40 ${tab === k ? 'bg-paper font-medium text-ink shadow-[var(--shadow-soft)]' : 'text-ink-soft hover:text-ink'}`}
          >
            {k === 'polish' ? 'Polish' : `Lab combination${combinations.length ? '' : 's (none yet)'}`}
          </button>
        ))}
      </div>

      {tab === 'polish' ? (
        <ul className="-mx-1 flex snap-x gap-1 overflow-x-auto px-1 pb-1" aria-label="Polishes">
          {pool.map((p) => {
            const on = choice?.kind === 'polish' && choice.polishId === p.id
            return (
              <li key={p.id} className="snap-start">
                <button
                  type="button"
                  aria-pressed={on}
                  aria-label={`${p.name}${p.isDemo ? ' (sample)' : ''}`}
                  title={p.name}
                  onClick={() => onChange({ kind: 'polish', polishId: p.id, finish: null, topCoat: choice?.kind === 'polish' ? choice.topCoat : 'glossy' })}
                  className={`flex w-16 flex-col items-center rounded-2xl px-1 pt-2 pb-1 transition-colors ${on ? 'bg-ballet-soft ring-2 ring-cherry' : 'hover:bg-cream'}`}
                >
                  <NailSwatch hex={p.hex} finish={p.finish} opacity={p.opacity} secondaryHex={p.secondaryHex} size={22} />
                  <span className="mt-1 line-clamp-1 w-full text-center text-[0.65rem] text-ink-soft">{p.name}</span>
                </button>
              </li>
            )
          })}
        </ul>
      ) : (
        <ul className="space-y-1" aria-label="Combinations">
          {combinations.map((c) => {
            const on = choice?.kind === 'combination' && choice.combinationId === c.id
            return (
              <li key={c.id}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => onChange({ kind: 'combination', combinationId: c.id, topCoat: null })}
                  className={`flex w-full items-center gap-3 rounded-2xl px-2 py-1.5 text-left transition-colors ${on ? 'bg-ballet-soft ring-2 ring-cherry' : 'hover:bg-cream'}`}
                >
                  <CombinationPreview combination={c} size={20} />
                  <span className="min-w-0 flex-1 truncate text-sm text-ink">{c.name}</span>
                  <span className="text-xs text-ink-faint">{c.layers.length} layers</span>
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {(selectedPolish || selectedCombo) && (
        <div className="grid grid-cols-2 gap-3">
          {selectedPolish && choice?.kind === 'polish' && (
            <div>
              <label htmlFor={`${ids}-finish`} className="mb-1 block text-xs font-medium text-ink-soft">
                Finish
              </label>
              <select
                id={`${ids}-finish`}
                className="field h-9 cursor-pointer rounded-full py-0 text-sm"
                value={choice.finish ?? selectedPolish.finish}
                onChange={(e) => onChange({ ...choice, finish: e.target.value as Finish })}
              >
                {FINISHES.map((f) => (
                  <option key={f} value={f}>
                    {FINISH_LABELS[f]}
                    {f === selectedPolish.finish ? ' (bottle)' : ''}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className={selectedCombo ? 'col-span-2' : ''}>
            <label htmlFor={`${ids}-top`} className="mb-1 block text-xs font-medium text-ink-soft">
              Top coat
            </label>
            <select
              id={`${ids}-top`}
              className="field h-9 cursor-pointer rounded-full py-0 text-sm"
              value={currentTopCoat}
              onChange={(e) => choice && onChange({ ...choice, topCoat: e.target.value as TopCoat } as LookChoice)}
            >
              {TOP_COATS.map((t) => (
                <option key={t} value={t}>
                  {TOP_COAT_LABELS[t]}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      <div>
        <div className="mb-1 flex justify-between text-xs">
          <label htmlFor={`${ids}-intensity`} className="font-medium text-ink-soft">
            Colour intensity
          </label>
          <span className="text-ink-faint tabular-nums">{Math.round(intensity * 100)}%</span>
        </div>
        <input id={`${ids}-intensity`} type="range" min={10} max={100} value={Math.round(intensity * 100)} onChange={(e) => onIntensity(Number(e.target.value) / 100)} className="w-full" />
      </div>
    </div>
  )
}
