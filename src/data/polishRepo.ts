import { getDB } from './db'
import { deleteImage } from './imageRepo'
import { createId } from '../lib/id'
import { normalizeHex } from '../lib/color'
import type { Polish, PolishInput } from './types'

export class ValidationError extends Error {}

function clean(input: PolishInput): PolishInput {
  const hex = normalizeHex(input.hex)
  if (!hex) throw new ValidationError('Please choose a valid colour.')
  const name = input.name.trim()
  if (!name) throw new ValidationError('Every polish needs a shade name.')
  const secondaryHex = input.secondaryHex ? normalizeHex(input.secondaryHex) ?? undefined : undefined
  const coats = Math.max(1, Math.min(6, Math.round(Number(input.coats) || 1)))
  return {
    ...input,
    brand: input.brand.trim(),
    name,
    hex,
    secondaryHex,
    coats,
    notes: input.notes.trim(),
  }
}

export async function listPolishes(): Promise<Polish[]> {
  const all = await (await getDB()).getAll('polishes')
  return all.sort((a, b) => b.createdAt - a.createdAt)
}

export async function createPolish(input: PolishInput): Promise<Polish> {
  const now = Date.now()
  const polish: Polish = { ...clean(input), isDemo: input.isDemo ?? false, id: createId('pol'), createdAt: now, updatedAt: now }
  await (await getDB()).add('polishes', polish)
  return polish
}

export async function updatePolish(id: string, input: PolishInput): Promise<Polish> {
  const db = await getDB()
  const existing = await db.get('polishes', id)
  if (!existing) throw new Error('That polish no longer exists.')
  const next: Polish = {
    ...existing,
    ...clean(input),
    isDemo: existing.isDemo,
    id,
    createdAt: existing.createdAt,
    updatedAt: Date.now(),
  }
  await db.put('polishes', next)
  // Clean up a replaced/removed photo
  if (existing.imageId && existing.imageId !== next.imageId) await deleteImage(existing.imageId)
  return next
}

export async function setFavourite(id: string, favourite: boolean): Promise<Polish> {
  const db = await getDB()
  const existing = await db.get('polishes', id)
  if (!existing) throw new Error('That polish no longer exists.')
  const next = { ...existing, favourite, updatedAt: Date.now() }
  await db.put('polishes', next)
  return next
}

export async function deletePolish(id: string): Promise<void> {
  const db = await getDB()
  const existing = await db.get('polishes', id)
  if (!existing) return
  await db.delete('polishes', id)
  if (existing.imageId) await deleteImage(existing.imageId)
}

export async function deleteDemoPolishes(): Promise<number> {
  const db = await getDB()
  const demo = (await db.getAll('polishes')).filter((p) => p.isDemo)
  const tx = db.transaction(['polishes', 'images'], 'readwrite')
  for (const p of demo) {
    await tx.objectStore('polishes').delete(p.id)
    if (p.imageId) await tx.objectStore('images').delete(p.imageId)
  }
  await tx.done
  return demo.length
}

export async function bulkInsertPolishes(polishes: Polish[]): Promise<void> {
  const tx = (await getDB()).transaction('polishes', 'readwrite')
  for (const p of polishes) await tx.store.put(p)
  await tx.done
}
