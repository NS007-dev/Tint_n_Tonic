import type { CombinationLayer, Finish, Polish } from '../../data/types'
import { deltaE2000, hexToLab, type LAB } from '../color'
import { compositeColor, resolveLayers } from '../layering/compose'

/**
 * Dupe finder (pure). Everything here is an APPROXIMATION: bottle hex values are not
 * on-nail colours, one hex can't describe shimmer or glitter, and layered results come
 * from the Layering Lab's simplified compositing model (compositeColor).
 *
 * Single bottles are sorted by CIEDE2000 and put into tiers:
 *   close              ΔE < CLOSE_DE and the same finish (or the target has no finish)
 *   close-other-finish ΔE < CLOSE_DE but a different finish: the colour is close, the look isn't
 *   approximate        CLOSE_DE ≤ ΔE < MAX_DE
 * Anything at or beyond MAX_DE is not a dupe and is left out.
 */

export const CLOSE_DE = 5
export const MAX_DE = 15
/** Simulated stacks are already uncertain, so they must land closer than this to be suggested. */
export const LAYERED_MAX_DE = 10

export type MatchTier = 'close' | 'close-other-finish' | 'approximate'

export interface DupeTarget {
  hex: string
  /** Known when the target is one of the user's polishes */
  finish?: Finish
  /** Excluded from the results (a polish isn't its own dupe) */
  excludeId?: string
}

export interface SingleMatch {
  polish: Polish
  dE: number
  tier: MatchTier
  /** null when the target's finish is unknown (a typed or sampled colour) */
  sameFinish: boolean | null
}

export function tierFor(dE: number, sameFinish: boolean | null): MatchTier | null {
  if (dE >= MAX_DE) return null
  if (dE < CLOSE_DE) return sameFinish === false ? 'close-other-finish' : 'close'
  return 'approximate'
}

export function findSingleDupes(target: DupeTarget, pool: Polish[], limit = 6): SingleMatch[] {
  const lab = hexToLab(target.hex)
  const out: SingleMatch[] = []
  for (const p of pool) {
    if (p.id === target.excludeId) continue
    const dE = deltaE2000(lab, hexToLab(p.hex))
    const sameFinish = target.finish ? p.finish === target.finish : null
    const tier = tierFor(dE, sameFinish)
    if (tier) out.push({ polish: p, dE, tier, sameFinish })
  }
  // owned before samples only as a tie-breaker: colour closeness comes first
  out.sort((a, b) => a.dE - b.dE || Number(a.polish.isDemo) - Number(b.polish.isDemo))
  return out.slice(0, limit)
}

/** Polishes that change what's under them rather than hiding it: usable as a topper over a base. */
export function isTopper(p: Polish): boolean {
  return p.finish === 'jelly' || p.finish === 'sheer' || p.finish === 'glitter' || p.finish === 'shimmer' || p.opacity === 'sheer' || p.opacity === 'semi-sheer'
}

export interface LayeredMatch {
  base: Polish
  topper: Polish
  topperCoats: number
  /** Simulated overall colour of the stack (compositeColor) */
  resultHex: string
  dE: number
  /** The stack as Lab layers (base first), ready for "Open in Layering Lab" */
  layers: CombinationLayer[]
}

export interface LayeredOptions {
  /** How many of the closest bases to try (keeps the search fast) */
  baseCandidates?: number
  /** Only stacks that beat the best single bottle by at least this much are returned */
  mustBeatBy?: number
  limit?: number
}

const layer = (p: Polish, coats: number): CombinationLayer => ({ polishId: p.id, opacity: 1, coats, finish: p.finish, visible: true })

/**
 * Two-layer stacks (base + one topper, 1–2 coats) from the pool whose SIMULATED colour
 * approximates the target better than the best single bottle. Bases are limited to the
 * nearest candidates by ΔE (a topper shifts a colour, it doesn't transform it).
 */
export function findLayeredDupes(target: DupeTarget, pool: Polish[], bestSingleDE: number | null, opts: LayeredOptions = {}): LayeredMatch[] {
  const { baseCandidates = 24, mustBeatBy = 1, limit = 3 } = opts
  const lab: LAB = hexToLab(target.hex)
  const usable = pool.filter((p) => p.id !== target.excludeId)
  const toppers = usable.filter(isTopper)
  if (!toppers.length) return []
  const bases = usable
    .map((p) => ({ p, dE: deltaE2000(lab, hexToLab(p.hex)) }))
    .sort((a, b) => a.dE - b.dE)
    .slice(0, baseCandidates)
    .map((x) => x.p)
  const byId = new Map(usable.map((p) => [p.id, p]))
  const get = (id: string) => byId.get(id)
  const threshold = bestSingleDE === null ? LAYERED_MAX_DE : Math.min(LAYERED_MAX_DE, bestSingleDE - mustBeatBy)
  const found: LayeredMatch[] = []
  for (const base of bases) {
    for (const topper of toppers) {
      if (topper.id === base.id) continue
      for (const coats of [1, 2]) {
        const layers = [layer(base, base.coats), layer(topper, coats)]
        const resultHex = compositeColor(resolveLayers(layers, get))
        const dE = deltaE2000(lab, hexToLab(resultHex))
        if (dE < threshold) found.push({ base, topper, topperCoats: coats, resultHex, dE, layers })
      }
    }
  }
  found.sort((a, b) => a.dE - b.dE)
  // one suggestion per base/topper pair
  const seen = new Set<string>()
  const out: LayeredMatch[] = []
  for (const m of found) {
    const key = `${m.base.id}+${m.topper.id}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(m)
    if (out.length >= limit) break
  }
  return out
}

/** Convenience used by the UI and tests: singles + layered in one call. */
export function findDupes(target: DupeTarget, pool: Polish[]) {
  const singles = findSingleDupes(target, pool)
  const best = singles[0]?.dE ?? null
  const layered = findLayeredDupes(target, pool, best)
  return { singles, layered, bestSingleDE: best }
}

