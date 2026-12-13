import { beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp, resetDatabase } from '../../test/utils'
import { createPolish, deleteDemoPolishes, deletePolish } from '../../data/polishRepo'
import { seedDemoDataIfNeeded } from '../../data/demoData'
import { createCombination } from '../../data/combinationRepo'
import { listCombinations } from '../../data/journalRepo'
import type { Polish, PolishInput } from '../../data/types'

const make = (name: string, over: Partial<PolishInput> = {}) =>
  createPolish({ brand: 'Home', name, hex: '#B0102A', finish: 'creme', opacity: 'opaque', coats: 2, notes: '', favourite: false, ...over })

let base: Polish
let jelly: Polish
let glitter: Polish

beforeEach(async () => {
  await resetDatabase()
  await seedDemoDataIfNeeded()
  await deleteDemoPolishes() // only the user's own polishes in these tests
  base = await make('Milky Base', { hex: '#F4E8D6' })
  jelly = await make('Cherry Jelly', { finish: 'jelly', opacity: 'buildable' })
  glitter = await make('Gold Flakes', { finish: 'glitter', opacity: 'sheer', hex: '#F4EFE6', secondaryHex: '#D4AF37', coats: 1 })
})

const layerItems = () => within(screen.getByRole('list', { name: 'Layers' })).getAllByRole('listitem')
const layerNames = () => layerItems().map((li) => li.getAttribute('aria-label'))

