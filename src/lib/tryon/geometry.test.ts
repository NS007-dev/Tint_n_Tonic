import { describe, expect, it } from 'vitest'
import rightHands from './__fixtures__/right_hands.json'
import leftHands from './__fixtures__/left_hands.json'
import pointingUp from './__fixtures__/pointing_up.json'
import victory from './__fixtures__/victory.json'
import fist from './__fixtures__/fist.json'
import thumbUp from './__fixtures__/thumb_up.json'
import { FINGERS, FINGER_JOINTS, type HandObservation } from './landmarks'
import measured from './__fixtures__/finger_measurements.json'
import { DEFAULT_INSET, FREE_EDGE_T, defaultManualRegions, estimateFingerNail, estimateNails, handFacing, palmWinding } from './nailGeometry'
import { nailOutline } from './nailOutline'
import { applyCalibration, defaultCalibration, deriveCalibration } from './calibration'

/**
 * Fixtures are real MediaPipe Hand Landmarker output (tasks-vision 1.4.0, CPU) on MediaPipe's
 * own Apache-2.0 test images: backs of hands in right_hands/left_hands; palms elsewhere.
 */
type Fixture = { width: number; height: number; hands: HandObservation[] }
const fx = (f: unknown) => f as Fixture

const backs = [fx(rightHands), fx(leftHands)]
const palms = [fx(pointingUp), fx(victory), fx(fist), fx(thumbUp)]

const mirrorHand = (h: HandObservation): HandObservation => ({
  ...h,
  handedness: h.handedness === 'Left' ? 'Right' : 'Left',
  landmarks: h.landmarks.map((p) => ({ ...p, x: 1 - p.x })),
})

describe('which way the hand faces (verified on real MediaPipe output)', () => {
  it('backs of hands are "back" — nails visible', () => {
    for (const f of backs) for (const h of f.hands) expect(handFacing(h, f.width, f.height)).toBe('back')
  })
  it('palm-side images are "palm" — no nails drawn', () => {
    for (const f of palms) for (const h of f.hands) expect(handFacing(h, f.width, f.height)).toBe('palm')
  })
  it('is unaffected by mirroring (front camera): handedness and winding flip together', () => {
    for (const f of [...backs, ...palms]) for (const h of f.hands) expect(handFacing(mirrorHand(h), f.width, f.height)).toBe(handFacing(h, f.width, f.height))
  })
  it('an edge-on hand is "side"', () => {
    const h = fx(rightHands).hands[0]
    const squashed = { ...h, landmarks: h.landmarks.map((p) => ({ ...p, x: 0.5 + (p.x - 0.5) * 0.04 })) }
    expect(handFacing(squashed, 720, 382)).toBe('side')
    expect(Math.abs(palmWinding(squashed.landmarks, 720, 382).normalised)).toBeLessThan(0.08)
  })
})

