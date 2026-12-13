import { FINGERS, FINGER_JOINTS, INDEX_MCP, PINKY_MCP, WRIST, type Finger, type HandObservation, type Landmark } from './landmarks'
import { applyCalibration, type Calibration, type NailRegion } from './calibration'

/**
 * ESTIMATED nail regions from hand landmarks. This is geometry, not segmentation:
 * MediaPipe gives finger joints, not nail edges, so each nail is placed on the last
 * finger segment and sized from the hand's own scale. The silhouette drawn inside the
 * region comes from nailOutline.ts (it fills the region edge to edge).
 *
 * Proportions were MEASURED on MediaPipe's own test photos (white background, so finger
 * edges can be found exactly; see docs/try-on-research.md, "Phase 4B realism pass"):
 *   - finger width ≈ 0.27 × the index–little knuckle span (little finger ≈ 0.22)
 *   - the visible fingertip ends 1.2–1.45 × the DIP→TIP distance beyond the DIP: MediaPipe's
 *     TIP landmark sits INSIDE the fingertip, so the nail's free edge lies past it.
 * A real nail plate is ~80% of the finger width. Regions stay slightly conservative
 * (DEFAULT_INSET) so polish is less likely to reach the skin; calibration refines them.
 */

/** How much of the estimated nail plate is used (0..1). Lower = more conservative. */
export const DEFAULT_INSET = 0.94

/** Finger width relative to the index–pinky knuckle span (measured on the fixtures). */
const FINGER_WIDTH_RATIO: Record<Finger, number> = {
  thumb: 0.26, // seen partly from the side when the back of the hand faces the camera
  index: 0.27,
  middle: 0.278,
  ring: 0.26,
  pinky: 0.222,
}

/** Nail-plate width as a fraction of the finger width (the thumb is seen side-on, so less). */
const NAIL_TO_FINGER: Record<Finger, number> = { thumb: 0.72, index: 0.8, middle: 0.8, ring: 0.8, pinky: 0.78 }

/** Typical plate length / width for short natural nails. */
const NAIL_ASPECT: Record<Finger, number> = { thumb: 1.0, index: 1.15, middle: 1.18, ring: 1.15, pinky: 1.1 }

/** DIP→TIP length relative to the knuckle span when the finger lies flat (measured), for foreshortening. */
const EXPECTED_SEGMENT: Record<Finger, number> = { thumb: 0.41, index: 0.355, middle: 0.37, ring: 0.34, pinky: 0.3 }

/** Where the free edge sits along DIP→TIP (1 = at the TIP landmark). Measured 1.2–1.45; kept conservative. */
export const FREE_EDGE_T = 1.2
/** The plate never covers more than this fraction of DIP→TIP (handles fingers tilted towards the camera). */
const MAX_LENGTH_T = 0.66

export type Facing = 'back' | 'palm' | 'side'

/**
 * Which way the hand faces, from the winding of wrist → index knuckle → little knuckle,
 * combined with handedness. Verified against MediaPipe output on its own test images
 * (backs: right_hands.jpg/left_hands.jpg; palms: pointing_up/victory/fist) — see nailGeometry.test.ts.
 */
export const BACK_OF_HAND_SIGN = 1

export function palmWinding(lm: Landmark[], width: number, height: number) {
  const w = lm[WRIST]
  const a = lm[INDEX_MCP]
  const b = lm[PINKY_MCP]
  const ax = (a.x - w.x) * width
  const ay = (a.y - w.y) * height
  const bx = (b.x - w.x) * width
  const by = (b.y - w.y) * height
  const cross = ax * by - ay * bx
  const span = Math.hypot((a.x - b.x) * width, (a.y - b.y) * height)
  const palmSize = Math.max(Math.hypot(ax, ay), Math.hypot(bx, by), 1)
  // normalised: ~±0.3..0.6 when flat-on, near 0 when edge-on
  return { cross, span, normalised: cross / (palmSize * palmSize) }
}

export function handFacing(hand: HandObservation, width: number, height: number): Facing {
  const { normalised } = palmWinding(hand.landmarks, width, height)
  if (Math.abs(normalised) < 0.08) return 'side'
  const sign = Math.sign(normalised) * (hand.handedness === 'Right' ? 1 : -1)
  return sign === BACK_OF_HAND_SIGN ? 'back' : 'palm'
}

export interface NailEstimate {
  facing: Facing
  /** Raw (uncalibrated) regions, for deriving calibration from manual edits */
  raw: NailRegion[]
  /** Calibrated regions to draw */
  regions: NailRegion[]
}

export interface EstimateOptions {
  calibration?: Calibration
  inset?: number
  /** Draw nails even when the palm seems to face the camera (manual override) */
  ignoreFacing?: boolean
}

export function estimateFingerNail(hand: HandObservation, finger: Finger, width: number, height: number, inset = DEFAULT_INSET): NailRegion | null {
  const lm = hand.landmarks
  const j = FINGER_JOINTS[finger]
  const tip = lm[j.tip]
  const dip = lm[j.dip]
  if (!tip || !dip) return null
  const vx = (tip.x - dip.x) * width
  const vy = (tip.y - dip.y) * height
  const seg = Math.hypot(vx, vy)
  const { span } = palmWinding(lm, width, height)
  if (span < 4 || seg < 1) return null
  // A finger pointing at the camera (or curled) has a very short projected last segment
  const foreshortening = seg / (span * EXPECTED_SEGMENT[finger])
  if (foreshortening < 0.35) return null
  const angle = Math.atan2(vy, vx)
  const nailWidth = span * FINGER_WIDTH_RATIO[finger] * NAIL_TO_FINGER[finger] * inset
  // natural proportions, shortened by perspective when the finger tilts towards the camera
  const nailLength = Math.min(nailWidth * NAIL_ASPECT[finger], seg * MAX_LENGTH_T * inset)
  // anchor the free edge just inside the fingertip, then centre the plate behind it
  const along = seg * FREE_EDGE_T - (seg * (1 - inset)) / 2 - nailLength / 2
  const ux = vx / seg
  const uy = vy / seg
  return {
    finger,
    cx: dip.x * width + ux * along,
    cy: dip.y * height + uy * along,
    angle,
    width: nailWidth,
    length: nailLength,
    confidence: Math.max(0, Math.min(1, (foreshortening - 0.35) / 0.4)) * (finger === 'thumb' ? 0.8 : 1),
  }
}

export function estimateNails(hand: HandObservation, width: number, height: number, opts: EstimateOptions = {}): NailEstimate {
  const facing = handFacing(hand, width, height)
  if (facing !== 'back' && !opts.ignoreFacing) return { facing, raw: [], regions: [] }
  const raw = FINGERS.map((f) => estimateFingerNail(hand, f, width, height, opts.inset)).filter((r): r is NailRegion => !!r)
  const regions = opts.calibration ? raw.map((r) => applyCalibration(r, opts.calibration![r.finger], hand.handedness)) : raw
  return { facing, raw, regions }
}

/** Starting positions for manual placement when no hand was found (a row across the image). */
export function defaultManualRegions(width: number, height: number): NailRegion[] {
  const unit = Math.min(width, height) * 0.06
  return FINGERS.map((finger, i) => ({
    finger,
    cx: width * (0.3 + i * 0.1),
    cy: height * (i === 0 ? 0.6 : 0.42),
    angle: -Math.PI / 2,
    width: unit * (finger === 'pinky' ? 0.85 : 1),
    length: unit * 1.35,
    confidence: 1,
  }))
}