async function pick(user: ReturnType<typeof userEvent.setup>, opener: RegExp, polishName: string) {
  await user.click(screen.getByRole('button', { name: opener }))
  const dialog = await screen.findByRole('dialog')
  await user.click(within(dialog).getByRole('button', { name: new RegExp(polishName) }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
}

describe('Layering Lab', () => {
  it('shows an empty state linking to My Stash when there are no polishes', async () => {
    await deletePolish(base.id)
    await deletePolish(jelly.id)
    await deletePolish(glitter.id)
    renderApp('/lab')
    expect(await screen.findByText(/nothing to layer yet/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /go to my stash/i })).toHaveAttribute('href', '/stash')
  })

  it('builds, edits, saves and reopens a combination', async () => {
    const user = userEvent.setup()
    const { unmount, router } = renderApp('/lab')
    await pick(user, /choose a base polish/i, 'Milky Base')
    await pick(user, /add a layer on top/i, 'Gold Flakes')
    await pick(user, /add a layer on top/i, 'Cherry Jelly')
    expect(layerNames()).toEqual(['Base: Milky Base', 'Layer 2: Gold Flakes', 'Layer 3: Cherry Jelly'])

    // reorder: jelly under the glitter
    await user.click(screen.getByRole('button', { name: 'Apply Cherry Jelly earlier' }))
    expect(layerNames()).toEqual(['Base: Milky Base', 'Layer 2: Cherry Jelly', 'Layer 3: Gold Flakes'])

    // visibility
    await user.click(screen.getByRole('button', { name: 'Hide Gold Flakes' }))
    expect(screen.getByRole('button', { name: 'Show Gold Flakes' })).toHaveAttribute('aria-pressed', 'true')

    // opacity, coats, finish on the jelly layer
    const jellyCard = layerItems()[1]
    fireEvent.change(within(jellyCard).getByLabelText('Opacity'), { target: { value: '40' } })
    expect(within(jellyCard).getByText(/40% ·/)).toBeInTheDocument()
    await user.click(within(jellyCard).getByRole('button', { name: 'More coats of Cherry Jelly' }))
    expect(within(jellyCard).getByLabelText('3 coats')).toBeInTheDocument()
    await user.selectOptions(within(jellyCard).getByLabelText('Finish'), 'shimmer')

    // approximate result + top coat
    expect(screen.getByTestId('approx-result')).toHaveTextContent(/Approximate result #[0-9A-F]{6}/)
    await user.click(screen.getByRole('radio', { name: 'Matte' }))
    expect(screen.getByRole('radio', { name: 'Matte' })).toHaveAttribute('aria-checked', 'true')

    // add and remove an extra layer
    await pick(user, /add a layer on top/i, 'Milky Base')
    expect(layerItems()).toHaveLength(4)
    await user.click(within(layerItems()[3]).getByRole('button', { name: 'Remove Milky Base' }))
    expect(layerItems()).toHaveLength(3)

    // save
    await user.click(screen.getByRole('button', { name: /save combination/i }))
    const dialog = await screen.findByRole('dialog', { name: /save combination/i })
    await user.click(within(dialog).getByRole('button', { name: /^save$/i }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/name/i)
    await user.type(within(dialog).getByLabelText(/name/i), 'Milk & cherry sandwich')
    await user.type(within(dialog).getByLabelText(/description/i), 'Glitter hidden for now')
    await user.click(within(dialog).getByRole('button', { name: /^save$/i }))

    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/lab\/cmb_/))
    const [stored] = await listCombinations()
    expect(stored).toMatchObject({ name: 'Milk & cherry sandwich', notes: 'Glitter hidden for now', topCoat: 'matte' })
    expect(stored.layers).toEqual([
      { polishId: base.id, opacity: 1, coats: 2, finish: 'creme', visible: true },
      { polishId: jelly.id, opacity: 0.4, coats: 3, finish: 'shimmer', visible: true },
      { polishId: glitter.id, opacity: 1, coats: 1, finish: 'glitter', visible: false },
    ])
    expect(router.state.location.pathname).toBe(`/lab/${stored.id}`)

    // reopen in a completely fresh app (persistence)
    unmount()
    renderApp(`/lab/${stored.id}`)
    expect(await screen.findByRole('heading', { level: 1, name: 'Milk & cherry sandwich' })).toBeInTheDocument()
    await waitFor(() => expect(layerNames()).toEqual(['Base: Milky Base', 'Layer 2: Cherry Jelly', 'Layer 3: Gold Flakes']))
    expect(screen.getByRole('radio', { name: 'Matte' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('button', { name: 'Show Gold Flakes' })).toBeInTheDocument()
    expect(screen.getByText(/all changes saved/i)).toBeInTheDocument()

    // edit and save changes (same record)
    await user.click(screen.getByRole('radio', { name: 'Glossy' }))
    await user.click(screen.getByRole('button', { name: /save changes/i }))
    const editDialog = await screen.findByRole('dialog', { name: /save changes/i })
    await user.click(within(editDialog).getByRole('button', { name: /^save changes$/i }))
    await waitFor(async () => expect((await listCombinations())[0].topCoat).toBe('glossy'))
    expect(await listCombinations()).toHaveLength(1)
  })

  it('duplicates and deletes saved combinations from the gallery', async () => {
    const user = userEvent.setup()
    await createCombination({ name: 'Original', notes: '', favourite: false, topCoat: 'glossy', layers: [{ polishId: jelly.id, opacity: 1, coats: 2, finish: 'jelly', visible: true }] })
    renderApp('/lab')
    const gallery = await screen.findByRole('list', { name: 'Saved combinations' })
    await user.click(within(gallery).getByRole('button', { name: 'Duplicate Original' }))
    await waitFor(() => expect(within(gallery).getByText('Original (copy)')).toBeInTheDocument())
    expect(await listCombinations()).toHaveLength(2)

    await user.click(within(gallery).getByRole('button', { name: 'Delete Original' }))
    const confirmDialog = await screen.findByRole('dialog', { name: /delete “original”/i })
    await user.click(within(confirmDialog).getByRole('button', { name: /delete combination/i }))
    await waitFor(() => expect(within(gallery).queryByText('Original')).not.toBeInTheDocument())
    expect((await listCombinations()).map((c) => c.name)).toEqual(['Original (copy)'])
  })

  it('handles combinations that reference deleted polishes', async () => {
    const user = userEvent.setup()
    const c = await createCombination({
      name: 'Has a ghost',
      notes: '',
      favourite: false,
      topCoat: 'none',
      layers: [
        { polishId: base.id, opacity: 1, coats: 2, finish: 'creme', visible: true },
        { polishId: jelly.id, opacity: 1, coats: 2, finish: 'jelly', visible: true },
      ],
    })
    await deletePolish(jelly.id)
    renderApp(`/lab/${c.id}`)
    await waitFor(() => expect(layerNames()).toEqual(['Base: Milky Base', 'Layer 2: Missing polish']))
    expect(within(layerItems()[1]).getByText('This polish is no longer in your stash.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /save changes/i })).toBeDisabled()
    expect(screen.getByText(/replace or remove missing polishes/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /choose a replacement/i }))
    const dialog = await screen.findByRole('dialog', { name: /swap polish/i })
    await user.click(within(dialog).getByRole('button', { name: /gold flakes/i }))
    await waitFor(() => expect(layerNames()).toEqual(['Base: Milky Base', 'Layer 2: Gold Flakes']))
    expect(screen.getByRole('button', { name: /save changes/i })).toBeEnabled()
  })

  it('warns before leaving with unsaved changes', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/lab')
    await pick(user, /choose a base polish/i, 'Cherry Jelly')
    await user.click(screen.getAllByRole('link', { name: /my stash/i })[0])
    const dialog = await screen.findByRole('dialog', { name: /leave without saving/i })
    await user.click(within(dialog).getByRole('button', { name: /keep editing/i }))
    expect(router.state.location.pathname).toBe('/lab')
    expect(layerNames()).toEqual(['Base: Cherry Jelly'])

    await user.click(screen.getAllByRole('link', { name: /my stash/i })[0])
    await user.click(within(await screen.findByRole('dialog', { name: /leave without saving/i })).getByRole('button', { name: /discard changes/i }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/stash'))
  })

  it('compares saved combinations side by side', async () => {
    const user = userEvent.setup()
    const a = await createCombination({ name: 'Pale', notes: '', favourite: false, topCoat: 'glossy', layers: [{ polishId: base.id, opacity: 1, coats: 2, finish: 'creme', visible: true }] })
    const b = await createCombination({ name: 'Deep', notes: '', favourite: false, topCoat: 'matte', layers: [{ polishId: jelly.id, opacity: 1, coats: 3, finish: 'jelly', visible: true }] })
    const c = await createCombination({ name: 'Sparkly', notes: '', favourite: false, topCoat: 'none', layers: [{ polishId: glitter.id, opacity: 1, coats: 2, finish: 'glitter', visible: true }] })

    // select from the gallery
    const { router } = renderApp('/lab')
    const gallery = await screen.findByRole('list', { name: 'Saved combinations' })
    const compare = screen.getByRole('button', { name: /^compare/i })
    expect(compare).toBeDisabled()
    await user.click(within(gallery).getByRole('checkbox', { name: 'Select Pale to compare' }))
    await user.click(within(gallery).getByRole('checkbox', { name: 'Select Deep to compare' }))
    await user.click(screen.getByRole('button', { name: /compare \(2\)/i }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/lab/compare'))
    expect(router.state.location.search).toBe(`?ids=${a.id},${b.id}`)

    const colA = await screen.findByRole('article', { name: 'Combination A: Pale' })
    const colB = screen.getByRole('article', { name: 'Combination B: Deep' })
    expect(within(colA).getByText(/glossy · 1 layer/i)).toBeInTheDocument()
    expect(within(colB).getByText(/matte · 1 layer/i)).toBeInTheDocument()
    expect(within(colB).getByRole('list', { name: 'Layers of Deep' })).toHaveTextContent(/Cherry Jelly · Jelly · 3× · 100%/)
    expect(screen.getByText(/A vs B:/).closest('p')).toHaveTextContent(/A vs B: \w.* overall colour \(ΔE \d+\.\d\)/)

    // swap B for C, then add a third column
    await user.selectOptions(within(colB).getByLabelText('Combination B'), c.id)
    expect(await screen.findByRole('article', { name: 'Combination B: Sparkly' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /add a third/i }))
    expect(await screen.findByRole('article', { name: 'Combination C: Deep' })).toBeInTheDocument()
    expect(screen.getAllByText(/^[ABC] vs [ABC]:$/)).toHaveLength(3)
  })

  it('compare page explains what is needed when fewer than two are saved', async () => {
    renderApp('/lab/compare')
    expect(await screen.findByText(/save two combinations to compare/i)).toBeInTheDocument()
  })

  it('favourite combinations appear on the dashboard and link into the Lab', async () => {
    const c = await createCombination({ name: 'Pinned recipe', notes: '', favourite: true, topCoat: 'glossy', layers: [{ polishId: jelly.id, opacity: 1, coats: 2, finish: 'jelly', visible: true }] })
    renderApp('/')
    expect(await screen.findByRole('link', { name: /pinned recipe/i })).toHaveAttribute('href', `/lab/${c.id}`)
  })
})