describe('estimated nail regions', () => {
  it('finds all five nails on every back-of-hand', () => {
    for (const f of backs)
      for (const h of f.hands) {
        const e = estimateNails(h, f.width, f.height)
        expect(e.facing).toBe('back')
        expect(e.regions.map((r) => r.finger)).toEqual([...FINGERS])
      }
  })

  it('draws nothing when the palm faces the camera, unless overridden', () => {
    const f = fx(victory)
    expect(estimateNails(f.hands[0], f.width, f.height).regions).toEqual([])
    expect(estimateNails(f.hands[0], f.width, f.height, { ignoreFacing: true }).regions.length).toBeGreaterThan(0)
  })

  /** position of a point along DIP→TIP, in segment units (0 = DIP, 1 = TIP landmark) */
  const alongT = (h: HandObservation, finger: (typeof FINGERS)[number], f: Fixture, x: number, y: number) => {
    const j = FINGER_JOINTS[finger]
    const tip = { x: h.landmarks[j.tip].x * f.width, y: h.landmarks[j.tip].y * f.height }
    const dip = { x: h.landmarks[j.dip].x * f.width, y: h.landmarks[j.dip].y * f.height }
    const seg = Math.hypot(tip.x - dip.x, tip.y - dip.y)
    return { t: ((x - dip.x) * (tip.x - dip.x) + (y - dip.y) * (tip.y - dip.y)) / (seg * seg), seg, angle: Math.atan2(tip.y - dip.y, tip.x - dip.x) }
  }

  it('places each nail out towards the fingertip (MediaPipe\'s TIP landmark sits inside the fingertip)', () => {
    for (const f of backs)
      for (const h of f.hands)
        for (const r of estimateNails(h, f.width, f.height).regions) {
          const { t, seg, angle } = alongT(h, r.finger, f, r.cx, r.cy)
          // the old estimate was centred at 0.68 — on the lower half of the real nail
          expect(t).toBeGreaterThan(0.75)
          expect(t).toBeLessThan(1.05)
          expect(Math.cos(r.angle - angle)).toBeGreaterThan(0.999)
          // free edge past the TIP landmark, cuticle well clear of the DIP crease
          const freeEdge = t + r.length / 2 / seg
          expect(freeEdge).toBeGreaterThan(1.05)
          expect(freeEdge).toBeLessThanOrEqual(FREE_EDGE_T + 1e-9)
          expect(t - r.length / 2 / seg).toBeGreaterThan(0.45)
        }
  })

  it('fits the measured fingers: covers most of the finger width without reaching past its sides or tip', () => {
    // widths and fingertip ends measured on the white-background fixture photos (see the JSON)
    const all = { right_hands: fx(rightHands), left_hands: fx(leftHands) }
    for (const m of measured.measurements) {
      const f = all[m.fixture as keyof typeof all]
      const h = f.hands[m.hand]
      const r = estimateNails(h, f.width, f.height).regions.find((x) => x.finger === m.finger)!
      const ratio = r.width / m.fingerWidth
      expect(ratio).toBeGreaterThan(0.65) // real nail plates are ~80% of the finger width
      expect(ratio).toBeLessThan(0.9) // slightly conservative: never the full finger
      // no outline point beyond the real fingertip
      for (const [x, y] of nailOutline(r, 'oval')) expect(alongT(h, r.finger, f, x, y).t).toBeLessThan(m.tipEndT)
    }
  })

  it('shortens the nail when the finger tilts towards the camera (perspective)', () => {
    const f = fx(rightHands)
    const h = structuredClone(f.hands[0])
    const flat = estimateFingerNail(h, 'middle', f.width, f.height)!
    const j = FINGER_JOINTS.middle
    const dip = h.landmarks[j.dip]
    const tip = h.landmarks[j.tip]
    h.landmarks[j.tip] = { ...tip, x: dip.x + (tip.x - dip.x) * 0.55, y: dip.y + (tip.y - dip.y) * 0.55 }
    const tilted = estimateFingerNail(h, 'middle', f.width, f.height)!
    expect(tilted.length).toBeLessThan(flat.length * 0.75)
    expect(tilted.width).toBeCloseTo(flat.width) // width doesn't foreshorten along the finger
  })

  it('mirrors exactly with the image (front camera)', () => {
    const f = fx(rightHands)
    for (const h of f.hands) {
      const a = estimateNails(h, f.width, f.height).regions
      const b = estimateNails(mirrorHand(h), f.width, f.height).regions
      a.forEach((r, i) => {
        expect(b[i].cx).toBeCloseTo(f.width - r.cx, 6)
        expect(b[i].cy).toBeCloseTo(r.cy, 6)
        expect(b[i].width).toBeCloseTo(r.width, 6)
        expect(Math.cos(b[i].angle - (Math.PI - r.angle))).toBeCloseTo(1, 6)
      })
    }
  })

  it('is scaled by the inset (calibration-independent conservativeness)', () => {
    const f = fx(rightHands)
    const h = f.hands[0]
    const { span } = palmWinding(h.landmarks, f.width, f.height)
    for (const r of estimateNails(h, f.width, f.height).regions) {
      expect(r.width).toBeLessThan(span * 0.3)
      const loose = estimateFingerNail(h, r.finger, f.width, f.height, 1)!
      expect(r.width).toBeCloseTo(loose.width * DEFAULT_INSET, 5)
    }
  })

  it('gives every finger its own size (thumb and little finger differ from the others)', () => {
    const f = fx(rightHands)
    const rs = Object.fromEntries(estimateNails(f.hands[0], f.width, f.height).regions.map((r) => [r.finger, r]))
    expect(rs.pinky.width).toBeLessThan(rs.ring.width * 0.9)
    expect(rs.thumb.length / rs.thumb.width).toBeLessThan(rs.middle.length / rs.middle.width + 0.05)
  })

  it('skips a finger pointing at the camera (very short projected segment)', () => {
    const h = structuredClone(fx(rightHands).hands[0])
    const j = FINGER_JOINTS.index
    h.landmarks[j.tip] = { ...h.landmarks[j.dip], x: h.landmarks[j.dip].x + 0.001 }
    expect(estimateNails(h, 720, 382).regions.map((r) => r.finger)).not.toContain('index')
  })

  it('applies per-finger calibration to the drawn regions but keeps the raw estimate', () => {
    const f = fx(rightHands)
    const cal = defaultCalibration()
    cal.middle = { width: 1.3, length: 0.8, along: 0.1, across: -0.1, rotation: 10 }
    const e = estimateNails(f.hands[0], f.width, f.height, { calibration: cal })
    const raw = e.raw.find((r) => r.finger === 'middle')!
    const drawn = e.regions.find((r) => r.finger === 'middle')!
    expect(drawn.width).toBeCloseTo(raw.width * 1.3)
    expect(drawn.length).toBeCloseTo(raw.length * 0.8)
    expect(drawn.angle - raw.angle).toBeCloseTo((10 * Math.PI) / 180)
    // other fingers untouched
    expect(e.regions.find((r) => r.finger === 'ring')).toEqual(e.raw.find((r) => r.finger === 'ring'))
  })

  it('default manual placement gives five nails inside the image', () => {
    const regions = defaultManualRegions(800, 600)
    expect(regions).toHaveLength(5)
    for (const r of regions) {
      expect(r.cx).toBeGreaterThan(0)
      expect(r.cx).toBeLessThan(800)
      expect(r.cy).toBeGreaterThan(0)
      expect(r.cy).toBeLessThan(600)
    }
  })
})

