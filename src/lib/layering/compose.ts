import type { CombinationLayer, Finish, OpacityLevel, Polish, TopCoat } from '../../data/types'
import { hexToRgb, lighten, rgbToHex, type RGB } from '../color'
import { NAIL_BED } from '../nailShapes'

/**
 * Layering maths: a deliberately simple, explainable model of how polish builds up.
 * It is a visual approximation — real lacquer depends on pigment, formula, application
 * and lighting — and the UI says so.
 *
 *   per-coat coverage  p  = from the polish's opacity level, adjusted by the layer finish
 *   after n coats      c  = 1 − (1 − p)^n           (each coat covers part of what's left)
 *   layer alpha        α  = c × layer opacity slider
 *
 * Colours are composited bottom → top with "source-over"; jellies add a partial
 * multiply so they deepen and tint what's beneath them (the jelly-sandwich effect).
 */

const COAT_COVERAGE: Record<OpacityLevel, number> = {
  sheer: 0.3,
  'semi-sheer': 0.45,
  buildable: 0.62,
  opaque: 0.86,
}

/** Finish-specific limits on how much a single coat can hide. */
const FINISH_COVERAGE_CAP: Partial<Record<Finish, number>> = {
  sheer: 0.3,
  jelly: 0.6,
  glitter: 0.06, // a glitter topper's base is nearly clear; the flakes are drawn separately
}

/** Share of a jelly layer that multiplies (deepens) rather than covers. */
export const JELLY_MULTIPLY = 0.45

export function coatCoverage(level: OpacityLevel, finish: Finish): number {
  const base = COAT_COVERAGE[level]
  const cap = FINISH_COVERAGE_CAP[finish]
  return cap === undefined ? base : Math.min(base, cap)
}

export function builtUpCoverage(perCoat: number, coats: number): number {
  const n = Math.max(0, Math.round(coats))
  return 1 - (1 - perCoat) ** n
}

export function layerAlpha(level: OpacityLevel, finish: Finish, coats: number, opacity: number): number {
  const slider = Math.max(0, Math.min(1, opacity))
  return builtUpCoverage(coatCoverage(level, finish), coats) * slider
}

export interface ResolvedLayer {
  index: number
  layer: CombinationLayer
  /** null when the referenced polish is no longer in the stash */
  polish: Polish | null
  missing: boolean
  /** Visible and not missing → drawn */
  drawn: boolean
  hex: string
  secondaryHex: string
  finish: Finish
  alpha: number
  /** Stable seed for sparkle placement */
  seed: string
}

export function resolveLayers(layers: CombinationLayer[], polishById: (id: string) => Polish | undefined): ResolvedLayer[] {
  return layers.map((layer, index) => {
    const polish = polishById(layer.polishId) ?? null
    const missing = !polish
    const hex = polish?.hex ?? '#BBBBBB'
    const finish = layer.finish
    const alpha = polish ? layerAlpha(polish.opacity, finish, layer.coats, layer.opacity) : 0
    return {
      index,
      layer,
      polish,
      missing,
      drawn: layer.visible && !missing && alpha > 0,
      hex,
      secondaryHex: polish?.secondaryHex ?? lighten(hex, 0.6),
      finish,
      alpha,
      seed: `${layer.polishId}:${index}`,
    }
  })
}

const mixRgb = (a: RGB, b: RGB, t: number): RGB => ({ r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t })
const multiply = (a: RGB, b: RGB): RGB => ({ r: (a.r * b.r) / 255, g: (a.g * b.g) / 255, b: (a.b * b.b) / 255 })

/**
 * Approximate overall colour of the stack over a bare nail, ignoring sparkle and lighting.
 * Used for the "approximate result" chip, comparisons and tests.
 */
export function compositeColor(resolved: ResolvedLayer[], topCoat: TopCoat = 'none', base = NAIL_BED): string {
  let acc = hexToRgb(base)
  for (const l of resolved) {
    if (!l.drawn) continue
    const c = hexToRgb(l.hex)
    if (l.finish === 'jelly') {
      const covered = mixRgb(acc, c, l.alpha)
      const deepened = mixRgb(acc, multiply(acc, c), l.alpha)
      acc = mixRgb(covered, deepened, JELLY_MULTIPLY)
    } else if (l.finish === 'glitter') {
      // the clear-ish base tints slightly; flakes average towards the sparkle colour
      const flakes = hexToRgb(l.secondaryHex)
      acc = mixRgb(mixRgb(acc, c, l.alpha), flakes, Math.min(0.35, 0.08 * l.layer.coats) * l.layer.opacity)
    } else {
      acc = mixRgb(acc, c, l.alpha)
    }
  }
  if (topCoat === 'matte') acc = mixRgb(acc, { r: 236, g: 232, b: 230 }, 0.08) // matte reads slightly lighter and flatter
  return rgbToHex(acc)
}

/** Glitter flake count grows with coats and opacity (more dabs = more flakes). */
export function glitterFlakeCount(coats: number, opacity: number): number {
  return Math.round(Math.max(1, coats) * 22 * Math.max(0.15, opacity))
}

/** Plain-language coverage label for the layer UI. */
export function coverageLabel(alpha: number): string {
  if (alpha >= 0.95) return 'Fully opaque'
  if (alpha >= 0.75) return 'Nearly opaque'
  if (alpha >= 0.45) return 'Semi-sheer'
  if (alpha > 0) return 'Sheer wash'
  return 'Invisible'
}
