import { getDB } from './db'
import { deleteImage, getImage, saveImage } from './imageRepo'
import { ValidationError } from './polishRepo'
import { createId } from '../lib/id'
import { FINISHES, MAX_LAYER_COATS, TOP_COATS, type Combination, type CombinationInput, type CombinationLayer, type TopCoat } from './types'

/**
 * Layering Lab combinations. Reads still go through journalRepo.listCombinations
 * (shared with backups); this module owns all writes.
 */

export interface PreviewImage {
  blob: Blob
  width: number
  height: number
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

export function cleanLayer(l: CombinationLayer): CombinationLayer {
  if (!l.polishId) throw new ValidationError('Every layer needs a polish.')
  if (!(FINISHES as readonly string[]).includes(l.finish)) throw new ValidationError(`Unknown finish "${l.finish}".`)
  return {
    polishId: l.polishId,
    opacity: clamp(Number.isFinite(l.opacity) ? l.opacity : 1, 0, 1),
    coats: clamp(Math.round(Number.isFinite(l.coats) ? l.coats : 1), 1, MAX_LAYER_COATS),
    finish: l.finish,
    visible: l.visible !== false,
  }
}

/** Old records (and v1 backups made before Phase 3) have no top coat: treat as 'none'. */
export const topCoatOf = (c: Pick<Combination, 'topCoat'>): TopCoat => (c.topCoat && (TOP_COATS as readonly string[]).includes(c.topCoat) ? c.topCoat : 'none')

function cleanInput(input: CombinationInput): CombinationInput {
  const name = input.name.trim()
  if (!name) throw new ValidationError('Give your combination a name.')
  if (name.length > 120) throw new ValidationError('That name is a little long. Keep it under 120 characters.')
  if (!input.layers.length) throw new ValidationError('Add at least one polish before saving.')
  return {
    name,
    notes: input.notes.trim().slice(0, 4000),
    favourite: !!input.favourite,
    layers: input.layers.map(cleanLayer),
    topCoat: topCoatOf(input),
  }
}

export async function getCombination(id: string): Promise<Combination | undefined> {
  return (await getDB()).get('combinations', id)
}

export async function createCombination(input: CombinationInput, preview?: PreviewImage | null): Promise<Combination> {
  const clean = cleanInput(input)
  const previewImageId = preview ? await saveImage(preview.blob, preview.width, preview.height) : undefined
  const now = Date.now()
  const combo: Combination = { ...clean, id: createId('cmb'), previewImageId, createdAt: now, updatedAt: now }
  try {
    await (await getDB()).add('combinations', combo)
  } catch (err) {
    if (previewImageId) await deleteImage(previewImageId).catch(() => {})
    throw err
  }
  return combo
}

/** Updates in place. A new preview replaces the old one (the old image is deleted afterwards). */
export async function updateCombination(id: string, input: CombinationInput, preview?: PreviewImage | null): Promise<Combination> {
  const db = await getDB()
  const existing = await db.get('combinations', id)
  if (!existing) throw new Error('That combination no longer exists.')
  const clean = cleanInput(input)
  const newPreviewId = preview ? await saveImage(preview.blob, preview.width, preview.height) : undefined
  const next: Combination = {
    ...existing,
    ...clean,
    id,
    previewImageId: newPreviewId ?? existing.previewImageId,
    createdAt: existing.createdAt,
    updatedAt: Date.now(),
  }
  try {
    await db.put('combinations', next)
  } catch (err) {
    if (newPreviewId) await deleteImage(newPreviewId).catch(() => {})
    throw err
  }
  if (newPreviewId && existing.previewImageId) await deleteImage(existing.previewImageId).catch(() => {})
  return next
}

export async function setCombinationFavourite(id: string, favourite: boolean): Promise<Combination> {
  const db = await getDB()
  const existing = await db.get('combinations', id)
  if (!existing) throw new Error('That combination no longer exists.')
  const next = { ...existing, favourite, updatedAt: Date.now() }
  await db.put('combinations', next)
  return next
}

export async function deleteCombination(id: string): Promise<void> {
  const db = await getDB()
  const existing = await db.get('combinations', id)
  if (!existing) return
  await db.delete('combinations', id)
  if (existing.previewImageId) await deleteImage(existing.previewImageId).catch(() => {})
}

/** Copies a combination (and its preview image, so the two never share a photo). */
export async function duplicateCombination(id: string): Promise<Combination> {
  const db = await getDB()
  const existing = await db.get('combinations', id)
  if (!existing) throw new Error('That combination no longer exists.')
  let previewImageId: string | undefined
  if (existing.previewImageId) {
    const img = await getImage(existing.previewImageId)
    if (img) previewImageId = await saveImage(img.blob, img.width, img.height)
  }
  const now = Date.now()
  const copy: Combination = {
    ...existing,
    id: createId('cmb'),
    name: `${existing.name} (copy)`.slice(0, 120),
    favourite: false,
    previewImageId,
    createdAt: now,
    updatedAt: now,
  }
  await db.add('combinations', copy)
  return copy
}
