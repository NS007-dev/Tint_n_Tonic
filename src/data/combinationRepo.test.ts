import { beforeEach, describe, expect, it } from 'vitest'
import { resetDatabase } from '../test/utils'
import { closeDBForTests, getDB } from './db'
import { createCombination, deleteCombination, duplicateCombination, getCombination, setCombinationFavourite, topCoatOf, updateCombination } from './combinationRepo'
import { listCombinations } from './journalRepo'
import { getImage } from './imageRepo'
import { createPolish, deletePolish } from './polishRepo'
import { exportBackup, readBackupFile, runImport } from './backup'
import type { Combination, CombinationInput } from './types'

const png = (seed: number) => new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, seed])], { type: 'image/png' })
const bytes = async (b: Blob) => [...new Uint8Array(await b.arrayBuffer())]

const input = (over: Partial<CombinationInput> = {}): CombinationInput => ({
  name: 'Cherry sandwich',
  notes: 'jelly – glitter – jelly',
  favourite: false,
  topCoat: 'glossy',
  layers: [
    { polishId: 'p_base', opacity: 1, coats: 2, finish: 'jelly', visible: true },
    { polishId: 'p_glitter', opacity: 0.7, coats: 1, finish: 'glitter', visible: true },
    { polishId: 'p_base', opacity: 1, coats: 1, finish: 'jelly', visible: false },
  ],
  ...over,
})

beforeEach(resetDatabase)

describe('combination repository', () => {
  it('creates and persists every layer setting, order and top coat', async () => {
    const c = await createCombination(input(), { blob: png(1), width: 10, height: 15 })
    await closeDBForTests() // a fresh connection, as after a browser restart
    const [stored] = await listCombinations()
    expect(stored).toEqual(c)
    expect(stored.layers.map((l) => [l.polishId, l.opacity, l.coats, l.finish, l.visible])).toEqual([
      ['p_base', 1, 2, 'jelly', true],
      ['p_glitter', 0.7, 1, 'glitter', true],
      ['p_base', 1, 1, 'jelly', false],
    ])
    expect(stored.topCoat).toBe('glossy')
    expect(await bytes((await getImage(stored.previewImageId!))!.blob)).toEqual(await bytes(png(1)))
  })

  it('validates and cleans input', async () => {
    await expect(createCombination(input({ name: '   ' }))).rejects.toThrow(/name/)
    await expect(createCombination(input({ layers: [] }))).rejects.toThrow(/at least one polish/)
    const c = await createCombination(input({ name: '  Spaced  ', layers: [{ polishId: 'x', opacity: 3, coats: 12.4, finish: 'pearl', visible: true }] }))
    expect(c.name).toBe('Spaced')
    expect(c.layers[0]).toMatchObject({ opacity: 1, coats: 5 })
  })

  it('updates in place and swaps the preview image, deleting the old one', async () => {
    const c = await createCombination(input(), { blob: png(1), width: 10, height: 15 })
    const oldPreview = c.previewImageId!
    const u = await updateCombination(c.id, input({ name: 'Renamed', topCoat: 'matte' }), { blob: png(2), width: 10, height: 15 })
    expect(u).toMatchObject({ id: c.id, name: 'Renamed', topCoat: 'matte', createdAt: c.createdAt })
    expect(u.previewImageId).not.toBe(oldPreview)
    expect(await getImage(oldPreview)).toBeUndefined()
    expect(await bytes((await getImage(u.previewImageId!))!.blob)).toEqual(await bytes(png(2)))
    expect(await listCombinations()).toHaveLength(1)
  })

  it('keeps the old preview when saved without a new one', async () => {
    const c = await createCombination(input(), { blob: png(1), width: 10, height: 15 })
    const u = await updateCombination(c.id, input({ name: 'No canvas' }), null)
    expect(u.previewImageId).toBe(c.previewImageId)
  })

  it('deletes a combination and its preview image', async () => {
    const c = await createCombination(input(), { blob: png(1), width: 10, height: 15 })
    await deleteCombination(c.id)
    expect(await getCombination(c.id)).toBeUndefined()
    expect(await getImage(c.previewImageId!)).toBeUndefined()
  })

  it('duplicates with its own copy of the preview', async () => {
    const c = await createCombination(input({ favourite: true }), { blob: png(3), width: 10, height: 15 })
    const copy = await duplicateCombination(c.id)
    expect(copy).toMatchObject({ name: 'Cherry sandwich (copy)', favourite: false, layers: c.layers, topCoat: 'glossy' })
    expect(copy.id).not.toBe(c.id)
    expect(copy.previewImageId).not.toBe(c.previewImageId)
    await deleteCombination(c.id) // deleting the original must not break the copy's preview
    expect(await bytes((await getImage(copy.previewImageId!))!.blob)).toEqual(await bytes(png(3)))
  })

  it('toggles favourite', async () => {
    const c = await createCombination(input())
    expect((await setCombinationFavourite(c.id, true)).favourite).toBe(true)
  })

  it('survives a referenced polish being deleted (reference kept, nothing crashes)', async () => {
    const p = await createPolish({ brand: '', name: 'Gone soon', hex: '#123456', finish: 'creme', opacity: 'opaque', coats: 2, notes: '', favourite: false })
    const c = await createCombination(input({ layers: [{ polishId: p.id, opacity: 1, coats: 2, finish: 'creme', visible: true }] }))
    await deletePolish(p.id)
    expect((await getCombination(c.id))!.layers[0].polishId).toBe(p.id)
  })
})

