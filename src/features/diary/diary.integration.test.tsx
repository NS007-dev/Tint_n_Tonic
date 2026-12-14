import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp, resetDatabase } from '../../test/utils'
import { createPolish, deletePolish } from '../../data/polishRepo'
import { listManicures } from '../../data/journalRepo'
import { getDB } from '../../data/db'
import { getImage } from '../../data/imageRepo'
import { saveManicure } from '../../data/manicureRepo'
import type { PolishInput } from '../../data/types'
import { groupByMonth, manicureTitle, wearLabel } from './diaryModel'

// jsdom can't decode or re-encode images: prepareImage passes the file through with fixed dimensions.
vi.mock('../../lib/image', async (orig) => ({
  ...(await orig<typeof import('../../lib/image')>()),
  prepareImage: vi.fn(async (file: Blob) => {
    if (!file.type.startsWith('image/')) throw new Error('That file is not an image.')
    return { blob: new Blob([await file.arrayBuffer()], { type: 'image/jpeg' }), width: 120, height: 150 }
  }),
}))

const realCreate = URL.createObjectURL
const realRevoke = URL.revokeObjectURL
beforeAll(() => {
  let n = 0
  URL.createObjectURL = vi.fn(() => `blob:test/${++n}`)
  URL.revokeObjectURL = vi.fn()
})
afterAll(() => {
  URL.createObjectURL = realCreate
  URL.revokeObjectURL = realRevoke
})

const polishInput = (name: string, hex: string): PolishInput => ({ brand: 'Test Lacquer', name, hex, secondaryHex: '#FFFFFF', finish: 'creme', opacity: 'opaque', coats: 2, notes: '', favourite: false })
const photo = (name: string, seed: number) => new File([new Uint8Array([0xff, 0xd8, 0xff, seed, 0xff, 0xd9])], name, { type: 'image/jpeg' })

beforeEach(async () => {
  await resetDatabase()
})

describe('diary helpers', () => {
  it('groups by month in order, titles blank entries by date and labels wear time', () => {
    const m = (id: string, date: string) => ({ id, name: '', date, polishIds: [], notes: '', imageIds: [], createdAt: 1, updatedAt: 1 })
    const groups = groupByMonth([m('a', '2026-12-10'), m('b', '2026-12-01'), m('c', '2026-11-30')])
    expect(groups.map((g) => [g.key, g.items.map((x) => x.id)])).toEqual([['2026-12', ['a', 'b']], ['2026-11', ['c']]])
    expect(manicureTitle({ name: '', date: '2026-12-10' })).toMatch(/^Manicure · /)
    expect(manicureTitle({ name: ' Holiday ', date: '2026-12-10' })).toBe('Holiday')
    expect(wearLabel(undefined)).toBeNull()
    expect(wearLabel(0.5)).toBe('Lasted ½ day')
    expect(wearLabel(1)).toBe('Lasted 1 day')
    expect(wearLabel(3.5)).toBe('Lasted 3½ days')
  })
})

