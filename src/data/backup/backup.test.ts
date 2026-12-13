import { beforeEach, describe, expect, it } from 'vitest'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { resetDatabase } from '../../test/utils'
import { getDB } from '../db'
import { createPolish, listPolishes, updatePolish } from '../polishRepo'
import { getImage, saveImage } from '../imageRepo'
import { seedDemoDataIfNeeded } from '../demoData'
import { setPreferences } from '../../lib/preferences'
import type { Polish, PolishInput } from '../types'
import { BackupFileError, ImportFailedError, exportBackup, previewImport, readBackupFile, runImport } from './index'
import { planImport } from './plan'
import { commitImport, readLocalSnapshot } from './store'

// ---------- helpers ----------

/** A tiny but genuine JPEG/PNG signature followed by distinguishable bytes. */
const jpegBytes = (seed: number) => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, seed, seed + 1, seed + 2, 0xff, 0xd9])
const pngBytes = () => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3])
const asFile = (blob: Blob, name: string) => new File([blob], name, { type: blob.type })
const bytesOf = async (b: Blob) => [...new Uint8Array(await b.arrayBuffer())]

const input = (over: Partial<PolishInput> = {}): PolishInput => ({
  brand: 'Home Lacquer',
  name: 'Rosy',
  hex: '#E8A0B4',
  finish: 'creme',
  opacity: 'opaque',
  coats: 2,
  notes: 'two coats',
  favourite: false,
  ...over,
})

async function polishWithPhoto(name: string, seed: number): Promise<{ polish: Polish; bytes: number[] }> {
  const raw = jpegBytes(seed)
  const imageId = await saveImage(new Blob([raw], { type: 'image/jpeg' }), 40, 60)
  const polish = await createPolish(input({ name, imageId }))
  return { polish, bytes: [...raw] }
}

async function snapshotCounts() {
  const db = await getDB()
  return {
    polishes: await db.count('polishes'),
    images: await db.count('images'),
    combinations: await db.count('combinations'),
    manicures: await db.count('manicures'),
  }
}

/** Builds a backup manifest by hand (for malformed / edge-case files). */
function manifest(data: Partial<Record<'polishes' | 'combinations' | 'manicures' | 'images', unknown[]>>, over: Record<string, unknown> = {}) {
  return {
    app: 'tint-and-tonic',
    format: 'tint-and-tonic-backup',
    formatVersion: 1,
    exportedAt: '2026-12-01T10:00:00.000Z',
    appVersion: '0.2.0',
    dbVersion: 1,
    imageMode: 'zip',
    data: { polishes: [], combinations: [], manicures: [], images: [], ...data },
    referencedSampleIds: [],
    ...over,
  }
}

const rawPolish = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  brand: 'B',
  name: `Polish ${id}`,
  hex: '#123456',
  finish: 'jelly',
  opacity: 'sheer',
  coats: 2,
  notes: '',
  favourite: false,
  isDemo: false,
  createdAt: 1,
  updatedAt: 1,
  ...over,
})

const zipOf = (files: Record<string, Uint8Array | string>) =>
  new Blob([zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, typeof v === 'string' ? strToU8(v) : v]))) as BlobPart], {
    type: 'application/zip',
  })

beforeEach(resetDatabase)

// ---------- 1. JSON export ----------
describe('JSON export', () => {
  it('is versioned, contains only own polishes and references photos', async () => {
    await seedDemoDataIfNeeded()
    const { polish } = await polishWithPhoto('Mine', 10)
    setPreferences({ nailShape: 'coffin' })

    const res = await exportBackup({ kind: 'json', now: new Date(2026, 11, 12, 23, 30) }) // late evening local time
    expect(res.filename).toBe('tint-and-tonic-backup-2026-12-12.json')
    const json = JSON.parse(await res.blob.text())
    expect(json).toMatchObject({ app: 'tint-and-tonic', format: 'tint-and-tonic-backup', formatVersion: 1, imageMode: 'references' })
    expect(json.data.polishes).toHaveLength(1) // 18 samples excluded
    expect(json.data.polishes[0]).toMatchObject({ id: polish.id, name: 'Mine', isDemo: false })
    expect(json.data.images).toHaveLength(1)
    expect(json.data.images[0]).toMatchObject({ id: polish.imageId, type: 'image/jpeg', width: 40, height: 60, size: 9 })
    expect(json.data.images[0].data).toBeUndefined()
    expect(json.preferences.nailShape).toBe('coffin')
  })

  it('embeds photos as base64 when asked', async () => {
    const { bytes } = await polishWithPhoto('Mine', 20)
    const json = JSON.parse(await (await exportBackup({ kind: 'json', embedImages: true })).blob.text())
    expect(json.imageMode).toBe('embedded')
    expect([...Uint8Array.from(atob(json.data.images[0].data), (c) => c.charCodeAt(0))]).toEqual(bytes)
  })
})

