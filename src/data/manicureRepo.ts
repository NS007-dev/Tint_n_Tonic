import { getDB } from './db'
import { deleteImage, saveImage } from './imageRepo'
import { ValidationError } from './polishRepo'
import { createId } from '../lib/id'
import type { Manicure } from './types'

/**
 * Mani Diary writes. Reads still go through journalRepo.listManicures (shared with backups
 * and the dashboard). The record shape is the existing `Manicure` type, unchanged, so the
 * backup format and its validator need nothing new.
 *
 * Photo ownership: a manicure's photos live in the shared `images` store. Before any photo
 * is deleted (on edit or delete) we check, inside the same transaction, that no other record
 * refers to it: polishes (imageId), combinations (previewImageId) and other manicures
 * (imageIds). A shared photo is never deleted. New photos are written first and removed
 * again if saving the record fails.
 */

export const MAX_MANICURE_PHOTOS = 6
export const MAX_WEAR_DAYS = 60

export type ManicureInput = Pick<Manicure, 'name' | 'date' | 'polishIds' | 'baseCoat' | 'topCoat' | 'wearDays' | 'notes'>

/** A photo in the form: one already stored (by id), or a new prepared image to store. */
export type ManicurePhoto = { kind: 'stored'; id: string } | { kind: 'new'; blob: Blob; width: number; height: number }

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

