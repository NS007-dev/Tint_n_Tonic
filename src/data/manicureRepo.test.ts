import { beforeEach, describe, expect, it, vi } from 'vitest'
import { resetDatabase } from '../test/utils'
import { getDB } from './db'
import { getImage, saveImage } from './imageRepo'
import { listManicures } from './journalRepo'
import { createPolish } from './polishRepo'
import { ValidationError } from './polishRepo'
import { MAX_MANICURE_PHOTOS, deleteManicure, getManicure, saveManicure, type ManicureInput, type ManicurePhoto } from './manicureRepo'
import { exportBackup, readBackupFile, runImport } from './backup'

// Lets one test force an id collision so the record write fails after the photos were written.
const idControl = vi.hoisted(() => ({ next: null as string | null }))
vi.mock('../lib/id', async (orig) => {
  const real = (await orig()) as typeof import('../lib/id')
  return {
    createId: (prefix = '') => {
      if (prefix === 'man' && idControl.next) {
        const id = idControl.next
        idControl.next = null
        return id
      }
      return real.createId(prefix)
    },
  }
})

const jpeg = (seed: number) => new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, seed, seed + 1, 0xff, 0xd9])], { type: 'image/jpeg' })
const newPhoto = (seed: number): ManicurePhoto => ({ kind: 'new', blob: jpeg(seed), width: 40, height: 30 })
const bytesOf = async (b: Blob) => [...new Uint8Array(await b.arrayBuffer())]
const input = (over: Partial<ManicureInput> = {}): ManicureInput => ({
  name: 'Cherry week',
  date: '2026-12-10',
  polishIds: [],
  notes: '',
  ...over,
})
const imageCount = async () => (await getDB()).count('images')

beforeEach(async () => {
  await resetDatabase()
})

describe('creating diary entries', () => {
  it('stores the record in the existing schema with its photos, in order', async () => {
    const p = await createPolish({ brand: 'B', name: 'Cherry', hex: '#9B1B30', secondaryHex: '#FFFFFF', finish: 'creme', opacity: 'opaque', coats: 2, notes: '', favourite: false })
    const m = await saveManicure(null, input({ polishIds: [p.id, p.id], baseCoat: '  Bonder ', topCoat: 'Seche Vite', wearDays: 6, notes: ' chipped on day 5 ' }), [newPhoto(1), newPhoto(2)])
    expect(m.id).toMatch(/^man_/)
    expect(m.polishIds).toEqual([p.id]) // de-duplicated
    expect(m.baseCoat).toBe('Bonder')
    expect(m.notes).toBe('chipped on day 5')
    expect(Object.keys(m).sort()).toEqual(['baseCoat', 'createdAt', 'date', 'id', 'imageIds', 'name', 'notes', 'polishIds', 'topCoat', 'updatedAt', 'wearDays'])
    const stored = await getManicure(m.id)
    expect(stored).toEqual(m)
    expect(m.imageIds).toHaveLength(2)
    expect(await bytesOf((await getImage(m.imageIds[0]))!.blob)).toEqual(await bytesOf(jpeg(1)))
    expect(await bytesOf((await getImage(m.imageIds[1]))!.blob)).toEqual(await bytesOf(jpeg(2)))
    expect((await listManicures()).map((x) => x.id)).toEqual([m.id])
  })

  it('allows an empty name and omits empty optional fields', async () => {
    const m = await saveManicure(null, input({ name: '  ', baseCoat: ' ', wearDays: undefined }), [])
    expect(m.name).toBe('')
    expect('baseCoat' in m).toBe(false)
    expect('wearDays' in m).toBe(false)
  })

  it('validates date, lengths, wear time and photo count', async () => {
    await expect(saveManicure(null, input({ date: '2026-02-30' }), [])).rejects.toBeInstanceOf(ValidationError)
    await expect(saveManicure(null, input({ date: '' }), [])).rejects.toThrow(/date/)
    await expect(saveManicure(null, input({ name: 'x'.repeat(121) }), [])).rejects.toThrow(/long/)
    await expect(saveManicure(null, input({ wearDays: -1 }), [])).rejects.toThrow(/zero or more/)
    await expect(saveManicure(null, input({ wearDays: 99 }), [])).rejects.toThrow(/at most/)
    const tooMany = Array.from({ length: MAX_MANICURE_PHOTOS + 1 }, (_, i) => newPhoto(i))
    await expect(saveManicure(null, input(), tooMany)).rejects.toThrow(/up to/)
    expect(await imageCount()).toBe(0)
    expect(await listManicures()).toEqual([])
  })

  it('cleans up already-written photos when a later photo fails to store', async () => {
    const broken = { kind: 'new', blob: (() => {}) as unknown as Blob, width: 1, height: 1 } as ManicurePhoto
    await expect(saveManicure(null, input(), [newPhoto(1), broken])).rejects.toBeTruthy()
    expect(await imageCount()).toBe(0)
    expect(await listManicures()).toEqual([])
  })

  it('cleans up new photos when the record itself fails to save', async () => {
    const first = await saveManicure(null, input({ name: 'First' }), [newPhoto(1)])
    idControl.next = first.id // the next create collides → add() fails
    await expect(saveManicure(null, input({ name: 'Second' }), [newPhoto(2), newPhoto(3)])).rejects.toBeTruthy()
    expect(await imageCount()).toBe(1) // only the first entry's photo remains
    expect((await getManicure(first.id))!.name).toBe('First')
  })

  it('refuses stored photos that do not belong to the entry', async () => {
    const other = await saveImage(jpeg(9), 1, 1)
    await expect(saveManicure(null, input(), [{ kind: 'stored', id: other }])).rejects.toBeInstanceOf(ValidationError)
  })
})

