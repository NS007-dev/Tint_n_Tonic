import type { Finish, Polish } from '../../data/types'
import { colorDistance, colorFamily, hexToHsl, type ColorFamily } from '../color'
import { seededRandom } from '../random'

/**
 * Random pick and skittle generators (pure and SEEDED: the same pool, seed and locks always
 * give the same result, so results are testable and reproducible). Colour harmony here is
 * a heuristic on hue/lightness/ΔE, not a rule; neutrals (greys, black, white) have no
 * reliable hue and are handled separately.
 */

export const FINGER_COUNT = 5
export const FINGER_NAMES = ['Thumb', 'Index', 'Middle', 'Ring', 'Little'] as const

export const SKITTLE_MODES = ['random', 'analogous', 'contrast', 'gradient', 'monochrome'] as const
export type SkittleMode = (typeof SKITTLE_MODES)[number]
export const SKITTLE_MODE_LABELS: Record<SkittleMode, { label: string; blurb: string }> = {
  random: { label: 'Pure chance', blurb: 'Five different shades, no rules.' },
  analogous: { label: 'Close hues', blurb: 'Neighbours on the colour wheel.' },
  contrast: { label: 'Contrast', blurb: 'Shades as different from each other as your stash allows.' },
  gradient: { label: 'Gradient', blurb: 'One colour story, light to dark from thumb to little finger.' },
  monochrome: { label: 'Monochrome', blurb: 'All from one colour family.' },
}

export const newSeed = () => Math.random().toString(36).slice(2, 10)

