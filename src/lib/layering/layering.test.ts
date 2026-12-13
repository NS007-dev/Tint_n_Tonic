import { beforeAll, describe, expect, it } from 'vitest'
import type { CombinationLayer, Finish, Polish } from '../../data/types'
import { colorDistance, hexToHsl } from '../color'
import { NAIL_BED } from '../nailShapes'
import { builtUpCoverage, compositeColor, glitterFlakeCount, layerAlpha, resolveLayers } from './compose'
import { drawLayeredNail } from './render'

const polish = (id: string, hex: string, over: Partial<Polish> = {}): Polish => ({
  id,
  brand: 'Test',
  name: id,
  hex,
  finish: 'creme',
  opacity: 'opaque',
  coats: 2,
  notes: '',
  favourite: false,
  isDemo: false,
  createdAt: 1,
  updatedAt: 1,
  ...over,
})

const stash = new Map<string, Polish>([
  ['white', polish('white', '#FFFFFF')],
  ['black', polish('black', '#111111')],
  ['red-creme', polish('red-creme', '#C0182F')],
  ['pink-sheer', polish('pink-sheer', '#F06A9A', { finish: 'sheer', opacity: 'sheer' })],
  ['red-jelly', polish('red-jelly', '#B0102A', { finish: 'jelly', opacity: 'buildable' })],
  ['gold-glitter', polish('gold-glitter', '#F4EFE6', { finish: 'glitter', opacity: 'sheer', secondaryHex: '#D4AF37' })],
])
const get = (id: string) => stash.get(id)
const layer = (polishId: string, over: Partial<CombinationLayer> = {}): CombinationLayer => ({
  polishId,
  opacity: 1,
  coats: 2,
  finish: (stash.get(polishId)?.finish ?? 'creme') as Finish,
  visible: true,
  ...over,
})
const result = (layers: CombinationLayer[], topCoat: 'none' | 'glossy' | 'matte' = 'none') => compositeColor(resolveLayers(layers, get), topCoat)

describe('coverage model', () => {
  it('builds up with coats and never exceeds 1', () => {
    expect(builtUpCoverage(0.3, 1)).toBeCloseTo(0.3)
    expect(builtUpCoverage(0.3, 2)).toBeCloseTo(0.51)
    expect(builtUpCoverage(0.3, 5)).toBeLessThan(1)
    expect(builtUpCoverage(0.3, 3)).toBeGreaterThan(builtUpCoverage(0.3, 2))
  })
  it('scales with the opacity slider and respects finish caps', () => {
    expect(layerAlpha('opaque', 'creme', 2, 0.5)).toBeCloseTo(layerAlpha('opaque', 'creme', 2, 1) / 2)
    expect(layerAlpha('opaque', 'creme', 2, 0)).toBe(0)
    // an "opaque" bottle used as a sheer finish behaves sheer
    expect(layerAlpha('opaque', 'sheer', 1, 1)).toBeLessThan(layerAlpha('opaque', 'creme', 1, 1))
    expect(layerAlpha('opaque', 'jelly', 1, 1)).toBeLessThan(layerAlpha('opaque', 'creme', 1, 1))
  })
})

describe('compositing', () => {
  it('two coats of an opaque creme essentially hide what is underneath', () => {
    expect(colorDistance(result([layer('black'), layer('red-creme')]), '#C0182F')).toBeLessThan(3)
    expect(colorDistance(result([layer('white'), layer('red-creme')]), '#C0182F')).toBeLessThan(3)
  })

  it('a sheer lets the base show through, more coats get closer to the bottle', () => {
    const overWhite = result([layer('white'), layer('pink-sheer', { coats: 1 })])
    const overBlack = result([layer('black'), layer('pink-sheer', { coats: 1 })])
    expect(colorDistance(overWhite, overBlack)).toBeGreaterThan(30)
    const one = result([layer('white'), layer('pink-sheer', { coats: 1 })])
    const four = result([layer('white'), layer('pink-sheer', { coats: 4 })])
    expect(colorDistance(four, '#F06A9A')).toBeLessThan(colorDistance(one, '#F06A9A'))
  })

  it('layer order matters', () => {
    expect(colorDistance(result([layer('white'), layer('red-creme')]), result([layer('red-creme'), layer('white')]))).toBeGreaterThan(20)
  })

  it('hidden layers and 0% opacity have no effect', () => {
    const base = result([layer('white')])
    expect(result([layer('white'), layer('red-creme', { visible: false })])).toBe(base)
    expect(result([layer('white'), layer('red-creme', { opacity: 0 })])).toBe(base)
  })

  it('opacity slider moves the result between the layers', () => {
    const half = result([layer('white'), layer('red-creme', { opacity: 0.5 })])
    expect(colorDistance(half, '#FFFFFF')).toBeGreaterThan(10)
    expect(colorDistance(half, '#C0182F')).toBeGreaterThan(10)
  })

  it('a jelly deepens a light base more than plain alpha would (multiply component)', () => {
    const asJelly = result([layer('white'), layer('red-jelly', { coats: 1 })])
    const asCreme = result([layer('white'), layer('red-jelly', { coats: 1, finish: 'sheer' })])
    expect(hexToHsl(asJelly).l).toBeLessThan(hexToHsl(asCreme).l)
  })

  it('matte top coat lightens/flattens slightly; glossy does not change the colour estimate', () => {
    const layers = [layer('red-creme')]
    expect(result(layers, 'glossy')).toBe(result(layers, 'none'))
    expect(result(layers, 'matte')).not.toBe(result(layers, 'none'))
    expect(hexToHsl(result(layers, 'matte')).l).toBeGreaterThan(hexToHsl(result(layers, 'none')).l)
  })

  it('missing polishes are flagged, not drawn, and do not crash', () => {
    const r = resolveLayers([layer('white'), layer('deleted-id')], get)
    expect(r[1]).toMatchObject({ missing: true, drawn: false, polish: null })
    expect(compositeColor(r)).toBe(result([layer('white')]))
  })

  it('an empty stack is the bare nail', () => {
    expect(result([])).toBe(NAIL_BED)
  })

  it('glitter flake count grows with coats and opacity', () => {
    expect(glitterFlakeCount(3, 1)).toBeGreaterThan(glitterFlakeCount(1, 1))
    expect(glitterFlakeCount(2, 1)).toBeGreaterThan(glitterFlakeCount(2, 0.3))
  })
})