// ---------- 2. ZIP export ----------
describe('ZIP export', () => {
  it('contains manifest.json, README and every photo under images/', async () => {
    const a = await polishWithPhoto('A', 1)
    const b = await polishWithPhoto('B', 50)
    await createPolish(input({ name: 'No photo' }))
    const res = await exportBackup({ kind: 'zip' })
    expect(res.filename).toMatch(/\.zip$/)
    expect(res.counts).toEqual({ polishes: 3, combinations: 0, manicures: 0, images: 2 })

    const files = unzipSync(new Uint8Array(await res.blob.arrayBuffer()))
    expect(Object.keys(files).sort()).toEqual(['README.txt', `images/${a.polish.imageId}.jpg`, `images/${b.polish.imageId}.jpg`, 'manifest.json'].sort())
    const m = JSON.parse(strFromU8(files['manifest.json']))
    expect(m.imageMode).toBe('zip')
    expect(m.data.images.map((i: { file: string }) => i.file).sort()).toEqual([`images/${a.polish.imageId}.jpg`, `images/${b.polish.imageId}.jpg`].sort())
    expect([...files[`images/${a.polish.imageId}.jpg`]]).toEqual(a.bytes)
  })
})

// ---------- 3, 4, 11. JSON & ZIP import with photos restored ----------
describe('import restores data and photos', () => {
  it.each([
    ['zip', { kind: 'zip' as const }],
    ['json with embedded photos', { kind: 'json' as const, embedImages: true }],
  ])('%s round-trip into an empty studio', async (_label, opts) => {
    const a = await polishWithPhoto('Strawberry Milk', 7)
    await createPolish(input({ name: 'Plain', finish: 'shimmer', favourite: true }))
    const { blob, filename } = await exportBackup(opts)

    await resetDatabase()
    const parsed = await readBackupFile(asFile(blob, filename))
    expect(parsed.rejected).toEqual([])
    const plan = await runImport(parsed, 'skip')
    expect(plan.add.polishes).toHaveLength(2)
    expect(plan.photos).toEqual({ restored: 1, missing: 0 })

    const restored = await listPolishes()
    const sm = restored.find((p) => p.name === 'Strawberry Milk')!
    expect(sm).toMatchObject({ id: a.polish.id, hex: a.polish.hex, isDemo: false, createdAt: a.polish.createdAt })
    expect(restored.find((p) => p.name === 'Plain')).toMatchObject({ finish: 'shimmer', favourite: true })
    const img = await getImage(sm.imageId!)
    expect(img).toMatchObject({ width: 40, height: 60, type: 'image/jpeg' })
    expect(await bytesOf(img!.blob)).toEqual(a.bytes)
  })

  it('JSON with photo references only imports records and explains missing photos', async () => {
    await polishWithPhoto('Ref only', 3)
    const { blob } = await exportBackup({ kind: 'json' })
    await resetDatabase()
    const parsed = await readBackupFile(asFile(blob, 'b.json'))
    const plan = await runImport(parsed, 'skip')
    expect(plan.photos).toEqual({ restored: 0, missing: 1 })
    expect(plan.warnings.join(' ')).toMatch(/can't be restored/)
    const [p] = await listPolishes()
    expect(p.name).toBe('Ref only')
    expect(p.imageId).toBeUndefined()
    expect((await snapshotCounts()).images).toBe(0)
  })

  it('importing the same backup twice adds nothing the second time', async () => {
    await polishWithPhoto('Once', 9)
    const { blob } = await exportBackup({ kind: 'zip' })
    await resetDatabase()
    await runImport(await readBackupFile(asFile(blob, 'b.zip')), 'copy')
    const before = await snapshotCounts()
    const plan = await runImport(await readBackupFile(asFile(blob, 'b.zip')), 'copy')
    expect(plan.alreadyPresent.polishes).toBe(1)
    expect(plan.add.polishes).toHaveLength(0)
    expect(plan.add.images).toHaveLength(0)
    expect(await snapshotCounts()).toEqual(before)
  })

  it('accepts a ZIP whose contents sit inside one top-level folder', async () => {
    const files = unzipSync(new Uint8Array(await (await exportBackup({ kind: 'zip' })).blob.arrayBuffer()))
    await polishWithPhoto('x', 1) // ensure the exported zip above was empty, then build a nested one by hand
    const nested = zipOf({ 'my-backup/manifest.json': files['manifest.json'], 'my-backup/README.txt': files['README.txt'] })
    const parsed = await readBackupFile(asFile(nested, 'nested.zip'))
    expect(parsed.source).toBe('zip')
  })
})

// ---------- 5, 6. Invalid files and versions ----------
describe('rejects unusable files safely', () => {
  const cases: [string, Blob, RegExp][] = [
    ['broken JSON', new Blob(['{"app": "tint-and-tonic", '], { type: 'application/json' }), /not valid JSON/],
    ['JSON from another app', new Blob([JSON.stringify({ hello: 'world' })]), /not a Tint&Tonic backup/],
    ['binary garbage', new Blob([new Uint8Array([0, 159, 146, 150, 255, 0, 1])]), /not a text \(JSON\) or ZIP/],
    ['empty file', new Blob([]), /empty/],
    ['damaged ZIP', new Blob([new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3, 4, 5])]), /damaged/],
    ['ZIP without manifest', zipOf({ 'notes.txt': 'hi' }), /manifest\.json/],
    ['newer format version', new Blob([JSON.stringify(manifest({}, { formatVersion: 99, imageMode: 'references' }))]), /newer Tint&Tonic/],
    ['unsupported old version', new Blob([JSON.stringify(manifest({}, { formatVersion: 0, imageMode: 'references' }))]), /version 0 is not supported/],
    ['missing data lists', new Blob([JSON.stringify({ ...manifest({}, { imageMode: 'references' }), data: { polishes: [] } })]), /"combinations" list/],
    ['bare ZIP manifest imported as JSON', new Blob([JSON.stringify(manifest({}))]), /Import the whole \.zip/],
  ]
  it.each(cases)('%s', async (_label, blob, message) => {
    await expect(readBackupFile(asFile(blob, 'x'))).rejects.toThrow(BackupFileError)
    await expect(readBackupFile(asFile(blob, 'x'))).rejects.toThrow(message)
  })

  // 13. Preserving existing data after a rejected import
  it('leaves existing data untouched after a rejected file', async () => {
    await seedDemoDataIfNeeded()
    await polishWithPhoto('Keep me', 4)
    const before = await snapshotCounts()
    const beforePolishes = await listPolishes()
    await expect(readBackupFile(asFile(new Blob(['nope']), 'bad.json'))).rejects.toThrow()
    expect(await snapshotCounts()).toEqual(before)
    expect(await listPolishes()).toEqual(beforePolishes)
  })
})

