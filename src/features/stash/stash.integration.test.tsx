import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { ComingSoonPage } from '../placeholder/ComingSoonPage'
import { MAIN_NAV, navItem } from '../../app/navigation'
import userEvent from '@testing-library/user-event'
import { renderApp, resetDatabase } from '../../test/utils'
import { listPolishes } from '../../data/polishRepo'

beforeEach(resetDatabase)

describe('My Stash — end to end in jsdom', () => {
  it('dashboard shows 0 owned polishes but sample shades are clearly separate', async () => {
    renderApp('/')
    await waitFor(() => expect(screen.getByTestId('owned-count')).toHaveTextContent('0'))
    expect(screen.getByText('+ 18 sample shades')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /recently added/i })).toBeInTheDocument()
    expect(screen.getByText(/palette of the day/i)).toBeInTheDocument()
  })

  it('adds, edits, favourites, persists and deletes a polish', async () => {
    const user = userEvent.setup()
    const { unmount } = renderApp('/')
    await waitFor(() => expect(screen.getByTestId('owned-count')).toHaveTextContent('0'))

    // Quick add from the sidebar
    await user.click(screen.getAllByRole('button', { name: /quick add polish/i })[0])
    const dialog = await screen.findByRole('dialog', { name: /add a polish/i })

    // Submitting without a name shows an error and saves nothing
    await user.click(within(dialog).getByRole('button', { name: /add to stash/i }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/shade name/i)

    await user.type(within(dialog).getByLabelText(/shade name/i), 'Strawberry Milk')
    await user.type(within(dialog).getByLabelText(/^brand$/i), 'Home Lacquer')
    const hex = within(dialog).getByRole('textbox', { name: 'Bottle colour' })
    await user.clear(hex)
    await user.type(hex, '#F4B6C2')
    await user.click(within(dialog).getByRole('button', { name: 'Jelly' }))
    await user.click(within(dialog).getByRole('button', { name: /more coats/i }))
    await user.type(within(dialog).getByLabelText(/notes/i), 'Two coats and a glossy top.')
    await user.click(within(dialog).getByRole('button', { name: /add to stash/i }))

    // Lands on the detail page
    expect(await screen.findByRole('heading', { level: 1, name: 'Strawberry Milk' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByText('#F4B6C2')).toBeInTheDocument()
    expect(screen.getByText('Jelly')).toBeInTheDocument()
    expect(screen.getByText('3 coats')).toBeInTheDocument()

    let stored = await listPolishes()
    const created = stored.find((p) => p.name === 'Strawberry Milk')!
    expect(created).toMatchObject({ brand: 'Home Lacquer', hex: '#F4B6C2', finish: 'jelly', coats: 3, isDemo: false })

    // Edit
    await user.click(screen.getByRole('button', { name: /^edit$/i }))
    const editDialog = await screen.findByRole('dialog', { name: /edit strawberry milk/i })
    const name = within(editDialog).getByLabelText(/shade name/i)
    await user.clear(name)
    await user.type(name, 'Strawberry Milkshake')
    await user.click(within(editDialog).getByRole('button', { name: /save changes/i }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Strawberry Milkshake' })).toBeInTheDocument()

    // Favourite
    await user.click(screen.getByRole('button', { name: /add to favourites/i }))
    await waitFor(async () => expect((await listPolishes()).find((p) => p.id === created.id)?.favourite).toBe(true))

    // Persistence: a completely fresh app instance reads it back from IndexedDB
    unmount()
    renderApp('/stash?source=mine')
    const list = await screen.findByRole('list', { name: 'Polishes' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(1)
    expect(within(list).getByText('Strawberry Milkshake')).toBeInTheDocument()

    // Delete needs confirmation; cancelling keeps it
    await user.click(within(list).getByText('Strawberry Milkshake'))
    await screen.findByRole('heading', { level: 1, name: 'Strawberry Milkshake' })
    await user.click(screen.getByRole('button', { name: /^delete$/i }))
    let confirmDialog = await screen.findByRole('dialog', { name: /delete strawberry milkshake/i })
    await user.click(within(confirmDialog).getByRole('button', { name: /cancel/i }))
    expect((await listPolishes()).some((p) => p.id === created.id)).toBe(true)

    await user.click(screen.getByRole('button', { name: /^delete$/i }))
    confirmDialog = await screen.findByRole('dialog', { name: /delete strawberry milkshake/i })
    await user.click(within(confirmDialog).getByRole('button', { name: /delete polish/i }))
    await waitFor(async () => expect((await listPolishes()).some((p) => p.id === created.id)).toBe(false))
    expect(await screen.findByRole('heading', { level: 1, name: 'My Stash' })).toBeInTheDocument()
    stored = await listPolishes()
    expect(stored.every((p) => p.isDemo)).toBe(true)
  })

  it('global search suggests shades and opens the detail page', async () => {
    const user = userEvent.setup()
    renderApp('/')
    await waitFor(() => expect(screen.getByTestId('owned-count')).toHaveTextContent('0'))
    const box = screen.getAllByRole('combobox', { name: /search your stash/i })[0]
    await user.type(box, 'cherry')
    const option = await screen.findByRole('option', { name: /cherry cordial/i })
    await user.click(option)
    expect(await screen.findByRole('heading', { level: 1, name: 'Cherry Cordial' })).toBeInTheDocument()
  })

  it('global search Enter opens the filtered stash', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/')
    await waitFor(() => expect(screen.getByTestId('owned-count')).toHaveTextContent('0'))
    const box = screen.getAllByRole('combobox', { name: /search your stash/i })[0]
    await user.type(box, 'glossbox{Enter}')
    await screen.findByRole('heading', { level: 1, name: 'My Stash' })
    expect(router.state.location.search).toBe('?q=glossbox')
    const list = screen.getByRole('list', { name: 'Polishes' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(4)
  })

  it('stash filters by finish via the filter panel and shows an empty state', async () => {
    const user = userEvent.setup()
    renderApp('/stash')
    await screen.findByRole('list', { name: 'Polishes' })
    await user.click(screen.getByRole('button', { name: /filters/i }))
    const panel = document.getElementById('stash-filters')!
    await user.click(within(panel).getByRole('button', { name: 'Chrome' }))
    const list = screen.getByRole('list', { name: 'Polishes' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(1)
    expect(within(list).getByText('Mirror Mirror')).toBeInTheDocument()
    await user.click(within(panel).getByRole('button', { name: 'My bottles' }))
    expect(await screen.findByText(/nothing matches/i)).toBeInTheDocument()
  })

  it('settings can remove sample shades after confirmation', async () => {
    const user = userEvent.setup()
    renderApp('/settings')
    await screen.findByText(/18 sample shades in your studio/i)
    await user.click(screen.getByRole('button', { name: /remove samples/i }))
    const dialog = await screen.findByRole('dialog', { name: /remove all sample shades/i })
    await user.click(within(dialog).getByRole('button', { name: /remove samples/i }))
    expect(await screen.findByText(/no sample shades right now/i)).toBeInTheDocument()
    expect(await listPolishes()).toHaveLength(0)
  })

  it('the honest placeholder for unbuilt destinations has no pretend controls', async () => {
    // every destination is built as of Phase 5; the placeholder stays for future ones
    render(
      <MemoryRouter>
        <ComingSoonPage item={{ ...navItem('/playground'), ready: false }} intro="Something lovely." planned={['A planned thing']} />
      </MemoryRouter>,
    )
    expect(screen.getByRole('heading', { level: 1, name: 'Colour Playground' })).toBeInTheDocument()
    expect(screen.getByText(/nothing on this page works yet/i)).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })

  it('every navigation destination is built', () => {
    for (const item of MAIN_NAV) expect(item.ready).toBe(true)
  })
})
