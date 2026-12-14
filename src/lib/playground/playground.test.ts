import { describe, expect, it } from 'vitest'
import type { Finish, OpacityLevel, Polish } from '../../data/types'
import { colorDistance, colorFamily, hexToHsl } from '../color'
import { compositeColor, resolveLayers } from '../layering/compose'
import { seededRandom } from '../random'
import { FEATURED_PALETTES, paletteOfTheDay } from '../../data/palettes'
import { MOODS, SEASONAL_PALETTES, filterPalettes, playgroundPalettes, surprisePalette } from '../../data/playgroundPalettes'
import { CLOSE_DE, LAYERED_MAX_DE, MAX_DE, findDupes, findLayeredDupes, findSingleDupes, isTopper, tierFor } from './dupes'
import { FINGER_COUNT, SKITTLE_MODES, formatLocked, formatNails, generateSkittle, parseLocked, parseMode, parseNails, pickRandom } from './generators'
import { ownedCount, playgroundPool } from './pool'

let n = 0
const P = (hex: string, over: Partial<Polish> & { finish?: Finish; opacity?: OpacityLevel } = {}): Polish => ({
  id: over.id ?? `p${++n}`,
  brand: 'Test',
  name: over.name ?? hex,
  hex,
  finish: 'creme',
  opacity: 'opaque',
  coats: 2,
  notes: '',
  favourite: false,
  isDemo: false,
  createdAt: 0,
  updatedAt: 0,
  ...over,
})

// ---------------- pool ----------------
describe('playground pool follows "Show samples"', () => {
  const own = P('#AA0000')
  const sample = P('#00AA00', { isDemo: true })
  it('hides samples unless shown, and keeps the isDemo flag for labelling', () => {
    expect(playgroundPool([own, sample], false)).toEqual([own])
    const shown = playgroundPool([own, sample], true)
    expect(shown.find((p) => p.isDemo)).toBe(sample)
    expect(ownedCount(shown)).toBe(1)
  })
})

// ---------------- dupes ----------------
describe('dupe finder: single bottles', () => {
  it('tiers: close (same finish), close but different finish, approximate; far colours left out', () => {
    expect(tierFor(1, true)).toBe('close')
    expect(tierFor(1, null)).toBe('close')
    expect(tierFor(1, false)).toBe('close-other-finish')
    expect(tierFor(CLOSE_DE + 1, true)).toBe('approximate')
    expect(tierFor(MAX_DE, true)).toBeNull()
  })

  it('sorts by ΔE, excludes the target itself, and reports finish differences', () => {
    const target = P('#9B1B30', { id: 'target', finish: 'creme' })
    const twin = P('#9C1C31', { id: 'twin', finish: 'creme' })
    const shimmerTwin = P('#9A1A2F', { id: 'shim', finish: 'shimmer' })
    const cousin = P('#B8475A', { id: 'cousin' })
    const far = P('#2244AA', { id: 'far' })
    const res = findSingleDupes({ hex: target.hex, finish: target.finish, excludeId: target.id }, [target, far, cousin, shimmerTwin, twin])
    expect(res.map((r) => r.polish.id)).not.toContain('target')
    expect(res.map((r) => r.polish.id)).not.toContain('far')
    for (let i = 1; i < res.length; i++) expect(res[i].dE).toBeGreaterThanOrEqual(res[i - 1].dE)
    expect(res.find((r) => r.polish.id === 'twin')!.tier).toBe('close')
    expect(res.find((r) => r.polish.id === 'shim')!.tier).toBe('close-other-finish')
    const c = res.find((r) => r.polish.id === 'cousin')!
    expect(c.dE).toBeGreaterThanOrEqual(CLOSE_DE)
    expect(c.dE).toBeLessThan(MAX_DE)
    expect(c.tier).toBe('approximate')
  })

  it('a typed colour has no finish: matches are judged on colour only', () => {
    const res = findSingleDupes({ hex: '#9B1B30' }, [P('#9B1B30', { finish: 'glitter' })])
    expect(res[0]).toMatchObject({ tier: 'close', sameFinish: null })
  })

  it('prefers an owned bottle over an equally close sample, and keeps the sample flagged', () => {
    const sample = P('#336699', { id: 's', isDemo: true })
    const own = P('#336699', { id: 'o' })
    const res = findSingleDupes({ hex: '#336699' }, [sample, own])
    expect(res.map((r) => r.polish.id)).toEqual(['o', 's'])
    expect(res[1].polish.isDemo).toBe(true)
  })
})

