import type { NailRegion } from './calibration'

/**
 * Temporal smoothing for nail regions.
 *  - One Euro filter (Casiez et al., CHI 2012): smooths jitter when still, follows quickly when moving.
 *  - Dropout handling: when a nail disappears, it's held briefly, then faded out (never frozen forever).
 */

export class OneEuroFilter {
  private x: number | null = null
  private dx = 0
  private t: number | null = null
  constructor(
    private minCutoff = 1.2,
    private beta = 0.02,
    private dCutoff = 1,
  ) {}
  private alpha(cutoff: number, dt: number) {
    const tau = 1 / (2 * Math.PI * cutoff)
    return 1 / (1 + tau / dt)
  }
  filter(value: number, timeMs: number): number {
    if (this.x === null || this.t === null) {
      this.x = value
      this.t = timeMs
      return value
    }
    const dt = Math.max(1e-3, (timeMs - this.t) / 1000)
    this.t = timeMs
    const rawDx = (value - this.x) / dt
    this.dx += this.alpha(this.dCutoff, dt) * (rawDx - this.dx)
    const cutoff = this.minCutoff + this.beta * Math.abs(this.dx)
    this.x += this.alpha(cutoff, dt) * (value - this.x)
    return this.x
  }
  reset() {
    this.x = null
    this.t = null
    this.dx = 0
  }
}

export interface SmoothedRegion extends NailRegion {
  /** 0..1 — 1 while tracked, fading after the nail is lost */
  alpha: number
}

interface Track {
  f: OneEuroFilter[] // cx, cy, cos, sin, width, length
  last: NailRegion
  lastSeen: number
}

export const HOLD_MS = 250
export const FADE_MS = 350

export class NailSmoother {
  private tracks = new Map<string, Track>()

  /** `regions` are keyed by `${hand}:${finger}`. Returns smoothed regions, including fading ones. */
  update(regions: { key: string; region: NailRegion }[], timeMs: number): (SmoothedRegion & { key: string })[] {
    const seen = new Set<string>()
    const out: (SmoothedRegion & { key: string })[] = []
    for (const { key, region } of regions) {
      seen.add(key)
      let tr = this.tracks.get(key)
      if (!tr || timeMs - tr.lastSeen > HOLD_MS + FADE_MS) {
        tr = { f: Array.from({ length: 6 }, () => new OneEuroFilter()), last: region, lastSeen: timeMs }
        this.tracks.set(key, tr)
      }
      const [fx, fy, fc, fs, fw, fl] = tr.f
      const c = fc.filter(Math.cos(region.angle), timeMs)
      const s = fs.filter(Math.sin(region.angle), timeMs)
      const smoothed: NailRegion = {
        ...region,
        cx: fx.filter(region.cx, timeMs),
        cy: fy.filter(region.cy, timeMs),
        angle: Math.atan2(s, c),
        width: fw.filter(region.width, timeMs),
        length: fl.filter(region.length, timeMs),
      }
      tr.last = smoothed
      tr.lastSeen = timeMs
      out.push({ ...smoothed, key, alpha: 1 })
    }
    for (const [key, tr] of this.tracks) {
      if (seen.has(key)) continue
      const age = timeMs - tr.lastSeen
      if (age > HOLD_MS + FADE_MS) {
        this.tracks.delete(key)
        continue
      }
      const alpha = age <= HOLD_MS ? 1 : 1 - (age - HOLD_MS) / FADE_MS
      out.push({ ...tr.last, key, alpha: Math.max(0, alpha) })
    }
    return out
  }

  reset() {
    this.tracks.clear()
  }
}
