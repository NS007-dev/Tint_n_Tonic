import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { strFromU8, unzipSync } from 'fflate'
import { renderApp, resetDatabase } from '../../test/utils'
import { createPolish, listPolishes, updatePolish } from '../../data/polishRepo'
import { getImage, saveImage } from '../../data/imageRepo'
import { exportBackup } from '../../data/backup'
import { getDB } from '../../data/db'
import type { PolishInput } from '../../data/types'

const input = (over: Partial<PolishInput> = {}): PolishInput => ({
  brand: 'Home Lacquer',
  name: 'Rosy',
  hex: '#E8A0B4',
  finish: 'creme',
  opacity: 'opaque',
  coats: 2,
  notes: '',
  favourite: false,
  ...over,
})
const jpeg = (seed: number) => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, seed, 0xff, 0xd9])

let downloads: Blob[] = []
beforeEach(async () => {
  await resetDatabase()
  downloads = []
  // jsdom has no object URLs or downloads: capture what would be saved
  URL.createObjectURL = vi.fn((b: Blob) => {
    downloads.push(b)
    return 'blob:test'
  }) as typeof URL.createObjectURL
  URL.revokeObjectURL = vi.fn()
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
})
afterEach(() => vi.restoreAllMocks())

async function openSettings() {
  const user = userEvent.setup()
  renderApp('/settings')
  await screen.findByText(/no backup yet/i)
  // buttons are disabled until the studio has loaded
  await waitFor(() => expect(screen.getByRole('button', { name: /export zip/i })).toBeEnabled())
  return user
}