describe('dupe finder: layered suggestions (simulated)', () => {
  const base = P('#F4F1EE', { id: 'base', name: 'Milk' })
  const jelly = P('#C2123F', { id: 'jelly', finish: 'jelly', opacity: 'semi-sheer' })
  const farA = P('#1E5AA8', { id: 'farA' })
  const farB = P('#2E7D32', { id: 'farB' })

  it('finds a base + topper stack whose simulated colour matches when no bottle does', () => {
    const layers = [
      { polishId: 'base', opacity: 1, coats: base.coats, finish: base.finish, visible: true },
      { polishId: 'jelly', opacity: 1, coats: 1, finish: jelly.finish, visible: true },
    ]
    const pool = [base, jelly, farA, farB]
    const target = compositeColor(resolveLayers(layers, (id) => pool.find((p) => p.id === id)))
    const { singles, layered } = findDupes({ hex: target }, pool)
    expect(layered[0]).toMatchObject({ base: { id: 'base' }, topper: { id: 'jelly' }, topperCoats: 1 })
    expect(layered[0].dE).toBeLessThan(0.5)
    expect(layered[0].resultHex).toBe(target)
    expect(layered[0].layers.map((l) => l.polishId)).toEqual(['base', 'jelly'])
    expect(layered[0].dE).toBeLessThan(singles[0]?.dE ?? Infinity)
  })

  it('never suggests a stack whose simulated colour is far off', () => {
    for (const hex of ['#E07090', '#F5E663', '#40B0A0', '#7A4E3A'])
      for (const m of findLayeredDupes({ hex }, [base, jelly, farA, farB], null)) expect(m.dE).toBeLessThan(LAYERED_MAX_DE)
  })

  it('suggests nothing when a single bottle is already as good', () => {
    expect(findLayeredDupes({ hex: farA.hex }, [base, jelly, farA, farB], 0)).toEqual([])
  })

  it('needs a topper (jelly, sheer, glitter, shimmer or a sheer opacity)', () => {
    expect(isTopper(jelly)).toBe(true)
    expect(isTopper(farA)).toBe(false)
    expect(findLayeredDupes({ hex: '#E07090' }, [base, farA, farB], null)).toEqual([])
  })

  it('stays fast on a large stash (300 bottles)', () => {
    const r = seededRandom('perf')
    const hex = () => '#' + [0, 0, 0].map(() => Math.floor(r() * 256).toString(16).padStart(2, '0')).join('')
    const finishes: Finish[] = ['creme', 'jelly', 'shimmer', 'sheer', 'glitter', 'metallic']
    const pool = Array.from({ length: 300 }, (_, i) => P(hex(), { finish: finishes[i % finishes.length], opacity: i % 3 ? 'opaque' : 'semi-sheer' }))
    const t0 = performance.now()
    const res = findDupes({ hex: '#B04A6A' }, pool)
    const ms = performance.now() - t0
    expect(ms).toBeLessThan(400)
    expect(res.singles.length).toBeGreaterThan(0)
  })
})

// ---------------- generators ----------------
const rainbow = [
  '#C62828', '#E53935', '#AD1457', '#F48FB1', '#FFCDD2', // reds/pinks
  '#EF6C00', '#FFB74D', '#FDD835', '#2E7D32', '#81C784', // orange/yellow/green
  '#1565C0', '#90CAF9', '#6A1B9A', '#CE93D8', '#5D4037', // blue/purple/brown
  '#212121', '#9E9E9E', '#FAFAFA', '#E2C2AE', '#B71C1C',
].map((hex, i) => P(hex, { id: `r${i}`, favourite: i % 4 === 0, finish: i % 5 === 0 ? 'shimmer' : 'creme' }))