describe('Mani Diary', () => {
  it('logs, shows, survives a reload, edits and deletes an entry', async () => {
    const cherry = await createPolish(polishInput('Cherry Pop', '#9B1B30'))
    const lilac = await createPolish(polishInput('Test Lilac', '#C8B6E2'))
    const user = userEvent.setup()
    const first = renderApp('/diary')

    // empty state → log form
    expect(await screen.findByText(/your diary is blank/i)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /log your first manicure/i }))
    const dialog = await screen.findByRole('dialog', { name: /log a manicure/i })
    const form = within(dialog)
    await waitFor(() => expect(form.getByLabelText(/^name/i)).toHaveFocus()) // dialog's initial focus

    await user.type(form.getByLabelText(/^name/i), 'Cherry week')
    const date = form.getByLabelText(/^date/i) as HTMLInputElement
    await user.clear(date)
    await user.type(date, '2026-12-08')
    await user.upload(form.getByLabelText(/choose manicure photos/i), [photo('a.jpg', 1), photo('b.jpg', 2)])
    await waitFor(() => expect(form.getAllByTestId('form-photo')).toHaveLength(2))
    await user.click(form.getByRole('button', { name: /add polish/i }))
    const picker = await screen.findByRole('dialog', { name: /add a polish to this manicure/i })
    await user.click(within(picker).getByRole('button', { name: /cherry pop/i }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /add a polish/i })).not.toBeInTheDocument())
    await user.type(form.getByLabelText(/base coat/i), 'Bonder')
    await user.type(form.getByLabelText(/top coat/i), 'Seche Vite')
    await user.type(form.getByLabelText(/wear time/i), '6')
    await user.type(form.getByLabelText(/notes/i), 'Chipped on day five.')
    await user.click(form.getByRole('button', { name: /save to diary/i }))

    // lands on the detail page
    expect(await screen.findByRole('heading', { level: 1, name: 'Cherry week' })).toBeInTheDocument()
    expect(screen.getByText('Lasted 6 days')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /cherry pop/i })).toHaveAttribute('href', `/stash/${cherry.id}`)
    expect(screen.getByText('Bonder')).toBeInTheDocument()
    expect(screen.getByText('Chipped on day five.')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /show photo/i })).toHaveLength(2)

    const [saved] = await listManicures()
    expect(saved).toMatchObject({ name: 'Cherry week', date: '2026-12-08', polishIds: [cherry.id], baseCoat: 'Bonder', topCoat: 'Seche Vite', wearDays: 6, notes: 'Chipped on day five.' })
    expect(saved.imageIds).toHaveLength(2)
    const [photoA, photoB] = saved.imageIds

    // reload: a fresh app instance reads it back from IndexedDB
    first.unmount()
    const second = renderApp('/diary')
    expect(await screen.findByRole('heading', { level: 2, name: /december 2026/i })).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: /cherry week/i }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Cherry week' })).toBeInTheDocument()

    // edit: rename, drop the first photo, add a polish, change wear time
    await user.click(screen.getByRole('button', { name: /^edit$/i }))
    const edit = within(await screen.findByRole('dialog', { name: /edit diary entry/i }))
    await waitFor(() => expect(edit.getByLabelText(/^name/i)).toHaveFocus())
    expect(edit.getByLabelText(/^name/i)).toHaveValue('Cherry week')
    await user.clear(edit.getByLabelText(/^name/i))
    await user.type(edit.getByLabelText(/^name/i), 'Cherry & lilac')
    await user.click(edit.getByRole('button', { name: /remove photo 1/i }))
    await user.click(edit.getByRole('button', { name: /add polish/i }))
    await user.click(within(await screen.findByRole('dialog', { name: /add a polish to this manicure/i })).getByRole('button', { name: /test lilac/i }))
    await user.clear(edit.getByLabelText(/wear time/i))
    await user.type(edit.getByLabelText(/wear time/i), '4.5')
    await user.click(edit.getByRole('button', { name: /save changes/i }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Cherry & lilac' })).toBeInTheDocument()
    expect(screen.getByText('Lasted 4½ days')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /test lilac/i })).toHaveAttribute('href', `/stash/${lilac.id}`)
    expect(screen.queryAllByRole('button', { name: /show photo/i })).toHaveLength(0) // one photo left: no thumbnail strip
    const [edited] = await listManicures()
    expect(edited.imageIds).toEqual([photoB])
    expect(edited.polishIds).toEqual([cherry.id, lilac.id])
    expect(await getImage(photoA)).toBeUndefined() // dropped photo deleted (nothing else used it)

    // delete (with confirmation) removes the entry and its photo
    await user.click(screen.getByRole('button', { name: /^delete$/i }))
    const confirmBox = await screen.findByRole('dialog', { name: /delete cherry & lilac/i })
    await user.click(within(confirmBox).getByRole('button', { name: /delete entry/i }))
    expect(await screen.findByText(/your diary is blank/i)).toBeInTheDocument()
    expect(await listManicures()).toEqual([])
    expect(await getImage(photoB)).toBeUndefined()
    expect(await (await getDB()).count('polishes')).toBeGreaterThanOrEqual(2) // polishes untouched
    second.unmount()
  })

  it('needs a valid date and keeps the form open with a message', async () => {
    const user = userEvent.setup()
    renderApp('/diary?new=1')
    const form = within(await screen.findByRole('dialog', { name: /log a manicure/i }))
    await waitFor(() => expect(form.getByLabelText(/^name/i)).toHaveFocus())
    await user.clear(form.getByLabelText(/^date/i))
    await user.click(form.getByRole('button', { name: /save to diary/i }))
    expect(await form.findByRole('alert')).toHaveTextContent(/choose the date/i)
    expect(await listManicures()).toEqual([])
  })

  it('asks before discarding unsaved changes', async () => {
    const user = userEvent.setup()
    renderApp('/diary?new=1')
    const form = within(await screen.findByRole('dialog', { name: /log a manicure/i }))
    await waitFor(() => expect(form.getByLabelText(/^name/i)).toHaveFocus())
    await user.type(form.getByLabelText(/^name/i), 'Half done')
    await user.click(form.getByRole('button', { name: /cancel/i }))
    const ask = await screen.findByRole('dialog', { name: /discard this entry/i })
    await user.click(within(ask).getByRole('button', { name: /cancel/i }))
    expect(screen.getByRole('dialog', { name: /log a manicure/i })).toBeInTheDocument()
    expect(screen.getByLabelText(/^name/i)).toHaveValue('Half done')
  })

  it('shows a deleted polish honestly, links entries from the polish and dashboard', async () => {
    const kept = await createPolish(polishInput('Kept Shade', '#AA3355'))
    const gone = await createPolish(polishInput('Gone Shade', '#335577'))
    const m = await saveManicure(null, { name: 'Two shades', date: '2026-11-20', polishIds: [kept.id, gone.id], notes: '' }, [])
    await deletePolish(gone.id)
    const user = userEvent.setup()

    const app = renderApp(`/diary/${m.id}`)
    expect(await screen.findByRole('heading', { level: 1, name: 'Two shades' })).toBeInTheDocument()
    expect(screen.getByText(/a polish that has since been deleted/i)).toBeInTheDocument()
    app.unmount()

    renderApp(`/stash/${kept.id}`)
    const link = await screen.findByRole('link', { name: /two shades/i })
    expect(link).toHaveAttribute('href', `/diary/${m.id}`)
    await user.click(link)
    expect(await screen.findByRole('heading', { level: 1, name: 'Two shades' })).toBeInTheDocument()
  })

  it('dashboard shows recent manicures linking to the diary', async () => {
    const m = await saveManicure(null, { name: 'Weekend red', date: '2026-12-01', polishIds: [], notes: '' }, [])
    renderApp('/')
    expect(await screen.findByRole('link', { name: /weekend red/i })).toHaveAttribute('href', `/diary/${m.id}`)
  })

  it('an unknown entry shows a friendly not-found state', async () => {
    renderApp('/diary/man_nope')
    expect(await screen.findByText(/this entry has chipped off/i)).toBeInTheDocument()
  })
})