// ---------- renderer: run against a recording mock 2D context ----------

class MockPath2D {
  constructor(public d?: string) {}
}

function mockContext() {
  const calls: string[] = []
  const gradient = { addColorStop: () => {} }
  const target: Record<string, unknown> = { globalAlpha: 1, globalCompositeOperation: 'source-over', fillStyle: '', strokeStyle: '', lineWidth: 1 }
  const ctx = new Proxy(target, {
    get(t, prop: string) {
      if (prop in t) return t[prop]
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => gradient
      return (..._args: unknown[]) => {
        calls.push(prop)
      }
    },
    set(t, prop: string, value) {
      t[prop] = value
      if (prop === 'globalCompositeOperation' && value !== 'source-over') calls.push(`op:${value}`)
      return true
    },
  })
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls }
}

describe('canvas renderer', () => {
  beforeAll(() => {
    ;(globalThis as unknown as { Path2D: typeof MockPath2D }).Path2D = MockPath2D
  })
  const draw = (layers: CombinationLayer[], topCoat: 'none' | 'glossy' | 'matte' = 'glossy') => {
    const { ctx, calls } = mockContext()
    const log = drawLayeredNail(ctx, resolveLayers(layers, get), { topCoat, shape: 'almond', width: 120, height: 180 })
    return { log, calls }
  }

  it('draws bed → layers in order → curvature → top coat → rim', () => {
    const { log } = draw([layer('white'), layer('red-jelly'), layer('gold-glitter')])
    expect(log[0]).toBe('bed')
    expect(log.indexOf('layer:creme')).toBeLessThan(log.indexOf('layer:jelly'))
    expect(log.indexOf('layer:jelly')).toBeLessThan(log.indexOf('layer:glitter'))
    expect(log.slice(-3)).toEqual(['curvature', 'topcoat:glossy', 'rim'])
  })

  it('skips hidden and missing layers', () => {
    const { log } = draw([layer('white'), layer('red-creme', { visible: false }), layer('gone')])
    expect(log.filter((l) => l.startsWith('layer:'))).toEqual(['layer:creme'])
  })

  it.each([
    ['shimmer', /^particles:\d+$/],
    ['glitter', /^flakes:\d+$/],
    ['pearl', /^sheen:pearl$/],
    ['holographic', /^sheen:holo$/],
    ['magnetic', /^sheen:magnetic$/],
  ] as const)('%s adds its finish effect', (finish, pattern) => {
    const { log } = draw([layer('white', { finish })])
    expect(log.some((l) => pattern.test(l))).toBe(true)
  })

  it('creme, sheer, metallic and chrome draw the body without sparkle', () => {
    for (const finish of ['creme', 'sheer', 'metallic', 'chrome'] as const) {
      const { log } = draw([layer('red-creme', { finish })])
      expect(log).toContain(`layer:${finish}`)
      expect(log.some((l) => /^(particles|flakes|sheen):/.test(l))).toBe(false)
    }
  })

  it('jelly uses a multiply pass so it tints what is beneath', () => {
    const { calls } = draw([layer('white'), layer('red-jelly')])
    expect(calls).toContain('op:multiply')
    expect(draw([layer('white'), layer('red-creme')]).calls).not.toContain('op:multiply')
  })

  it('glitter flake count follows coats', () => {
    const flakes = (coats: number) => Number(draw([layer('gold-glitter', { coats })]).log.find((l) => l.startsWith('flakes:'))!.split(':')[1])
    expect(flakes(3)).toBeGreaterThan(flakes(1))
  })

  it('top coats render differently: glossy and none add highlights, matte does not', () => {
    const highlights = (t: 'none' | 'glossy' | 'matte') => draw([layer('red-creme')], t).calls.filter((c) => c === 'ellipse').length
    expect(highlights('glossy')).toBe(2) // specular dot + free-edge reflection
    expect(highlights('none')).toBe(1)
    expect(highlights('matte')).toBe(0)
    expect(draw([layer('red-creme')], 'matte').log).toContain('topcoat:matte')
  })
})