// ---------- record-level validation ----------
describe('record validation', () => {
  it('rejects bad records individually and keeps good ones', async () => {
    const m = manifest(
      {
        polishes: [
          rawPolish('ok'),
          rawPolish('bad-hex', { hex: 'pink' }),
          rawPolish('bad-finish', { finish: 'velvet' }),
          rawPolish('no-name', { name: '' }),
          rawPolish('sample', { isDemo: true }),
          { nonsense: true },
          rawPolish('coats', { coats: 12 }),
        ],
      },
      { imageMode: 'references' },
    )
    const parsed = await readBackupFile(asFile(new Blob([JSON.stringify(m)]), 'b.json'))
    expect(parsed.polishes.map((p) => p.id)).toEqual(['ok', 'coats'])
    expect(parsed.polishes[1].coats).toBe(6)
    expect(parsed.warnings.join(' ')).toMatch(/coats adjusted from 12 to 6/)
    expect(parsed.rejected.map((r) => r.reason)).toEqual([
      'invalid colour',
      'unknown finish "velvet"',
      'missing shade name',
      'sample shades are not imported',
      'missing or invalid id',
    ])
  })
})

// ---------- 7. Missing / corrupt image files ----------
describe('missing and damaged photos', () => {
  it('imports the record without its photo when the file is missing from the ZIP', async () => {
    const m = manifest({
      polishes: [rawPolish('p1', { imageId: 'img_gone' }), rawPolish('p2', { imageId: 'img_bad' }), rawPolish('p3', { imageId: 'img_ok' })],
      images: [
        { id: 'img_gone', type: 'image/jpeg', width: 1, height: 1, size: 9, createdAt: 1, file: 'images/img_gone.jpg' },
        { id: 'img_bad', type: 'image/jpeg', width: 1, height: 1, size: 4, createdAt: 1, file: 'images/img_bad.jpg' },
        { id: 'img_ok', type: 'image/png', width: 1, height: 1, size: 11, createdAt: 1, file: 'images/img_ok.png' },
      ],
    })
    const zip = zipOf({ 'manifest.json': JSON.stringify(m), 'images/img_bad.jpg': new Uint8Array([1, 2, 3, 4]), 'images/img_ok.png': pngBytes() })
    const parsed = await readBackupFile(asFile(zip, 'b.zip'))
    expect(parsed.images.get('img_gone')?.problem).toMatch(/missing from the ZIP/)
    expect(parsed.images.get('img_bad')?.problem).toMatch(/damaged or not an image/)
    const plan = await previewImport(parsed, 'skip')
    expect(plan.photos).toEqual({ restored: 1, missing: 2 })
    expect(plan.add.polishes).toHaveLength(3)

    await runImport(parsed, 'skip')
    const byId = new Map((await listPolishes()).map((p) => [p.id, p]))
    expect(byId.get('p1')!.imageId).toBeUndefined()
    expect(byId.get('p2')!.imageId).toBeUndefined()
    expect(await bytesOf((await getImage(byId.get('p3')!.imageId!))!.blob)).toEqual([...pngBytes()])
  })

  it('detects a truncated photo by its recorded size', async () => {
    const m = manifest({
      polishes: [rawPolish('p1', { imageId: 'img_1' })],
      images: [{ id: 'img_1', type: 'image/jpeg', width: 1, height: 1, size: 9000, createdAt: 1, file: 'images/img_1.jpg' }],
    })
    const parsed = await readBackupFile(asFile(zipOf({ 'manifest.json': JSON.stringify(m), 'images/img_1.jpg': jpegBytes(1) }), 'b.zip'))
    expect(parsed.images.get('img_1')?.problem).toMatch(/incomplete/)
  })

  it('refuses unsafe paths inside the archive', async () => {
    const m = manifest({
      polishes: [rawPolish('p1', { imageId: 'img_1' })],
      images: [{ id: 'img_1', type: 'image/jpeg', width: 1, height: 1, size: 9, createdAt: 1, file: '../../etc/passwd' }],
    })
    const parsed = await readBackupFile(asFile(zipOf({ 'manifest.json': JSON.stringify(m) }), 'b.zip'))
    expect(parsed.images.get('img_1')?.problem).toMatch(/no valid file path/)
  })
})

