import type { Combination, CombinationInput, CombinationLayer, Finish, Polish, TopCoat } from '../../data/types'
import { MAX_LAYER_COATS } from '../../data/types'

/**
 * Pure state for the Layering Lab workspace. layers[0] is the base coat of colour;
 * every following layer is painted on top of the previous ones.
 */

export const MAX_LAYERS = 8

export interface DraftLayer extends CombinationLayer {
  /** Stable React key — not persisted */
  key: string
}

export interface LabDraft {
  /** Set when editing a saved combination */
  id: string | null
  name: string
  notes: string
  favourite: boolean
  topCoat: TopCoat
  layers: DraftLayer[]
  /** True once the draft differs from what was loaded/saved */
  dirty: boolean
}

export type LabAction =
  | { type: 'add-layer'; polish: Polish }
  | { type: 'set-base'; polish: Polish }
  | { type: 'replace-polish'; key: string; polish: Polish }
  | { type: 'remove-layer'; key: string }
  | { type: 'move-layer'; key: string; direction: -1 | 1 }
  | { type: 'toggle-visible'; key: string }
  | { type: 'set-opacity'; key: string; opacity: number }
  | { type: 'set-coats'; key: string; coats: number }
  | { type: 'set-finish'; key: string; finish: Finish }
  | { type: 'set-top-coat'; topCoat: TopCoat }
  | { type: 'set-meta'; name?: string; notes?: string; favourite?: boolean }
  | { type: 'load'; combination: Combination }
  | { type: 'saved'; combination: Combination }
  | { type: 'reset' }

let keySeq = 0
const nextKey = () => `layer-${++keySeq}`

export function emptyDraft(): LabDraft {
  return { id: null, name: '', notes: '', favourite: false, topCoat: 'glossy', layers: [], dirty: false }
}

/** A sensible starting layer for a polish: its own finish and its recommended coats. */
export function layerForPolish(polish: Polish): DraftLayer {
  return {
    key: nextKey(),
    polishId: polish.id,
    opacity: 1,
    coats: Math.max(1, Math.min(MAX_LAYER_COATS, polish.coats)),
    finish: polish.finish,
    visible: true,
  }
}

export function draftFromCombination(c: Combination): LabDraft {
  return {
    id: c.id,
    name: c.name,
    notes: c.notes,
    favourite: c.favourite,
    topCoat: c.topCoat ?? 'none',
    layers: c.layers.map((l) => ({ ...l, key: nextKey() })),
    dirty: false,
  }
}

export function draftToInput(d: LabDraft): CombinationInput {
  return {
    name: d.name,
    notes: d.notes,
    favourite: d.favourite,
    topCoat: d.topCoat,
    layers: d.layers.map(({ key: _key, ...l }) => l),
  }
}

const update = (d: LabDraft, key: string, fn: (l: DraftLayer) => DraftLayer): LabDraft => ({
  ...d,
  dirty: true,
  layers: d.layers.map((l) => (l.key === key ? fn(l) : l)),
})

export function labReducer(d: LabDraft, a: LabAction): LabDraft {
  switch (a.type) {
    case 'add-layer':
      if (d.layers.length >= MAX_LAYERS) return d
      return { ...d, dirty: true, layers: [...d.layers, layerForPolish(a.polish)] }
    case 'set-base': {
      const base = layerForPolish(a.polish)
      return { ...d, dirty: true, layers: d.layers.length ? [base, ...d.layers.slice(1)] : [base] }
    }
    case 'replace-polish':
      // keep the layer's settings, but adopt the new polish's finish
      return update(d, a.key, (l) => ({ ...l, polishId: a.polish.id, finish: a.polish.finish }))
    case 'remove-layer':
      return { ...d, dirty: true, layers: d.layers.filter((l) => l.key !== a.key) }
    case 'move-layer': {
      const i = d.layers.findIndex((l) => l.key === a.key)
      const j = i + a.direction
      if (i < 0 || j < 0 || j >= d.layers.length) return d
      const layers = [...d.layers]
      ;[layers[i], layers[j]] = [layers[j], layers[i]]
      return { ...d, dirty: true, layers }
    }
    case 'toggle-visible':
      return update(d, a.key, (l) => ({ ...l, visible: !l.visible }))
    case 'set-opacity':
      return update(d, a.key, (l) => ({ ...l, opacity: Math.max(0, Math.min(1, a.opacity)) }))
    case 'set-coats':
      return update(d, a.key, (l) => ({ ...l, coats: Math.max(1, Math.min(MAX_LAYER_COATS, Math.round(a.coats))) }))
    case 'set-finish':
      return update(d, a.key, (l) => ({ ...l, finish: a.finish }))
    case 'set-top-coat':
      return { ...d, dirty: true, topCoat: a.topCoat }
    case 'set-meta':
      return {
        ...d,
        dirty: true,
        name: a.name ?? d.name,
        notes: a.notes ?? d.notes,
        favourite: a.favourite ?? d.favourite,
      }
    case 'load':
      return draftFromCombination(a.combination)
    case 'saved':
      return { ...d, id: a.combination.id, name: a.combination.name, notes: a.combination.notes, favourite: a.combination.favourite, dirty: false }
    case 'reset':
      return emptyDraft()
  }
}
