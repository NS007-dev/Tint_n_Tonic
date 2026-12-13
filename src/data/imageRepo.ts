import { getDB } from './db'
import { createId } from '../lib/id'
import type { StoredImage } from './types'

export async function saveImage(blob: Blob, width: number, height: number): Promise<string> {
  const id = createId('img')
  const record: StoredImage = { id, blob, type: blob.type, width, height, createdAt: Date.now() }
  await (await getDB()).put('images', record)
  return id
}

export async function getImage(id: string): Promise<StoredImage | undefined> {
  return (await getDB()).get('images', id)
}

export async function deleteImage(id: string): Promise<void> {
  await (await getDB()).delete('images', id)
}