// ---------- 8, 10. Duplicate polish ids ----------
describe('duplicate polishes', () => {
  it('rejects an id repeated inside the backup (first one wins)', async () => {
    const m = manifest({ polishes: [rawPolish('same', { name: 'First' }), rawPolish('same', { name: 'Second' })] }, { imageMode: 'references' })
    const parsed = await readBackupFile(asFile(new Blob([JSON.stringify(m)]), 'b.json'))
    expect(parsed.polishes.map((p) => p.name)).toEqual(['First'])
    expect(parsed.rejected[0]).toMatchObject({ label: 'Second', reason: expect.stringMatching(/more than once/) })
  })

  it('never overwrites a changed local polish: skip keeps yours, copy adds a second record', async () => {
    const { polish } = await polishWithPhoto('Original', 30)
    const { blob } = await exportBackup({ kind: 'zip' })
    // user edits the polish after exporting
    await updatePolish(polish.id, input({ name: 'Edited locally', imageId: polish.imageId, notes: 'changed' }))

    const parsed = await readBackupFile(asFile(blob, 'b.zip'))
    const skipPlan = await previewImport(parsed, 'skip')
    expect(skipPlan.conflicts).toEqual([{ kind: 'polish', id: polish.id, label: 'Original', resolution: 'kept-yours' }])
    expect(skipPlan.add.polishes).toHaveLength(0)
    await runImport(parsed, 'skip')
    let all = await listPolishes()
    expect(all).toHaveLength(1)
    expect(all[0]).toMatchObject({ id: polish.id, name: 'Edited locally', notes: 'changed' })

    const copyPlan = await runImport(parsed, 'copy')
    expect(copyPlan.conflicts[0].resolution).toBe('imported-as-copy')
    all = await listPolishes()
    expect(all).toHaveLength(2)
    const local = all.find((p) => p.id === polish.id)!
    const copy = all.find((p) => p.id !== polish.id)!
    expect(local.name).toBe('Edited locally')
    expect(copy).toMatchObject({ name: 'Original', notes: 'two coats' })
    expect(copy.id).toMatch(/^pol_/)
    // the copy got its own photo; the local photo is untouched
    expect(copy.imageId).not.toBe(local.imageId)
    expect(await bytesOf((await getImage(local.imageId!))!.blob)).toEqual([...jpegBytes(30)])
    expect(await bytesOf((await getImage(copy.imageId!))!.blob)).toEqual([...jpegBytes(30)])
  })

  it('flags same brand + name with a different id as a possible duplicate', async () => {
    await createPolish(input({ name: 'Rosy' }))
    const m = manifest({ polishes: [rawPolish('other-id', { brand: 'Home Lacquer', name: 'Rosy' })] }, { imageMode: 'references' })
    const plan = await previewImport(await readBackupFile(asFile(new Blob([JSON.stringify(m)]), 'b.json')), 'skip')
    expect(plan.possibleDuplicates).toEqual([{ label: 'Home Lacquer Rosy' }])
    expect(plan.add.polishes).toHaveLength(1)
  })
})

