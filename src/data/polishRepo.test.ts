import { beforeEach, describe, expect, it } from 'vitest'
import { resetDatabase } from '../test/utils'
import { createPolish, deleteDemoPolishes, deletePolish, listPolishes, setFavourite, updatePolish } from './polishRepo'
import { getImage, saveImage } from './imageRepo'
import { seedDemoDataIfNeeded, restoreDemoData } from './demoData'
import type { PolishInput } from './types'

const input = (over: Partial<PolishInput> = {}): PolishInput => ({
  brand: '  Test Brand ',
  name: ' Rosy ',
  hex: 'e8a',
  finish: 'creme',
  opacity: 'opaque',
  coats: 2,
  notes: '',
  favourite: false,
  ...over,
})

beforeEach(resetDatabase)

describe('polishRepo', () => {
  it('creates with cleaned values and lists newest first', async () => {
    const a = await createPolish(input())
    await new Promise((r) => setTimeout(r, 2))
    const b = await createPolish(input({ name: 'Second' }))
    expect(a.name).toBe('Rosy')
    expect(a.brand).toBe('Test Brand')
    expect(a.hex).toBe('#EE88AA')
    expect(a.isDemo).toBe(false)
    expect((await listPolishes()).map((p) => p.id)).toEqual([b.id, a.id])
  })

  it('rejects missing name and invalid colour', async () => {
    await expect(createPolish(input({ name: '  ' }))).rejects.toThrow(/shade name/)
    await expect(createPolish(input({ hex: 'nope' }))).rejects.toThrow(/valid colour/)
  })

  it('clamps coats', async () => {
    expect((await createPolish(input({ coats: 40 }))).coats).toBe(6)
    expect((await createPolish(input({ coats: 0 }))).coats).toBe(1)
  })

  it('updates, preserving createdAt and isDemo', async () => {
    const a = await createPolish(input())
    const u = await updatePolish(a.id, input({ name: 'Renamed', finish: 'jelly' }))
    expect(u.name).toBe('Renamed')
    expect(u.finish).toBe('jelly')
    expect(u.createdAt).toBe(a.createdAt)
    expect(u.isDemo).toBe(false)
  })

  it('deletes the old photo when replaced and on delete', async () => {
    const img1 = await saveImage(new Blob(['a'], { type: 'image/jpeg' }), 1, 1)
    const img2 = await saveImage(new Blob(['b'], { type: 'image/jpeg' }), 1, 1)
    const a = await createPolish(input({ imageId: img1 }))
    await updatePolish(a.id, input({ imageId: img2 }))
    expect(await getImage(img1)).toBeUndefined()
    expect(await getImage(img2)).toBeDefined()
    await deletePolish(a.id)
    expect(await getImage(img2)).toBeUndefined()
    expect(await listPolishes()).toHaveLength(0)
  })

  it('toggles favourite', async () => {
    const a = await createPolish(input())
    expect((await setFavourite(a.id, true)).favourite).toBe(true)
  })
})

describe('demo data', () => {
  it('seeds once, marks records as demo, and removal leaves own polishes alone', async () => {
    expect(await seedDemoDataIfNeeded()).toBe(true)
    expect(await seedDemoDataIfNeeded()).toBe(false)
    const mine = await createPolish(input())
    const all = await listPolishes()
    expect(all.filter((p) => p.isDemo).length).toBe(18)
    const removed = await deleteDemoPolishes()
    expect(removed).toBe(18)
    expect((await listPolishes()).map((p) => p.id)).toEqual([mine.id])
    // seeding again after removal does NOT resurrect samples
    expect(await seedDemoDataIfNeeded()).toBe(false)
    await restoreDemoData()
    expect((await listPolishes()).length).toBe(19)
  })
})