describe('calibration maths', () => {
  const base = { finger: 'index' as const, cx: 100, cy: 200, angle: -Math.PI / 2, width: 20, length: 30, confidence: 1 }

  it('derive is the inverse of apply (both hands)', () => {
    for (const handedness of ['Right', 'Left'] as const) {
      const c = { width: 1.2, length: 0.9, along: 0.14, across: -0.2, rotation: 12 } // on-step values (derived values snap to slider steps)
      const adjusted = applyCalibration(base, c, handedness)
      const d = deriveCalibration(base, adjusted, handedness)
      expect(d.width).toBeCloseTo(1.2)
      expect(d.length).toBeCloseTo(0.9)
      expect(d.along).toBeCloseTo(0.14)
      expect(d.across).toBeCloseTo(-0.2)
      expect(d.rotation).toBe(12)
    }
  })

  it('"across" is mirrored for left hands so it means the same side anatomically', () => {
    const c = { width: 1, length: 1, along: 0, across: 0.3, rotation: 0 }
    const r = applyCalibration(base, c, 'Right')
    const l = applyCalibration(base, c, 'Left')
    expect(r.cx - base.cx).toBeCloseTo(-(l.cx - base.cx))
  })

  it('derived values are clamped to the slider limits', () => {
    const d = deriveCalibration(base, { ...base, width: 400, cx: 900 })
    expect(d.width).toBe(1.6)
    expect(Math.abs(d.across)).toBeLessThanOrEqual(0.6)
  })
})