describe('editing diary entries', () => {
  it('updates fields, keeps kept photos, adds new ones and deletes dropped ones', async () => {
    const m = await saveManicure(null, input(), [newPhoto(1), newPhoto(2)])
    const [keep, drop] = m.imageIds
    const updated = await saveManicure(m.id, input({ name: 'Renamed', wearDays: 3.5 }), [newPhoto(3), { kind: 'stored', id: keep }])
    expect(updated.id).toBe(m.id)
    expect(updated.createdAt).toBe(m.createdAt)
    expect(updated.name).toBe('Renamed')
    expect(updated.wearDays).toBe(3.5)
    expect(updated.imageIds).toHaveLength(2)
    expect(updated.imageIds[1]).toBe(keep) // order follows the form
    expect(await getImage(keep)).toBeDefined()
    expect(await getImage(drop)).toBeUndefined()
    expect(await imageCount()).toBe(2)
  })

  it('never deletes a dropped photo that another record still uses', async () => {
    const m = await saveManicure(null, input(), [newPhoto(1)])
    const shared = m.imageIds[0]
    const db = await getDB()
    // another manicure and a polish both point at the same image
    await db.put('manicures', { ...m, id: 'man_other', imageIds: [shared] })
    await saveManicure(m.id, input(), [])
    expect(await getImage(shared)).toBeDefined()
    await db.delete('manicures', 'man_other')
    const p = await createPolish({ brand: 'B', name: 'P', hex: '#111111', secondaryHex: '#FFFFFF', finish: 'creme', opacity: 'opaque', coats: 1, notes: '', favourite: false })
    await db.put('polishes', { ...p, imageId: shared })
    await db.put('manicures', { ...m, imageIds: [shared] })
    await deleteManicure(m.id)
    expect(await getImage(shared)).toBeDefined()
  })

  it('a failed edit leaves the entry and its photos as they were', async () => {
    const m = await saveManicure(null, input(), [newPhoto(1)])
    await expect(saveManicure(m.id, input({ date: 'nope' }), [newPhoto(2)])).rejects.toBeInstanceOf(ValidationError)
    expect(await getManicure(m.id)).toEqual(m)
    expect(await imageCount()).toBe(1)
  })

  it('reports a missing entry', async () => {
    await expect(saveManicure('man_gone', input(), [])).rejects.toThrow(/no longer exists/)
  })
})

describe('deleting diary entries', () => {
  it('removes the entry and its own photos', async () => {
    const keepMe = await saveManicure(null, input({ name: 'Keep' }), [newPhoto(5)])
    const m = await saveManicure(null, input(), [newPhoto(1), newPhoto(2)])
    await deleteManicure(m.id)
    expect(await getManicure(m.id)).toBeUndefined()
    for (const id of m.imageIds) expect(await getImage(id)).toBeUndefined()
    expect(await getImage(keepMe.imageIds[0])).toBeDefined()
    await deleteManicure('man_missing') // no-op
  })

  it('a combination preview that happens to share the id is kept', async () => {
    const m = await saveManicure(null, input(), [newPhoto(1)])
    const db = await getDB()
    await db.put('combinations', { id: 'cmb_x', name: 'C', notes: '', favourite: false, layers: [], previewImageId: m.imageIds[0], createdAt: 1, updatedAt: 1 })
    await deleteManicure(m.id)
    expect(await getImage(m.imageIds[0])).toBeDefined()
  })
})

describe('backup compatibility (existing format, unchanged)', () => {
  for (const kind of ['zip', 'json'] as const) {
    it(`a repository-created entry survives ${kind.toUpperCase()} export → wipe → restore, photos included`, async () => {
      const p = await createPolish({ brand: 'B', name: 'Cherry', hex: '#9B1B30', secondaryHex: '#FFFFFF', finish: 'creme', opacity: 'opaque', coats: 2, notes: '', favourite: false })
      const m = await saveManicure(null, input({ polishIds: [p.id], baseCoat: 'Bonder', topCoat: 'Glossy TC', wearDays: 7, notes: 'Lovely' }), [newPhoto(1), newPhoto(7)])
      const originals = await Promise.all(m.imageIds.map(async (id) => bytesOf((await getImage(id))!.blob)))

      const res = await exportBackup({ kind, embedImages: true })
      expect(res.counts.manicures).toBe(1)
      expect(res.counts.images).toBe(2)
      const file = new File([res.blob], `backup.${kind}`, { type: res.blob.type })

      await resetDatabase()
      expect(await listManicures()).toEqual([])
      const parsed = await readBackupFile(file)
      expect(parsed.rejected).toEqual([])
      await runImport(parsed, 'skip')

      const restored = await getManicure(m.id)
      expect(restored).toEqual(m)
      for (let i = 0; i < m.imageIds.length; i++) expect(await bytesOf((await getImage(restored!.imageIds[i]))!.blob)).toEqual(originals[i])
      // and it is still editable afterwards
      const edited = await saveManicure(m.id, input({ name: 'After restore' }), [{ kind: 'stored', id: restored!.imageIds[1] }])
      expect(edited.imageIds).toEqual([m.imageIds[1]])
      expect(await getImage(m.imageIds[0])).toBeUndefined()
    })
  }
})