// ---------- 9. Duplicate image ids ----------
describe('duplicate photos', () => {
  it('rejects an image id repeated inside the backup', async () => {
    const entry = { id: 'img_1', type: 'image/jpeg', width: 1, height: 1, size: 9, createdAt: 1, file: 'images/img_1.jpg' }
    const m = manifest({ polishes: [rawPolish('p1', { imageId: 'img_1' })], images: [entry, { ...entry, file: 'images/other.jpg' }] })
    const parsed = await readBackupFile(asFile(zipOf({ 'manifest.json': JSON.stringify(m), 'images/img_1.jpg': jpegBytes(1) }), 'b.zip'))
    expect(parsed.rejected).toEqual([expect.objectContaining({ kind: 'photo', id: 'img_1', reason: expect.stringMatching(/more than once/) })])
    expect(parsed.images.get('img_1')?.blob).not.toBeNull()
  })

  it('gives an imported photo a new id when that id already exists locally, leaving the local photo alone', async () => {
    const { polish, bytes: localBytes } = await polishWithPhoto('Local', 60)
    const clashId = polish.imageId!
    const m = manifest({
      polishes: [rawPolish('incoming', { imageId: clashId })],
      images: [{ id: clashId, type: 'image/jpeg', width: 2, height: 2, size: 9, createdAt: 1, file: `images/${clashId}.jpg` }],
    })
    const parsed = await readBackupFile(asFile(zipOf({ 'manifest.json': JSON.stringify(m), [`images/${clashId}.jpg`]: jpegBytes(200) }), 'b.zip'))
    await runImport(parsed, 'skip')
    const incoming = (await listPolishes()).find((p) => p.id === 'incoming')!
    expect(incoming.imageId).toBeDefined()
    expect(incoming.imageId).not.toBe(clashId)
    expect(await bytesOf((await getImage(clashId))!.blob)).toEqual(localBytes)
    expect(await bytesOf((await getImage(incoming.imageId!))!.blob)).toEqual([...jpegBytes(200)])
  })
})

