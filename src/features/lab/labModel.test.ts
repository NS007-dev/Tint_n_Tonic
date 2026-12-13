import { describe, expect, it } from 'vitest'
import type { Combination, Polish } from '../../data/types'
import { MAX_LAYERS, draftToInput, emptyDraft, labReducer, type LabAction, type LabDraft } from './labModel'

const polish = (id: string, over: Partial<Polish> = {}): Polish => ({
  id,
  brand: 'B',
  name: id,
  hex: '#AA3355',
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
const run = (actions: LabAction[], start: LabDraft = emptyDraft()) => actions.reduce(labReducer, start)
const ids = (d: LabDraft) => d.layers.map((l) => l.polishId)

describe('Layering Lab reducer', () => {
  it('adds layers with the polish’s own finish and coats; base is first', () => {
    const d = run([
      { type: 'set-base', polish: polish('base', { coats: 3 }) },
      { type: 'add-layer', polish: polish('jelly', { finish: 'jelly' }) },
      { type: 'add-layer', polish: polish('glitter', { finish: 'glitter', coats: 1 }) },
    ])
    expect(ids(d)).toEqual(['base', 'jelly', 'glitter'])
    expect(d.layers.map((l) => [l.finish, l.coats, l.opacity, l.visible])).toEqual([
      ['creme', 3, 1, true],
      ['jelly', 2, 1, true],
      ['glitter', 1, 1, true],
    ])
    expect(new Set(d.layers.map((l) => l.key)).size).toBe(3)
    expect(d.dirty).toBe(true)
  })

  it('set-base replaces only the first layer', () => {
    const d = run([{ type: 'set-base', polish: polish('a') }, { type: 'add-layer', polish: polish('b') }, { type: 'set-base', polish: polish('c') }])
    expect(ids(d)).toEqual(['c', 'b'])
  })

  it('removes layers', () => {
    let d = run([{ type: 'set-base', polish: polish('a') }, { type: 'add-layer', polish: polish('b') }, { type: 'add-layer', polish: polish('c') }])
    d = labReducer(d, { type: 'remove-layer', key: d.layers[1].key })
    expect(ids(d)).toEqual(['a', 'c'])
  })

  it('reorders layers and ignores moves past the ends', () => {
    let d = run([{ type: 'set-base', polish: polish('a') }, { type: 'add-layer', polish: polish('b') }, { type: 'add-layer', polish: polish('c') }])
    d = labReducer(d, { type: 'move-layer', key: d.layers[2].key, direction: -1 })
    expect(ids(d)).toEqual(['a', 'c', 'b'])
    d = labReducer(d, { type: 'move-layer', key: d.layers[0].key, direction: -1 })
    expect(ids(d)).toEqual(['a', 'c', 'b'])
    d = labReducer(d, { type: 'move-layer', key: d.layers[0].key, direction: 1 })
    expect(ids(d)).toEqual(['c', 'a', 'b'])
  })

  it('toggles visibility, clamps opacity and coats, changes finish', () => {
    let d = run([{ type: 'set-base', polish: polish('a') }])
    const k = d.layers[0].key
    d = labReducer(d, { type: 'toggle-visible', key: k })
    expect(d.layers[0].visible).toBe(false)
    d = labReducer(d, { type: 'set-opacity', key: k, opacity: 1.7 })
    expect(d.layers[0].opacity).toBe(1)
    d = labReducer(d, { type: 'set-opacity', key: k, opacity: 0.35 })
    expect(d.layers[0].opacity).toBe(0.35)
    d = labReducer(d, { type: 'set-coats', key: k, coats: 9 })
    expect(d.layers[0].coats).toBe(5)
    d = labReducer(d, { type: 'set-coats', key: k, coats: 0 })
    expect(d.layers[0].coats).toBe(1)
    d = labReducer(d, { type: 'set-finish', key: k, finish: 'pearl' })
    expect(d.layers[0].finish).toBe('pearl')
  })

  it('swapping a polish keeps the layer’s settings but adopts the new finish', () => {
    let d = run([{ type: 'set-base', polish: polish('a') }])
    const k = d.layers[0].key
    d = run([{ type: 'set-opacity', key: k, opacity: 0.4 }, { type: 'set-coats', key: k, coats: 4 }, { type: 'replace-polish', key: k, polish: polish('z', { finish: 'shimmer' }) }], d)
    expect(d.layers[0]).toMatchObject({ polishId: 'z', finish: 'shimmer', opacity: 0.4, coats: 4 })
  })

  it('caps the number of layers', () => {
    const d = run(Array.from({ length: MAX_LAYERS + 3 }, (_, i) => ({ type: 'add-layer', polish: polish(`p${i}`) }) as LabAction))
    expect(d.layers).toHaveLength(MAX_LAYERS)
  })

  it('sets the top coat', () => {
    expect(run([{ type: 'set-top-coat', topCoat: 'matte' }]).topCoat).toBe('matte')
  })

  it('loads a saved combination (treating a missing top coat as none) and round-trips to input', () => {
    const saved: Combination = {
      id: 'cmb_1',
      name: 'Sandwich',
      favourite: true,
      notes: 'n',
      layers: [
        { polishId: 'a', opacity: 1, coats: 2, finish: 'creme', visible: true },
        { polishId: 'b', opacity: 0.6, coats: 1, finish: 'glitter', visible: false },
      ],
      createdAt: 1,
      updatedAt: 1,
    }
    const d = labReducer(emptyDraft(), { type: 'load', combination: saved })
    expect(d).toMatchObject({ id: 'cmb_1', name: 'Sandwich', topCoat: 'none', dirty: false })
    expect(draftToInput(d)).toEqual({ name: 'Sandwich', notes: 'n', favourite: true, topCoat: 'none', layers: saved.layers })
  })

  it('reset clears everything', () => {
    expect(run([{ type: 'set-base', polish: polish('a') }, { type: 'reset' }])).toEqual(emptyDraft())
  })
})