describe('Backup & Restore in Settings', () => {
  it('exports a ZIP of own polishes and updates the backup status', async () => {
    const imageId = await saveImage(new Blob([jpeg(1)], { type: 'image/jpeg' }), 10, 10)
    await createPolish(input({ name: 'Mine', imageId }))
    const user = await openSettings()

    await user.click(screen.getByRole('button', { name: /export zip/i }))
    await waitFor(() => expect(screen.getByTestId('backup-status')).toHaveTextContent(/last backup today · zip with photos/i))
    expect(await screen.findByText(/backup downloaded: tint-and-tonic-backup-.*\.zip/i)).toBeInTheDocument()

    expect(downloads).toHaveLength(1)
    const files = unzipSync(new Uint8Array(await downloads[0].arrayBuffer()))
    const manifest = JSON.parse(strFromU8(files['manifest.json']))
    expect(manifest.data.polishes.map((p: { name: string }) => p.name)).toEqual(['Mine']) // samples excluded
    expect([...files[`images/${imageId}.jpg`]]).toEqual([...jpeg(1)])
  })

  it('exports JSON with or without embedded photos', async () => {
    const imageId = await saveImage(new Blob([jpeg(2)], { type: 'image/jpeg' }), 10, 10)
    await createPolish(input({ imageId }))
    const user = await openSettings()

    await user.click(screen.getByRole('button', { name: /export json/i }))
    await waitFor(() => expect(downloads).toHaveLength(1))
    expect(JSON.parse(await downloads[0].text()).imageMode).toBe('embedded')

    await user.click(screen.getByRole('checkbox', { name: /include photos inside the file/i }))
    await user.click(screen.getByRole('button', { name: /export json/i }))
    await waitFor(() => expect(downloads).toHaveLength(2))
    expect(JSON.parse(await downloads[1].text()).imageMode).toBe('references')
    // the status updates after an async IndexedDB write, so wait for it
    await waitFor(() => expect(screen.getByTestId('backup-status')).toHaveTextContent(/json \(no photos\)/i))
  })

  it('previews, resolves duplicates and imports a ZIP, restoring photos', async () => {
    // Build a real backup from a "previous" studio
    const imageId = await saveImage(new Blob([jpeg(9)], { type: 'image/jpeg' }), 10, 10)
    const shared = await createPolish(input({ name: 'Shared shade', imageId }))
    await createPolish(input({ name: 'Only in backup', finish: 'glitter' }))
    const { blob, filename } = await exportBackup({ kind: 'zip' })

    // Current studio: only the shared polish, edited since the backup
    await resetDatabase()
    const keepImage = await saveImage(new Blob([jpeg(50)], { type: 'image/jpeg' }), 10, 10)
    await (await getDB()).add('polishes', { ...shared, imageId: keepImage })
    await updatePolish(shared.id, input({ name: 'Shared shade (edited)', imageId: keepImage }))

    const user = await openSettings()
    await user.upload(screen.getByLabelText(/choose a backup file/i), new File([blob], filename, { type: 'application/zip' }))

    const dialog = await screen.findByRole('dialog', { name: /import a backup/i })
    const stats = await within(dialog).findByLabelText(/backup contents/i)
    expect(stats).toHaveTextContent(/Polishes\s*2\s*1 will be added/)
    expect(stats).toHaveTextContent(/Photos\s*1/)
    expect(within(dialog).getByText(/1 duplicate with different details/i)).toBeInTheDocument()
    expect(within(dialog).getByText(/1 polish, 0 photos, 0 combinations and 0 manicures will be added/i)).toBeInTheDocument()

    // Choose "import theirs as copies"
    await user.click(within(dialog).getByRole('radio', { name: /import theirs as copies/i }))
    await waitFor(() => expect(within(dialog).getByText(/2 polishes, 1 photo, 0 combinations and 0 manicures will be added/i)).toBeInTheDocument())
    await user.click(within(dialog).getByRole('button', { name: /import 2 records/i }))

    expect(await within(dialog).findByText(/added 2 polishes, 1 photo/i)).toBeInTheDocument()
    const all = await listPolishes()
    expect(all.filter((p) => !p.isDemo).map((p) => p.name).sort()).toEqual(['Only in backup', 'Shared shade', 'Shared shade (edited)'])
    const local = all.find((p) => p.name === 'Shared shade (edited)')!
    const copy = all.find((p) => p.name === 'Shared shade')!
    expect(local.id).toBe(shared.id)
    expect([...new Uint8Array(await (await getImage(local.imageId!))!.blob.arrayBuffer())]).toEqual([...jpeg(50)])
    expect([...new Uint8Array(await (await getImage(copy.imageId!))!.blob.arrayBuffer())]).toEqual([...jpeg(9)])

    await user.click(within(dialog).getByRole('button', { name: /done/i }))
    // The stash reflects the import without a reload
    await user.click(screen.getAllByRole('link', { name: /my stash/i })[0])
    expect(await screen.findByText('Only in backup')).toBeInTheDocument()
  })

  it('rejects an invalid file and changes nothing', async () => {
    await createPolish(input({ name: 'Precious' }))
    const user = await openSettings()
    const before = await listPolishes() // after the app has seeded its samples
    await user.upload(screen.getByLabelText(/choose a backup file/i), new File(['{"not": "a backup"}'], 'random.json', { type: 'application/json' }))
    const dialog = await screen.findByRole('dialog', { name: /import a backup/i })
    expect(await within(dialog).findByText(/this file can't be imported/i)).toBeInTheDocument()
    expect(within(dialog).getByText(/not a tint&tonic backup/i)).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: /^import/i })).not.toBeInTheDocument()
    expect(await listPolishes()).toEqual(before)
  })

  it('says when there is nothing new to import', async () => {
    await createPolish(input({ name: 'Same' }))
    const { blob } = await exportBackup({ kind: 'json' })
    const user = await openSettings()
    await user.upload(screen.getByLabelText(/choose a backup file/i), new File([blob], 'b.json', { type: 'application/json' }))
    const dialog = await screen.findByRole('dialog', { name: /import a backup/i })
    expect(await within(dialog).findByRole('button', { name: /nothing new to import/i })).toBeDisabled()
    expect(within(dialog).getByText(/1 record in this backup is identical/i)).toBeInTheDocument()
  })
})
