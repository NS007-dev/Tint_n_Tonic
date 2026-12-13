import type { NailShape } from '../preferences'
import type { Finger } from './landmarks'
import type { NailRegion } from './calibration'

/**
 * Natural nail-plate silhouettes for Try-On (pure geometry, no DOM).
 *
 * Unlike the swatch paths (lib/nailShapes, a fixed 60×90 drawing that only fills ~73% of
 * its box and has parallel sides), this outline is built for the region itself so it
 * fills it edge to edge:
 *   - a rounded, arched cuticle end (the proximal nail fold),
 *   - sidewalls that gently widen from the cuticle towards the free edge,
 *   - a free edge whose curve follows the chosen nail shape.
 * Per-finger proportions (thumb broad with a flatter cuticle, little finger narrower).
 *
 * Local frame: x across the nail (−w/2..w/2), y along it with the FREE EDGE AT −l/2 (top)
 * and the CUTICLE AT +l/2, the same "free edge up" convention as the swatch nail space.
 * The outline never leaves the region's w×l box.
 */

export type Point = readonly [number, number]

interface FingerProfile {
  /** width at the cuticle end relative to the widest point */
  cuticleTaper: number
  /** depth of the cuticle arch, as a fraction of the width */
  cuticleArch: number
}

const FINGER_PROFILE: Record<Finger, FingerProfile> = {
  thumb: { cuticleTaper: 0.9, cuticleArch: 0.16 },
  index: { cuticleTaper: 0.84, cuticleArch: 0.2 },
  middle: { cuticleTaper: 0.84, cuticleArch: 0.2 },
  ring: { cuticleTaper: 0.84, cuticleArch: 0.2 },
  pinky: { cuticleTaper: 0.8, cuticleArch: 0.2 },
}

interface FreeEdge {
  /** cap depth as a fraction of the width */
  depth: number
  /** superellipse exponent: 2 = elliptical, higher = squarer, <2 = pointier */
  exponent: number
  /** half-width at the very tip relative to the cap start (coffin only) */
  tipTaper?: number
}

const FREE_EDGE: Record<NailShape, FreeEdge> = {
  oval: { depth: 0.3, exponent: 2 },
  almond: { depth: 0.6, exponent: 1.45 },
  squoval: { depth: 0.18, exponent: 4 },
  square: { depth: 0.07, exponent: 10 },
  coffin: { depth: 0.36, exponent: 8, tipTaper: 0.58 },
  stiletto: { depth: 0.85, exponent: 1.12 },
}

const smoothstep = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** Superellipse quarter: height at |x|/a for exponent n. */
const superY = (s: number, n: number) => Math.pow(Math.max(0, 1 - Math.pow(Math.min(1, Math.abs(s)), n)), 1 / n)

/** Outline in the nail's local frame (see module doc). Clockwise on screen, ~44 points. */
export function nailOutlineLocal(width: number, length: number, shape: NailShape, finger: Finger): Point[] {
  const w = Math.max(0.001, width)
  const l = Math.max(0.001, length)
  const hw = w / 2
  const prof = FINGER_PROFILE[finger]
  const edge = FREE_EDGE[shape]
  // keep the body at least ~35% of the length whatever the shape
  const cap = Math.min(edge.depth * w, l * 0.55)
  const arch = Math.min(prof.cuticleArch * w, l * 0.22)
  const yCap = -l / 2 + cap // where the free-edge curve starts
  const yCut = l / 2 - arch // where the sidewalls meet the cuticle arch
  const body = Math.max(0.001, yCut - yCap)
  // sidewall half-width: narrower at the cuticle, widest from ~70% of the way to the free edge
  const half = (y: number) => hw * (prof.cuticleTaper + (1 - prof.cuticleTaper) * smoothstep(0, 0.7, (yCut - y) / body))
  const hwCap = half(yCap)
  const hwCut = half(yCut)

  const pts: Point[] = []
  const SIDE = 10
  const CAP = 16
  const ARCH = 10
  // right sidewall: cuticle → free edge
  for (let i = 0; i <= SIDE; i++) {
    const y = yCut - (body * i) / SIDE
    pts.push([half(y), y])
  }
  // free edge: right → left
  for (let i = 1; i < CAP; i++) {
    const s = 1 - (2 * i) / CAP // 1 → −1
    if (edge.tipTaper) {
      // coffin: straight tapered sides, then a flat tip with softened corners
      const tipHalf = hwCap * edge.tipTaper
      const u = Math.abs(s)
      const x = Math.sign(s) * (u > 0.5 ? tipHalf + (hwCap - tipHalf) * ((u - 0.5) / 0.5) : tipHalf * (u / 0.5))
      const rise = u > 0.5 ? cap * (1 - (u - 0.5) / 0.5) : cap * superY(u / 0.5, edge.exponent)
      pts.push([x, yCap - rise])
    } else {
      pts.push([s * hwCap, yCap - cap * superY(s, edge.exponent)])
    }
  }
  // left sidewall: free edge → cuticle
  for (let i = 0; i <= SIDE; i++) {
    const y = yCap + (body * i) / SIDE
    pts.push([-half(y), y])
  }
  // cuticle arch: left → right, bulging towards the knuckle (+y)
  for (let i = 1; i < ARCH; i++) {
    const s = -1 + (2 * i) / ARCH
    pts.push([s * hwCut, yCut + arch * superY(s, 2.2)])
  }
  return pts
}

/** Rotation that turns local "up" (free edge) into the region's cuticle→tip direction. */
export const regionTheta = (r: Pick<NailRegion, 'angle'>) => r.angle + Math.PI / 2

/** Outline in image pixels. */
export function nailOutline(r: NailRegion, shape: NailShape): Point[] {
  const t = regionTheta(r)
  const c = Math.cos(t)
  const s = Math.sin(t)
  return nailOutlineLocal(r.width, r.length, shape, r.finger).map(([x, y]) => [r.cx + x * c - y * s, r.cy + x * s + y * c] as Point)
}

export const outlineToSvgPath = (pts: readonly Point[]) =>
  pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join(' ') + ' Z'

/** Even-odd point-in-polygon (for tests and hit checks). */
export function pointInPolygon(x: number, y: number, pts: readonly Point[]): boolean {
  let inside = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i]
    const [xj, yj] = pts[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

/** Polygon area (shoelace), for coverage tests. */
export function polygonArea(pts: readonly Point[]): number {
  let a = 0
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) a += (pts[j][0] + pts[i][0]) * (pts[j][1] - pts[i][1])
  return Math.abs(a / 2)
}