function shuffle<T>(list: T[], rand: () => number): T[] {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

const isChromatic = (hex: string) => {
  const { s, l } = hexToHsl(hex)
  return s >= 12 && l > 8 && l < 94
}
const hueOf = (hex: string) => hexToHsl(hex).h
const lightOf = (hex: string) => hexToHsl(hex).l
const hueDistance = (a: number, b: number) => {
  const d = Math.abs(a - b) % 360
  return d > 180 ? 360 - d : d
}

// ---------------- random pick ----------------

export interface PickFilters {
  family?: ColorFamily
  finish?: Finish
  favouritesOnly?: boolean
}

export function filterPool(pool: Polish[], f: PickFilters): Polish[] {
  return pool.filter((p) => (!f.family || colorFamily(p.hex) === f.family) && (!f.finish || p.finish === f.finish) && (!f.favouritesOnly || p.favourite))
}

/** One polish at random from the filtered pool; avoids repeating `previousId` when there is a choice. */
export function pickRandom(pool: Polish[], filters: PickFilters, seed: string, previousId?: string | null): Polish | null {
  const candidates = filterPool(pool, filters)
  if (!candidates.length) return null
  const choices = candidates.length > 1 && previousId ? candidates.filter((p) => p.id !== previousId) : candidates
  const rand = seededRandom(`pick:${seed}`)
  return choices[Math.floor(rand() * choices.length)]
}

// ---------------- skittles ----------------

export type SkittleResult = { ok: true; ids: string[] } | { ok: false; reason: 'too-few'; available: number; needed: number }

/**
 * Five polishes, one per finger. `locked[i]` (a polish id) keeps finger i exactly as it is;
 * only the other fingers are chosen, never repeating a shade already on the hand.
 */
export function generateSkittle(pool: Polish[], mode: SkittleMode, seed: string, locked: (string | null)[] = []): SkittleResult {
  const lockedIds = Array.from({ length: FINGER_COUNT }, (_, i) => locked[i] ?? null)
  const open = lockedIds.map((id, i) => (id ? -1 : i)).filter((i) => i >= 0)
  const lockedSet = new Set(lockedIds.filter((x): x is string => !!x))
  const candidates = pool.filter((p) => !lockedSet.has(p.id))
  const needed = open.length
  if (candidates.length < needed) return { ok: false, reason: 'too-few', available: candidates.length, needed }
  if (needed === 0) return { ok: true, ids: lockedIds as string[] }

  const rand = seededRandom(`skittle:${mode}:${seed}:${lockedIds.join(',')}`)
  const lockedPolishes = pool.filter((p) => lockedSet.has(p.id))
  const picks = choose(mode, candidates, lockedPolishes, needed, rand)
  const ids = [...lockedIds]
  open.forEach((slot, k) => (ids[slot] = picks[k].id))
  return { ok: true, ids: ids as string[] }
}

/** Anchor colour: the first locked shade, else a random (preferably chromatic) candidate. */
function anchorOf(candidates: Polish[], locked: Polish[], rand: () => number): { anchor: Polish; fromCandidates: boolean } {
  if (locked.length) return { anchor: locked[0], fromCandidates: false }
  const chromatic = candidates.filter((p) => isChromatic(p.hex))
  const from = chromatic.length ? chromatic : candidates
  return { anchor: from[Math.floor(rand() * from.length)], fromCandidates: true }
}

function choose(mode: SkittleMode, candidates: Polish[], locked: Polish[], needed: number, rand: () => number): Polish[] {
  if (mode === 'random') return shuffle(candidates, rand).slice(0, needed)

  if (mode === 'contrast') {
    // greedy farthest-point: each new shade is the one most different (ΔE) from everything already on the hand
    const chosen: Polish[] = []
    const onHand = [...locked]
    let pool = [...candidates]
    if (!onHand.length) {
      const first = pool[Math.floor(rand() * pool.length)]
      chosen.push(first)
      onHand.push(first)
      pool = pool.filter((p) => p !== first)
    }
    while (chosen.length < needed) {
      let best: Polish | null = null
      let bestScore = -1
      for (const p of pool) {
        const minDE = Math.min(...onHand.map((q) => colorDistance(p.hex, q.hex)))
        const score = minDE * (0.85 + rand() * 0.3) // a little jitter so rerolls vary
        if (score > bestScore) [best, bestScore] = [p, score]
      }
      chosen.push(best!)
      onHand.push(best!)
      pool = pool.filter((p) => p !== best)
    }
    return chosen
  }

  const { anchor, fromCandidates } = anchorOf(candidates, locked, rand)
  const others = candidates.filter((p) => p !== anchor)
  const start = fromCandidates ? [anchor] : []
  const remaining = needed - start.length

  if (mode === 'analogous') {
    const h = hueOf(anchor.hex)
    const anchorChromatic = isChromatic(anchor.hex)
    const ranked = others
      .map((p) => ({ p, d: anchorChromatic && isChromatic(p.hex) ? hueDistance(h, hueOf(p.hex)) : 200 + colorDistance(anchor.hex, p.hex) }))
      .sort((a, b) => a.d - b.d)
    const window = ranked.slice(0, remaining + 3).map((x) => x.p)
    const picked = shuffle(window, rand).slice(0, remaining)
    return [...start, ...picked].sort((a, b) => hueOf(a.hex) - hueOf(b.hex))
  }

  // gradient and monochrome: shades from the anchor's family, topped up by ΔE closeness
  const family = colorFamily(anchor.hex)
  const sameFamily = others.filter((p) => colorFamily(p.hex) === family)
  let group: Polish[]
  if (mode === 'monochrome') {
    group = shuffle(sameFamily, rand).slice(0, remaining)
  } else {
    // gradient: spread across the family's lightness range
    const sorted = [...sameFamily].sort((a, b) => lightOf(b.hex) - lightOf(a.hex))
    group = []
    if (sorted.length <= remaining) group = sorted
    else {
      const step = sorted.length / remaining
      for (let k = 0; k < remaining; k++) group.push(sorted[Math.min(sorted.length - 1, Math.floor(k * step + rand() * step))])
    }
  }
  if (group.length < remaining) {
    const extra = others.filter((p) => !group.includes(p)).sort((a, b) => colorDistance(anchor.hex, a.hex) - colorDistance(anchor.hex, b.hex))
    group = [...group, ...extra.slice(0, remaining - group.length)]
  }
  // light → dark from thumb to little finger
  return [...start, ...group].sort((a, b) => lightOf(b.hex) - lightOf(a.hex))
}

// ---------------- URL state (results are reproducible from the address bar) ----------------

/** `nails=id,id,,id,id` → five slots (empty = none). */
export function parseNails(value: string | null): (string | null)[] {
  const parts = (value ?? '').split(',').slice(0, FINGER_COUNT)
  return Array.from({ length: FINGER_COUNT }, (_, i) => (parts[i] && parts[i].trim()) || null)
}
export const formatNails = (ids: (string | null)[]) => ids.map((x) => x ?? '').join(',')

/** `locked=0,3` → set of finger indexes. */
export function parseLocked(value: string | null): Set<number> {
  const out = new Set<number>()
  for (const part of (value ?? '').split(',')) {
    const n = Number(part)
    if (part !== '' && Number.isInteger(n) && n >= 0 && n < FINGER_COUNT) out.add(n)
  }
  return out
}
export const formatLocked = (s: Set<number>) => [...s].sort((a, b) => a - b).join(',')

export const parseMode = (value: string | null): SkittleMode => ((SKITTLE_MODES as readonly string[]).includes(value ?? '') ? (value as SkittleMode) : 'random')