describe('compatibility with Phase 1/2 data', () => {
  it('reads a pre-Phase-3 record without topCoat as "none" and can update it', async () => {
    const legacy: Combination = {
      id: 'cmb_legacy',
      name: 'Imported before Phase 3',
      favourite: false,
      layers: [{ polishId: 'demo_2', opacity: 1, coats: 2, finish: 'jelly', visible: true }],
      notes: '',
      createdAt: 1,
      updatedAt: 1,
    }
    await (await getDB()).add('combinations', legacy)
    const [stored] = await listCombinations()
    expect(stored.topCoat).toBeUndefined()
    expect(topCoatOf(stored)).toBe('none')
    const u = await updateCombination(legacy.id, { ...legacy, topCoat: 'matte' })
    expect(u.topCoat).toBe('matte')
    expect(u.createdAt).toBe(1)
  })

  it('imports a v1 backup made before Phase 3 (no topCoat field)', async () => {
    const manifest = {
      app: 'tint-and-tonic',
      format: 'tint-and-tonic-backup',
      formatVersion: 1,
      exportedAt: '2026-12-12T10:00:00.000Z',
      appVersion: '0.2.0',
      dbVersion: 1,
      imageMode: 'references',
      data: {
        polishes: [],
        combinations: [{ id: 'cmb_old', name: 'Old', favourite: false, notes: '', createdAt: 1, updatedAt: 1, layers: [{ polishId: 'x', opacity: 1, coats: 2, finish: 'creme', visible: true }] }],
        manicures: [],
        images: [],
      },
      referencedSampleIds: [],
    }
    const parsed = await readBackupFile(new File([JSON.stringify(manifest)], 'old.json'))
    expect(parsed.rejected).toEqual([])
    await runImport(parsed, 'skip')
    const stored = await getCombination('cmb_old')
    expect(stored).toBeDefined()
    expect(topCoatOf(stored!)).toBe('none')
  })

  it('rejects a combination with an unknown top coat but keeps the rest of the backup', async () => {
    const manifest = {
      app: 'tint-and-tonic',
      format: 'tint-and-tonic-backup',
      formatVersion: 1,
      imageMode: 'references',
      data: {
        polishes: [],
        combinations: [
          { id: 'ok', name: 'Fine', favourite: false, notes: '', createdAt: 1, updatedAt: 1, topCoat: 'matte', layers: [{ polishId: 'x', opacity: 1, coats: 2, finish: 'creme', visible: true }] },
          { id: 'bad', name: 'Weird', favourite: false, notes: '', createdAt: 1, updatedAt: 1, topCoat: 'sparkly', layers: [{ polishId: 'x', opacity: 1, coats: 2, finish: 'creme', visible: true }] },
        ],
        manicures: [],
        images: [],
      },
    }
    const parsed = await readBackupFile(new File([JSON.stringify(manifest)], 'b.json'))
    expect(parsed.combinations.map((c) => [c.id, c.topCoat])).toEqual([['ok', 'matte']])
    expect(parsed.rejected[0]).toMatchObject({ id: 'bad', reason: 'unknown top coat "sparkly"' })
  })
})

describe('backup integration', () => {
  it.each(['zip', 'json'] as const)('%s export → restore keeps combinations, layers, top coat and preview', async (kind) => {
    const p1 = await createPolish({ brand: 'B', name: 'Base', hex: '#AA2244', finish: 'jelly', opacity: 'buildable', coats: 2, notes: '', favourite: false })
    const p2 = await createPolish({ brand: 'B', name: 'Sparkle', hex: '#F4F0E8', secondaryHex: '#D4AF37', finish: 'glitter', opacity: 'sheer', coats: 1, notes: '', favourite: false })
    const c = await createCombination(
      input({
        favourite: true,
        topCoat: 'matte',
        layers: [
          { polishId: p1.id, opacity: 0.9, coats: 2, finish: 'jelly', visible: true },
          { polishId: p2.id, opacity: 0.6, coats: 3, finish: 'glitter', visible: false },
        ],
      }),
      { blob: png(7), width: 10, height: 15 },
    )
    const { blob, manifest, counts } = await exportBackup({ kind, embedImages: true })
    expect(counts.combinations).toBe(1)
    expect(manifest.data.combinations[0]).toMatchObject({ topCoat: 'matte', layers: c.layers })
    expect(manifest.data.images.map((i) => i.id)).toContain(c.previewImageId)

    await resetDatabase()
    const plan = await runImport(await readBackupFile(new File([blob], `b.${kind}`)), 'skip')
    expect(plan.add.combinations).toHaveLength(1)
    const restored = await getCombination(c.id)
    expect(restored).toMatchObject({ name: c.name, notes: c.notes, favourite: true, topCoat: 'matte', layers: c.layers })
    expect(await bytes((await getImage(restored!.previewImageId!))!.blob)).toEqual(await bytes(png(7)))
  })

  it('re-importing the same combination is recognised as already present', async () => {
    await createCombination(input())
    const { blob } = await exportBackup({ kind: 'json' })
    const plan = await runImport(await readBackupFile(new File([blob], 'b.json')), 'copy')
    expect(plan.alreadyPresent.combinations).toBe(1)
    expect(await listCombinations()).toHaveLength(1)
  })
})
