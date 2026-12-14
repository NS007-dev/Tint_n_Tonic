import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Dices, Link2, Lock, LockOpen, Shuffle } from 'lucide-react'
import { Button } from '../../components/Button'
import { NailSwatch } from '../../components/NailSwatch'
import { useFeedback } from '../../components/Feedback'
import { FINISHES, FINISH_LABELS, type Finish, type Polish } from '../../data/types'
import { COLOR_FAMILIES, type ColorFamily } from '../../lib/color'
import {
  FINGER_COUNT,
  FINGER_NAMES,
  SKITTLE_MODES,
  SKITTLE_MODE_LABELS,
  formatLocked,
  formatNails,
  generateSkittle,
  newSeed,
  parseLocked,
  parseMode,
  parseNails,
  pickRandom,
  type SkittleMode,
} from '../../lib/playground/generators'
import { DemoBadge } from '../stash/DemoBadge'
import { useUrlState } from './useUrlState'

const TILT = [-14, -6, 0, 6, 13]
const LIFT = [14, 4, 0, 4, 12]

/**
 * Skittle mani (one shade per finger) and "pick one for me". All state lives in the URL
 * (mode, nails, locked; pick, pfam, pfin, pfav) so a result can be bookmarked and comes
 * back exactly; rerolls use a fresh seed through the pure, seeded generators.
 */