export function isValidDate(date: string): boolean {
  if (!DATE_RE.test(date)) return false
  const d = new Date(`${date}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === date
}

export function cleanManicureInput(input: ManicureInput): ManicureInput {
  const name = (input.name ?? '').trim()
  if (name.length > 120) throw new ValidationError('That name is a little long. Keep it under 120 characters.')
  const date = (input.date ?? '').trim()
  if (!isValidDate(date)) throw new ValidationError('Choose the date you did this manicure.')
  const optText = (v: string | undefined, label: string) => {
    const t = (v ?? '').trim()
    if (t.length > 120) throw new ValidationError(`The ${label} is a little long. Keep it under 120 characters.`)
    return t || undefined
  }
  let wearDays: number | undefined
  if (input.wearDays !== undefined && input.wearDays !== null && !Number.isNaN(input.wearDays)) {
    if (!Number.isFinite(input.wearDays) || input.wearDays < 0) throw new ValidationError('Wear time must be zero or more days.')
    if (input.wearDays > MAX_WEAR_DAYS) throw new ValidationError(`Wear time can be at most ${MAX_WEAR_DAYS} days.`)
    wearDays = Math.round(input.wearDays * 2) / 2 // half days are fine
  }
  return {
    name,
    date,
    polishIds: [...new Set((input.polishIds ?? []).filter((id) => typeof id === 'string' && id.trim()))],
    baseCoat: optText(input.baseCoat, 'base coat'),
    topCoat: optText(input.topCoat, 'top coat'),
    wearDays,
    notes: (input.notes ?? '').trim().slice(0, 4000),
  }
}

export async function getManicure(id: string): Promise<Manicure | undefined> {
  return (await getDB()).get('manicures', id)
}

type RefTx = {
  objectStore(name: 'polishes' | 'combinations' | 'manicures'): { getAll(): Promise<unknown[]> }
}

/** Image ids referenced by any record, optionally ignoring one manicure (the one being changed). */
async function referencedImageIds(tx: RefTx, ignoreManicureId?: string): Promise<Set<string>> {
  const [polishes, combinations, manicures] = await Promise.all([
    tx.objectStore('polishes').getAll(),
    tx.objectStore('combinations').getAll(),
    tx.objectStore('manicures').getAll(),
  ])
  const refs = new Set<string>()
  for (const p of polishes as { imageId?: string }[]) if (p.imageId) refs.add(p.imageId)
  for (const c of combinations as { previewImageId?: string }[]) if (c.previewImageId) refs.add(c.previewImageId)
  for (const m of manicures as Manicure[]) if (m.id !== ignoreManicureId) for (const id of m.imageIds ?? []) refs.add(id)
  return refs
}

/** Deletes freshly written photos after a failed save, unless something already refers to them. */
async function discardNewPhotos(ids: string[]) {
  if (!ids.length) return
  try {
    const db = await getDB()
    const tx = db.transaction(['polishes', 'combinations', 'manicures', 'images'], 'readwrite')
    const refs = await referencedImageIds(tx)
    await Promise.all(ids.filter((id) => !refs.has(id)).map((id) => tx.objectStore('images').delete(id)))
    await tx.done
  } catch {
    // best effort: fall back to plain deletes (these ids were created moments ago by this save)
    await Promise.all(ids.map((id) => deleteImage(id).catch(() => {})))
  }
}

/**
 * Creates (id = null) or updates a manicure. `photos` is the full, ordered photo list:
 * stored photos must already belong to this manicure; new ones are written to `images`.
 * Photos dropped from the list are deleted only if no other record uses them.
 */
export async function saveManicure(id: string | null, input: ManicureInput, photos: ManicurePhoto[]): Promise<Manicure> {
  const clean = cleanManicureInput(input)
  if (photos.length > MAX_MANICURE_PHOTOS) throw new ValidationError(`A diary entry can hold up to ${MAX_MANICURE_PHOTOS} photos.`)

  const db = await getDB()
  const existing = id ? await db.get('manicures', id) : undefined
  if (id && !existing) throw new Error('That diary entry no longer exists.')
  const owned = new Set(existing?.imageIds ?? [])
  for (const p of photos) if (p.kind === 'stored' && !owned.has(p.id)) throw new ValidationError('A photo in this entry could not be found. Please remove it and add it again.')

  // 1. write new photos first (outside the record transaction: blobs can be large)
  const created: string[] = []
  const imageIds: string[] = []
  try {
    for (const p of photos) {
      if (p.kind === 'stored') imageIds.push(p.id)
      else {
        const newId = await saveImage(p.blob, p.width, p.height)
        created.push(newId)
        imageIds.push(newId)
      }
    }
  } catch (err) {
    await discardNewPhotos(created)
    throw err
  }

  // 2. write the record and delete dropped photos that nothing else uses, atomically
  const now = Date.now()
  const record: Manicure = existing
    ? { ...existing, ...clean, imageIds: [...new Set(imageIds)], updatedAt: now }
    : { ...clean, id: createId('man'), imageIds: [...new Set(imageIds)], createdAt: now, updatedAt: now }
  // keep the stored shape tidy: no explicit undefined optional fields
  for (const k of ['baseCoat', 'topCoat', 'wearDays'] as const) if (record[k] === undefined) delete record[k]
  const tx = db.transaction(['polishes', 'combinations', 'manicures', 'images'], 'readwrite')
  tx.done.catch(() => {}) // a failed request aborts the transaction; the error is handled below
  try {
    const store = tx.objectStore('manicures')
    if (existing) await store.put(record)
    else await store.add(record)
    const dropped = (existing?.imageIds ?? []).filter((x) => !record.imageIds.includes(x))
    if (dropped.length) {
      const refs = await referencedImageIds(tx, record.id)
      await Promise.all(dropped.filter((x) => !refs.has(x)).map((x) => tx.objectStore('images').delete(x)))
    }
    await tx.done
  } catch (err) {
    try {
      tx.abort()
    } catch {
      // already aborted
    }
    await discardNewPhotos(created)
    throw err
  }
  return record
}

/** Deletes a manicure and those of its photos that no other record uses, in one transaction. */
export async function deleteManicure(id: string): Promise<void> {
  const db = await getDB()
  const tx = db.transaction(['polishes', 'combinations', 'manicures', 'images'], 'readwrite')
  const existing = await tx.objectStore('manicures').get(id)
  if (!existing) {
    await tx.done
    return
  }
  await tx.objectStore('manicures').delete(id)
  const refs = await referencedImageIds(tx, id)
  await Promise.all(existing.imageIds.filter((x) => !refs.has(x)).map((x) => tx.objectStore('images').delete(x)))
  await tx.done
}