describe('random pick', () => {
  it('is reproducible from its seed, respects filters and avoids repeating the previous pick', () => {
    expect(pickRandom(rainbow, {}, 'abc')).toBe(pickRandom(rainbow, {}, 'abc'))
    const fav = pickRandom(rainbow, { favouritesOnly: true }, 'x')!
    expect(fav.favourite).toBe(true)
    expect(pickRandom(rainbow, { finish: 'shimmer' }, 'y')!.finish).toBe('shimmer')
    const red = pickRandom(rainbow, { family: 'red' }, 'z')!
    expect(colorFamily(red.hex)).toBe('red')
    const first = pickRandom(rainbow, {}, 's1')!
    for (const seed of ['a', 'b', 'c', 'd']) expect(pickRandom(rainbow, {}, seed, first.id)!.id).not.toBe(first.id)
    expect(pickRandom(rainbow, { family: 'green', finish: 'glitter' }, 'q')).toBeNull()
  })
})

describe('skittle generator', () => {
  const ids = (r: ReturnType<typeof generateSkittle>) => (r.ok ? r.ids : [])

  it('every mode gives five different shades from the pool, reproducibly', () => {
    for (const mode of SKITTLE_MODES) {
      const a = generateSkittle(rainbow, mode, 'seed-1')
      expect(a.ok).toBe(true)
      expect(ids(a)).toHaveLength(FINGER_COUNT)
      expect(new Set(ids(a)).size).toBe(FINGER_COUNT)
      for (const id of ids(a)) expect(rainbow.some((p) => p.id === id)).toBe(true)
      expect(generateSkittle(rainbow, mode, 'seed-1')).toEqual(a)
    }
    const many = new Set(['1', '2', '3', '4', '5', '6'].map((s) => ids(generateSkittle(rainbow, 'random', s)).join()))
    expect(many.size).toBeGreaterThan(3)
  })

  it('locked fingers never change when the others are rerolled (all modes, many seeds)', () => {
    const locked = ['r3', null, 'r10', null, null]
    for (const mode of SKITTLE_MODES)
      for (let s = 0; s < 25; s++) {
        const r = ids(generateSkittle(rainbow, mode, `s${s}`, locked))
        expect(r[0]).toBe('r3')
        expect(r[2]).toBe('r10')
        expect(new Set(r).size).toBe(FINGER_COUNT) // never repeats a locked shade
      }
    expect(ids(generateSkittle(rainbow, 'random', 'x', ['r1', 'r2', 'r3', 'r4', 'r5']))).toEqual(['r1', 'r2', 'r3', 'r4', 'r5'])
  })

  it('reports too few polishes instead of repeating shades', () => {
    expect(generateSkittle(rainbow.slice(0, 4), 'random', 'x')).toEqual({ ok: false, reason: 'too-few', available: 4, needed: 5 })
    expect(generateSkittle(rainbow.slice(0, 4), 'random', 'x', ['r0', 'r1'])).toEqual({ ok: false, reason: 'too-few', available: 2, needed: 3 })
    expect(generateSkittle([], 'contrast', 'x').ok).toBe(false)
  })

  it('monochrome stays in one colour family when the stash allows', () => {
    const reds = ['#B71C1C', '#C62828', '#D32F2F', '#8E0000', '#E53935', '#9A1B1B'].map((hex, i) => P(hex, { id: `red${i}` }))
    const pool = [...reds, ...rainbow.filter((p) => colorFamily(p.hex) !== 'red')]
    for (let s = 0; s < 10; s++) {
      const r = ids(generateSkittle(pool, 'monochrome', `m${s}`, ['red0', null, null, null, null]))
      for (const id of r) expect(colorFamily(pool.find((p) => p.id === id)!.hex)).toBe('red')
    }
  })

  it('gradient runs light → dark from thumb to little finger', () => {
    const blues = ['#E3F2FD', '#90CAF9', '#42A5F5', '#1E88E5', '#1565C0', '#0D47A1', '#BBDEFB'].map((hex, i) => P(hex, { id: `b${i}` }))
    for (let s = 0; s < 10; s++) {
      const r = ids(generateSkittle([...blues, ...rainbow], 'gradient', `g${s}`, ['b3', null, null, null, null]))
      const pool = [...blues, ...rainbow]
      const light = r.slice(1).map((id) => hexToHsl(pool.find((p) => p.id === id)!.hex).l)
      for (let i = 1; i < light.length; i++) expect(light[i]).toBeLessThanOrEqual(light[i - 1])
    }
  })

  it('close hues stay near the anchor; contrast spreads shades further apart than close hues', () => {
    const pinks = ['#F06292', '#EC407A', '#F48FB1', '#D81B60', '#F8BBD0', '#E91E63'].map((hex, i) => P(hex, { id: `pk${i}` }))
    const pool = [...pinks, ...rainbow]
    const minPair = (list: string[]) => {
      let m = Infinity
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) m = Math.min(m, colorDistance(pool.find((p) => p.id === list[i])!.hex, pool.find((p) => p.id === list[j])!.hex))
      return m
    }
    let closeSum = 0
    let contrastSum = 0
    for (let s = 0; s < 10; s++) {
      const close = ids(generateSkittle(pool, 'analogous', `a${s}`, ['pk0', null, null, null, null]))
      for (const id of close) expect(Math.min(Math.abs(hexToHsl(pool.find((p) => p.id === id)!.hex).h - 340), 360 - Math.abs(hexToHsl(pool.find((p) => p.id === id)!.hex).h - 340))).toBeLessThan(40)
      closeSum += minPair(close)
      contrastSum += minPair(ids(generateSkittle(pool, 'contrast', `c${s}`, ['pk0', null, null, null, null])))
    }
    expect(contrastSum).toBeGreaterThan(closeSum * 2)
  })
})

