import { FINGERS, type Finger, type Handedness } from './landmarks'

/**
 * Per-finger adjustments applied on top of the estimated nail geometry.
 * Width/length are multipliers; along/across are shifts in units of the nail's own
 * length/width; rotation is in degrees. "Across" is mirrored for left hands so it keeps
 * the same anatomical meaning on both hands.
 */
export interface FingerCalibration {
  width: number
  length: number
  along: number
  across: number
  rotation: number
}

export type Calibration = Record<Finger, FingerCalibration>

export const CALIBRATION_LIMITS = {
  width: { min: 0.5, max: 1.6, step: 0.02 },
  length: { min: 0.5, max: 1.6, step: 0.02 },
  along: { min: -0.6, max: 0.6, step: 0.02 },
  across: { min: -0.6, max: 0.6, step: 0.02 },
  rotation: { min: -30, max: 30, step: 1 },
} as const

export const NEUTRAL: FingerCalibration = { width: 1, length: 1, along: 0, across: 0, rotation: 0 }

export function defaultCalibration(): Calibration {
  return Object.fromEntries(FINGERS.map((f) => [f, { ...NEUTRAL }])) as Calibration
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

export function clampFinger(c: Partial<FingerCalibration>): FingerCalibration {
  const L = CALIBRATION_LIMITS
  const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
  return {
    width: clamp(num(c.width, 1), L.width.min, L.width.max),
    length: clamp(num(c.length, 1), L.length.min, L.length.max),
    along: clamp(num(c.along, 0), L.along.min, L.along.max),
    across: clamp(num(c.across, 0), L.across.min, L.across.max),
    rotation: clamp(num(c.rotation, 0), L.rotation.min, L.rotation.max),
  }
}

/** Validates untrusted data (localStorage, backups). Unknown fingers/fields are dropped. */
export function sanitizeCalibration(raw: unknown): Calibration {
  const out = defaultCalibration()
  if (!raw || typeof raw !== 'object') return out
  for (const f of FINGERS) {
    const v = (raw as Record<string, unknown>)[f]
    if (v && typeof v === 'object') out[f] = clampFinger(v as Partial<FingerCalibration>)
  }
  return out
}

export const isNeutral = (c: FingerCalibration) =>
  c.width === 1 && c.length === 1 && c.along === 0 && c.across === 0 && c.rotation === 0

/** A nail region in image pixels. `angle` is the direction from cuticle to free edge (radians). */
export interface NailRegion {
  finger: Finger
  cx: number
  cy: number
  angle: number
  width: number
  length: number
  /** 0..1 — lower for foreshortened or side-on fingers */
  confidence: number
}

export function applyCalibration(r: NailRegion, c: FingerCalibration, handedness: Handedness = 'Right'): NailRegion {
  const width = r.width * c.width
  const length = r.length * c.length
  const ux = Math.cos(r.angle)
  const uy = Math.sin(r.angle)
  // perpendicular, mirrored for left hands
  const side = handedness === 'Left' ? -1 : 1
  const px = -uy * side
  const py = ux * side
  return {
    ...r,
    width,
    length,
    cx: r.cx + ux * c.along * length + px * c.across * width,
    cy: r.cy + uy * c.along * length + py * c.across * width,
    angle: r.angle + (c.rotation * Math.PI) / 180,
  }
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/**
 * Inverse of applyCalibration: given the raw estimate and the region the user adjusted
 * by hand, returns the calibration that maps one to the other (clamped to the limits).
 */
export function deriveCalibration(estimate: NailRegion, adjusted: NailRegion, handedness: Handedness = 'Right'): FingerCalibration {
  const width = adjusted.width / estimate.width
  const length = adjusted.length / estimate.length
  const rotation = (wrap(adjusted.angle - estimate.angle) * 180) / Math.PI
  // shifts are measured along the estimate's axes, in units of the adjusted size
  const ux = Math.cos(estimate.angle)
  const uy = Math.sin(estimate.angle)
  const side = handedness === 'Left' ? -1 : 1
  const px = -uy * side
  const py = ux * side
  const dx = adjusted.cx - estimate.cx
  const dy = adjusted.cy - estimate.cy
  const L = CALIBRATION_LIMITS
  // snap to the slider steps (and turn -0 into 0) so an untouched nail stays exactly neutral
  const snap = (v: number, step: number) => {
    const r = Math.round(v / step) * step
    return Math.abs(r) < 1e-9 ? 0 : Number(r.toFixed(4))
  }
  return clampFinger({
    width: snap(width, L.width.step),
    length: snap(length, L.length.step),
    rotation: snap(rotation, L.rotation.step),
    along: snap((dx * ux + dy * uy) / adjusted.length, L.along.step),
    across: snap((dx * px + dy * py) / adjusted.width, L.across.step),
  })
}