export function SkittleGenerator({ pool, hiddenSamples }: { pool: Polish[]; hiddenSamples: number }) {
  const { get, set } = useUrlState()
  const { toast } = useFeedback()
  const byId = useMemo(() => new Map(pool.map((p) => [p.id, p])), [pool])
  const mode = parseMode(get('mode'))
  const nails = parseNails(get('nails'))
  const locked = parseLocked(get('locked'))
  const enough = pool.length >= FINGER_COUNT
  const hasNails = nails.some(Boolean)

  const roll = (nextMode: SkittleMode = mode, replace = false) =>
    set(
      (current) => {
        // from the latest URL, so a lock tapped just before Shuffle is always respected
        const now = parseNails(current.get('nails'))
        const lockedNow = parseLocked(current.get('locked'))
        const keep = now.map((id, i) => (lockedNow.has(i) && id ? id : null))
        const res = generateSkittle(pool, nextMode, newSeed(), keep)
        if (!res.ok) {
          toast(`Not enough other shades to fill the unlocked fingers: ${res.available} available for ${res.needed}. Unlock a finger or add polishes.`)
          return {}
        }
        return { mode: nextMode === 'random' ? null : nextMode, nails: formatNails(res.ids) }
      },
      { replace },
    )

  // first visit: roll a hand straight away (replacing the URL entry, so Back still works)
  useEffect(() => {
    if (enough && !hasNails) roll(mode, true)
  }, [enough, hasNails]) // deliberately not on every mode/nails change: only when there is no hand yet

  const toggleLock = (i: number) =>
    set(
      (current) => {
        // from the latest URL, so quick taps on several fingers all stick
        const next = parseLocked(current.get('locked'))
        if (next.has(i)) next.delete(i)
        else next.add(i)
        return { locked: formatLocked(next) || null }
      },
      { replace: true },
    )

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      toast('Link copied: it opens this exact hand')
    } catch {
      toast('Copy the address bar to keep this hand: it opens this exact combination')
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)] lg:items-start">
      <section className="card min-w-0 space-y-5 border-t-4 border-t-butter p-5 shadow-[var(--shadow-soft)] sm:p-6" aria-labelledby="skittle-title">
        <div>
          <h2 id="skittle-title" className="text-[2rem] leading-none text-ink">
            Skittle mani
          </h2>
          <p className="text-sm text-ink-soft">A different shade on every finger. Lock the ones you love and shuffle the rest.</p>
        </div>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Skittle style">
          {SKITTLE_MODES.map((m) => (
            <button key={m} type="button" className="chip" aria-pressed={mode === m} onClick={() => enough && roll(m)} title={SKITTLE_MODE_LABELS[m].blurb} disabled={!enough}>
              {SKITTLE_MODE_LABELS[m].label}
            </button>
          ))}
        </div>
        <p className="-mt-3 text-xs text-ink-faint">{SKITTLE_MODE_LABELS[mode].blurb}</p>

        {!enough ? (
          <div className="rounded-2xl border border-dashed border-ink/50 bg-cream p-5 text-center" data-testid="skittle-too-few">
            <p className="text-xl text-ink font-bold [font-stretch:85%]">Skittles need at least {FINGER_COUNT} polishes</p>
            <p className="mt-1 text-sm text-ink-soft">
              You have {pool.length} available{hiddenSamples ? `, and ${hiddenSamples} sample shades are hidden (Settings → Show samples)` : ''}. Every finger gets a different shade, so add a few more bottles to My Stash.
            </p>
            <Link to="/stash" className="text-link mt-2 inline-block text-sm">
              Go to My Stash
            </Link>
          </div>
        ) : (
          <>
            <ul className="grid grid-cols-5 gap-1 rounded-2xl bg-butter-soft px-1 pt-3 pb-3 sm:gap-3 sm:px-3" aria-label="Your skittle hand" data-testid="skittle-hand">
              {nails.map((id, i) => {
                const p = id ? byId.get(id) : undefined
                const isLocked = locked.has(i)
                return (
                  <li key={i} className="flex min-w-0 flex-col items-center text-center" data-testid={`finger-${i}`} data-polish={p?.id ?? ''}>
                    <div className="flex h-[86px] items-end sm:h-[110px]" style={{ paddingBottom: LIFT[i] }}>
                      {p ? (
                        <Link to={`/stash/${p.id}`} aria-label={`${FINGER_NAMES[i]}: ${p.name}`} className="transition-transform hover:-translate-y-1">
                          <NailSwatch hex={p.hex} finish={p.finish} opacity={p.opacity} secondaryHex={p.secondaryHex} size={i === 0 ? 50 : 46} tilt={TILT[i]} className="sm:hidden" />
                          <NailSwatch hex={p.hex} finish={p.finish} opacity={p.opacity} secondaryHex={p.secondaryHex} size={i === 0 ? 66 : 60} tilt={TILT[i]} className="hidden sm:block" />
                        </Link>
                      ) : (
                        <span className="grid h-[69px] w-[46px] place-items-center rounded-t-full rounded-b-md border-2 border-dashed border-ink/40 text-[0.6rem] text-ink-faint sm:h-[90px] sm:w-[60px]">{id ? 'Gone' : ''}</span>
                      )}
                    </div>
                    <p className="mt-1.5 text-xs font-semibold text-ink-soft">{FINGER_NAMES[i]}</p>
                    <p className="line-clamp-2 min-h-[2.2em] w-full text-[0.7rem] leading-tight text-ink sm:text-xs">{p ? p.name : id ? 'Not available' : '—'}</p>
                    {p?.isDemo && <DemoBadge className="mt-0.5 !px-1 !text-[0.55rem]" />}
                    <button
                      type="button"
                      onClick={() => toggleLock(i)}
                      disabled={!id}
                      aria-pressed={isLocked}
                      aria-label={`${isLocked ? 'Unlock' : 'Lock'} ${FINGER_NAMES[i].toLowerCase()}`}
                      className={`mt-1 grid size-9 place-items-center rounded-lg border transition-[transform,background] disabled:opacity-40 ${isLocked ? 'rotate-[-6deg] border-line-strong bg-ink text-butter' : 'border-ink/40 bg-paper text-ink-soft hover:border-line-strong hover:text-ink'}`}
                    >
                      {isLocked ? <Lock size={15} /> : <LockOpen size={15} />}
                    </button>
                  </li>
                )
              })}
            </ul>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => roll()} disabled={locked.size >= FINGER_COUNT}>
                <Shuffle size={16} /> {locked.size ? `Shuffle ${FINGER_COUNT - locked.size} unlocked` : 'Shuffle'}
              </Button>
              <Button variant="secondary" onClick={() => void copyLink()}>
                <Link2 size={16} /> Copy link
              </Button>
            </div>
            <p className="text-xs text-ink-faint">Shades come from your stash{pool.some((p) => p.isDemo) ? ' (and the sample shades, which are labelled)' : ''}. Harmony is a colour-wheel heuristic, so trust your eye.</p>
          </>
        )}
      </section>

      <RandomPick pool={pool} />
    </div>
  )
}

