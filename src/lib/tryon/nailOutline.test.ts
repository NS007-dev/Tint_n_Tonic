import { describe, expect, it } from 'vitest'
import { NAIL_SHAPES } from '../preferences'
import { FINGERS } from './landmarks'
import { nailOutline, nailOutlineLocal, outlineToSvgPath, pointInPolygon, polygonArea, type Point } from './nailOutline'

const W = 40
const L = 46

/** half-width of the outline at height y (local frame), by scanning the polygon edges */
function halfWidthAt(pts: readonly Point[], y: number) {
  let max = 0
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [x1, y1] = pts[j]
    const [x2, y2] = pts[i]
    if ((y1 - y) * (y2 - y) <= 0 && y1 !== y2) max = Math.max(max, Math.abs(x1 + ((y - y1) * (x2 - x1)) / (y2 - y1)))
  }
  return max
}

describe('natural nail outline', () => {
  it('stays inside its region box for every shape and finger (never larger than the estimate)', () => {
    for (const shape of NAIL_SHAPES)
      for (const finger of FINGERS)
        for (const [w, l] of [[W, L], [30, 20], [20, 60]]) {
          for (const [x, y] of nailOutlineLocal(w, l, shape, finger)) {
            expect(Math.abs(x)).toBeLessThanOrEqual(w / 2 + 1e-9)
            expect(Math.abs(y)).toBeLessThanOrEqual(l / 2 + 1e-9)
          }
        }
  })

  it('fills most of the region (the old swatch path filled only ~60% of it)', () => {
    for (const finger of FINGERS) {
      const fill = polygonArea(nailOutlineLocal(W, L, 'oval', finger)) / (W * L)
      expect(fill).toBeGreaterThan(0.72)
      expect(fill).toBeLessThan(0.95)
    }
  })

  it('is tapered: narrower at the cuticle than towards the free edge', () => {
    for (const finger of FINGERS) {
      const pts = nailOutlineLocal(W, L, 'oval', finger)
      const nearCuticle = halfWidthAt(pts, L / 2 - W * 0.25)
      const widest = Math.max(...pts.map(([x]) => Math.abs(x)))
      expect(nearCuticle).toBeLessThan(widest * 0.95)
      expect(widest).toBeCloseTo(W / 2, 0)
    }
  })

  it('has an arched (rounded) cuticle end, not a flat edge with corners', () => {
    const pts = nailOutlineLocal(W, L, 'square', 'index')
    const lowest = Math.max(...pts.map(([, y]) => y))
    const centreBottom = pts.filter(([x]) => Math.abs(x) < W * 0.08).map(([, y]) => y)
    expect(Math.max(...centreBottom)).toBeCloseTo(lowest, 5) // the deepest point is in the middle
    expect(pointInPolygon(W * 0.45, L / 2 - 0.5, pts)).toBe(false) // corners are cut away
  })

  it('free edge follows the chosen shape', () => {
    const cornerY = (shape: (typeof NAIL_SHAPES)[number]) => {
      const pts = nailOutlineLocal(W, L, shape, 'middle')
      return Math.min(...pts.filter(([x]) => Math.abs(x) > W * 0.3).map(([, y]) => y))
    }
    // square corners reach almost to the free edge; oval and almond round them off
    expect(cornerY('square')).toBeLessThan(cornerY('oval'))
    expect(cornerY('oval')).toBeLessThan(cornerY('almond'))
    // stiletto ends in a point: much narrower near the tip than square
    const narrowTip = (shape: (typeof NAIL_SHAPES)[number]) => halfWidthAt(nailOutlineLocal(W, L, shape, 'middle'), -L / 2 + 2)
    expect(narrowTip('stiletto')).toBeLessThan(narrowTip('square') * 0.5)
    // coffin has a flat, narrowed tip
    expect(halfWidthAt(nailOutlineLocal(W, L, 'coffin', 'middle'), -L / 2 + 0.3)).toBeLessThan(W * 0.4)
  })

  it('keeps separate proportions per finger (thumb broader at the cuticle)', () => {
    const at = (finger: (typeof FINGERS)[number]) => halfWidthAt(nailOutlineLocal(W, L, 'oval', finger), L / 2 - W * 0.22)
    expect(at('thumb')).toBeGreaterThan(at('index'))
    expect(at('pinky')).toBeLessThan(at('index'))
  })

  it('places the outline in the image along the finger direction', () => {
    for (const angle of [-Math.PI / 2, 0, 0.7, Math.PI - 0.2]) {
      const r = { finger: 'ring' as const, cx: 200, cy: 150, angle, width: 30, length: 36, confidence: 1 }
      const pts = nailOutline(r, 'oval')
      expect(pointInPolygon(200, 150, pts)).toBe(true)
      // the point furthest along the finger is the free edge, ~length/2 from the centre
      const along = pts.map(([x, y]) => (x - 200) * Math.cos(angle) + (y - 150) * Math.sin(angle))
      expect(Math.max(...along)).toBeCloseTo(18, 0)
      expect(Math.min(...along)).toBeCloseTo(-18, 0)
      // well inside the region across the finger
      const across = pts.map(([x, y]) => Math.abs(-(x - 200) * Math.sin(angle) + (y - 150) * Math.cos(angle)))
      expect(Math.max(...across)).toBeLessThanOrEqual(15 + 1e-9)
    }
  })

  it('serialises to an SVG path', () => {
    const d = outlineToSvgPath(nailOutlineLocal(W, L, 'oval', 'index'))
    expect(d.startsWith('M')).toBe(true)
    expect(d.endsWith('Z')).toBe(true)
  })
})