// ---------- combinations & manicures ----------
describe('combinations and manicures', () => {
  it('imports them and remaps references to copied polishes and photos', async () => {
    await seedDemoDataIfNeeded()
    // local polish with the same id but different content → will be copied
    const db = await getDB()
    await db.add('polishes', { ...(rawPolish('p1', { name: 'Local p1' }) as unknown as Polish) })
    const m = manifest({
      polishes: [rawPolish('p1', { name: 'Backup p1' })],
      combinations: [
        { id: 'c1', name: 'Sandwich', favourite: true, notes: '', createdAt: 1, updatedAt: 1, previewImageId: 'img_prev', layers: [{ polishId: 'p1', opacity: 0.5, coats: 2, finish: 'jelly', visible: true }, { polishId: 'demo_12', opacity: 1, coats: 1, finish: 'glitter', visible: true }] },
      ],
      manicures: [{ id: 'm1', name: 'Holiday', date: '2026-12-01', polishIds: ['p1'], notes: '', imageIds: ['img_mani'], createdAt: 1, updatedAt: 1 }],
      images: [
        { id: 'img_prev', type: 'image/png', width: 1, height: 1, size: 11, createdAt: 1, file: 'images/img_prev.png' },
        { id: 'img_mani', type: 'image/jpeg', width: 1, height: 1, size: 9, createdAt: 1, file: 'images/img_mani.jpg' },
      ],
    }, { referencedSampleIds: ['demo_12'] })
    await db.delete('polishes', 'demo_12') // the user removed this sample
    const zip = zipOf({ 'manifest.json': JSON.stringify(m), 'images/img_prev.png': pngBytes(), 'images/img_mani.jpg': jpegBytes(5) })
    const parsed = await readBackupFile(asFile(zip, 'b.zip'))
    const plan = await runImport(parsed, 'copy')

    const copyId = plan.add.polishes[0].id
    expect(copyId).not.toBe('p1')
    const combo = await db.get('combinations', 'c1')
    expect(combo!.layers.map((l) => l.polishId)).toEqual([copyId, 'demo_12'])
    expect(combo!.previewImageId).toBe('img_prev')
    const mani = await db.get('manicures', 'm1')
    expect(mani!.polishIds).toEqual([copyId])
    expect(await bytesOf((await getImage(mani!.imageIds[0]))!.blob)).toEqual([...jpegBytes(5)])
    expect(plan.warnings.join(' ')).toMatch(/1 sample shade that aren't in your studio/)
  })
})

// ---------- 12. Interrupted / failed import ----------
describe('atomic import', () => {
  it('rolls back everything when a write fails part-way', async () => {
    await polishWithPhoto('A', 1)
    await polishWithPhoto('B', 2)
    await polishWithPhoto('C', 3)
    const { blob } = await exportBackup({ kind: 'zip' })
    await resetDatabase()
    await createPolish(input({ name: 'Already here' }))

    const parsed = await readBackupFile(asFile(blob, 'b.zip'))
    const plan = planImport(parsed, await readLocalSnapshot(), 'skip')
    expect(plan.add.polishes).toHaveLength(3)
    expect(plan.add.images).toHaveLength(3)
    // Another tab creates a record with one of the planned ids before we commit:
    const db = await getDB()
    await db.add('polishes', { ...plan.add.polishes[2], name: 'Created elsewhere' })
    const before = await snapshotCounts()

    await expect(commitImport(plan)).rejects.toThrow(ImportFailedError)
    await expect(commitImport(plan)).rejects.toThrow(/Nothing was imported/)
    expect(await snapshotCounts()).toEqual(before) // no photos, no polishes from the import
    for (const img of plan.add.images) expect(await getImage(img.id)).toBeUndefined()
    expect((await db.get('polishes', plan.add.polishes[2].id))!.name).toBe('Created elsewhere')
  })

  it('runImport re-plans against the current studio so the same race resolves safely', async () => {
    await polishWithPhoto('A', 1)
    const { blob } = await exportBackup({ kind: 'zip' })
    await resetDatabase()
    const parsed = await readBackupFile(asFile(blob, 'b.zip'))
    const db = await getDB()
    await db.add('polishes', { ...parsed.polishes[0], name: 'Created elsewhere' })
    const plan = await runImport(parsed, 'skip')
    expect(plan.conflicts[0].resolution).toBe('kept-yours')
    expect((await listPolishes()).map((p) => p.name)).toEqual(['Created elsewhere'])
  })
})
