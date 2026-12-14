import type { Polish } from '../../data/types'

/**
 * The polishes the Playground may use. Follows the app-wide "Show samples" rule:
 * owned bottles always; sample shades (isDemo) only when they are shown, and callers
 * must keep labelling them (every result carries the Polish, so `isDemo` travels with it).
 */
export function playgroundPool(polishes: Polish[], showSamples: boolean): Polish[] {
  return polishes.filter((p) => !p.isDemo || showSamples)
}

export const ownedCount = (pool: Polish[]) => pool.reduce((n, p) => n + (p.isDemo ? 0 : 1), 0)