describe('URL state for reproducible results', () => {
  it('round-trips nails, locks and mode, ignoring junk', () => {
    const nails = ['a', null, 'c', 'd', null]
    expect(parseNails(formatNails(nails))).toEqual(nails)
    expect(parseNails(null)).toEqual([null, null, null, null, null])
    expect(parseNails('x,y,z,w,v,extra')).toEqual(['x', 'y', 'z', 'w', 'v'])
    expect([...parseLocked('0,3,9,-1,abc,3')].sort()).toEqual([0, 3])
    expect(formatLocked(new Set([3, 0]))).toBe('0,3')
    expect(parseMode('gradient')).toBe('gradient')
    expect(parseMode('nonsense')).toBe('random')
  })
})

// ---------------- palettes ----------------
describe('palettes', () => {
  it('leaves the dashboard palette list (and so the palette of the day) unchanged', () => {
    expect(FEATURED_PALETTES.map((p) => p.id)).toEqual(['patisserie', 'opera', 'orchard', 'lido', 'letters', 'frost', 'garden'])
    expect(paletteOfTheDay(new Date(2026, 11, 13)).id).toBe(FEATURED_PALETTES[Math.floor(Date.UTC(2026, 11, 13) / 86_400_000) % 7].id)
    for (const s of SEASONAL_PALETTES) expect(FEATURED_PALETTES.some((f) => f.id === s.id)).toBe(false)
  })

  it('combines seasonal and tagged featured palettes, filterable by season and mood', () => {
    const all = playgroundPalettes()
    expect(new Set(all.map((p) => p.id)).size).toBe(all.length)
    expect(all).toHaveLength(SEASONAL_PALETTES.length + FEATURED_PALETTES.length)
    for (const p of all) for (const c of p.colors) expect(c).toMatch(/^#[0-9A-F]{6}$/i)
    for (const mood of MOODS) expect(filterPalettes(all, { mood }).length).toBeGreaterThan(0)
    const winterCosy = filterPalettes(all, { season: 'winter', mood: 'cosy' })
    expect(winterCosy.map((p) => p.id)).toEqual(['advent'])
  })

  it('"Surprise me" is reproducible and avoids the current palette', () => {
    const all = playgroundPalettes()
    expect(surprisePalette(all, 'k')).toBe(surprisePalette(all, 'k'))
    for (const seed of ['1', '2', '3']) expect(surprisePalette(all, seed, 'opera')!.id).not.toBe('opera')
    expect(surprisePalette([], 'x')).toBeNull()
  })
})