function RandomPick({ pool }: { pool: Polish[] }) {
  const { get, set } = useUrlState()
  const familyRaw = get('pfam')
  const finishRaw = get('pfin')
  const family = COLOR_FAMILIES.some((f) => f.id === familyRaw) ? (familyRaw as ColorFamily) : undefined
  const finish = (FINISHES as readonly string[]).includes(finishRaw ?? '') ? (finishRaw as Finish) : undefined
  const favouritesOnly = get('pfav') === '1'
  const pickId = get('pick')
  const picked = pickId ? pool.find((p) => p.id === pickId) : undefined
  const [noMatch, setNoMatch] = useState(false)
  useEffect(() => setNoMatch(false), [family, finish, favouritesOnly])

  const pick = () => {
    const p = pickRandom(pool, { family, finish, favouritesOnly }, newSeed(), pickId)
    if (!p) setNoMatch(true)
    else {
      setNoMatch(false)
      set({ pick: p.id })
    }
  }

  return (
    <section className="card min-w-0 space-y-4 border-t-4 border-t-lilac p-5 shadow-[var(--shadow-soft)] sm:p-6" aria-labelledby="pick-title">
      <div>
        <h2 id="pick-title" className="text-[2rem] leading-none text-ink">
          Pick one for me
        </h2>
        <p className="text-sm text-ink-soft">Can't decide? Narrow it down (or don't) and let chance choose.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        <div>
          <label className="field-label" htmlFor="pick-family">
            Colour family
          </label>
          <select id="pick-family" className="field" value={family ?? ''} onChange={(e) => set({ pfam: e.target.value || null }, { replace: true })}>
            <option value="">Any colour</option>
            {COLOR_FAMILIES.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="field-label" htmlFor="pick-finish">
            Finish
          </label>
          <select id="pick-finish" className="field" value={finish ?? ''} onChange={(e) => set({ pfin: e.target.value || null }, { replace: true })}>
            <option value="">Any finish</option>
            {FINISHES.map((f) => (
              <option key={f} value={f}>
                {FINISH_LABELS[f]}
              </option>
            ))}
          </select>
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm text-ink-soft">
        <input type="checkbox" className="size-4" checked={favouritesOnly} onChange={(e) => set({ pfav: e.target.checked ? '1' : null }, { replace: true })} />
        Favourites only
      </label>
      <Button onClick={pick} className="w-full justify-center">
        <Dices size={17} /> Pick for me
      </Button>

      {noMatch ? (
        <p className="rounded-2xl border border-dashed border-ink/50 px-3 py-2.5 text-sm text-ink-soft" role="status">
          No polish matches those filters. Try a different colour family or finish.
        </p>
      ) : picked ? (
        <Link to={`/stash/${picked.id}`} className="flex items-center gap-4 rounded-2xl border border-line-strong bg-lilac-soft p-4 shadow-[var(--shadow-soft)] transition-transform hover:-rotate-1" data-testid="random-pick">
          <NailSwatch hex={picked.hex} finish={picked.finish} opacity={picked.opacity} secondaryHex={picked.secondaryHex} size={52} tilt={-6} />
          <div className="min-w-0">
            <p className="eyebrow">Today, wear</p>
            <p className="display truncate text-[2rem] text-ink">{picked.name}</p>
            <p className="flex items-center gap-1.5 truncate text-xs text-ink-faint">
              {picked.brand || 'No brand'} · {FINISH_LABELS[picked.finish]}
              {picked.isDemo && <DemoBadge />}
            </p>
          </div>
        </Link>
      ) : null}
    </section>
  )
}
