import { beforeEach, describe, expect, it } from 'vitest'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp, resetDatabase } from '../../test/utils'
import { createPolish } from '../../data/polishRepo'
import { setPreferences } from '../../lib/preferences'
import { compositeColor, resolveLayers } from '../../lib/layering/compose'
import type { Finish, OpacityLevel, Polish, PolishInput } from '../../data/types'

const input = (name: string, hex: string, finish: Finish = 'creme', opacity: OpacityLevel = 'opaque', over: Partial<PolishInput> = {}): PolishInput => ({
  brand: 'Own Lacquer',
  name,
  hex,
  secondaryHex: '#FFFFFF',
  finish,
  opacity,
  coats: 2,
  notes: '',
  favourite: false,
  ...over,
})
const fingers = () => [0, 1, 2, 3, 4].map((i) => screen.getByTestId(`finger-${i}`).getAttribute('data-polish'))

beforeEach(async () => {
  await resetDatabase()
})

describe('Colour Playground', () => {
  it('explains an empty playground, mentioning hidden samples', async () => {
    setPreferences({ showDemo: false })
    renderApp('/playground')
    expect(await screen.findByText(/your playground needs some polish/i)).toBeInTheDocument()
    expect(screen.getByText(/18 sample shades are hidden/i)).toBeInTheDocument()
  })

  describe('dupe finder', () => {
    it('separates close matches, close colours with another finish, approximate matches and simulated layering', async () => {
      setPreferences({ showDemo: false })
      const target = await createPolish(input('Target Red', '#9B1B30'))
      await createPolish(input('Red Twin', '#9C1C31'))
      await createPolish(input('Shimmer Twin', '#9A1A2F', 'shimmer'))
      await createPolish(input('Red Cousin', '#B8475A'))
      await createPolish(input('Far Blue', '#1E5AA8'))
      renderApp(`/playground?tool=dupes&src=polish&polish=${target.id}`)

      const summary = await screen.findByTestId('dupe-target-summary')
      expect(summary).toHaveTextContent(/target red \(creme\)/i)
      const close = screen.getByTestId('group-close')
      expect(within(close).getByText('Red Twin')).toBeInTheDocument()
      expect(within(close).queryByText('Target Red')).not.toBeInTheDocument() // not its own dupe
      const finish = screen.getByTestId('group-finish')
      expect(within(finish).getByText(/close colour, different finish/i)).toBeInTheDocument()
      expect(within(finish).getByText('Shimmer Twin')).toBeInTheDocument()
      expect(within(finish).getByText('Shimmer')).toBeInTheDocument()
      expect(within(screen.getByTestId('group-approx')).getByText('Red Cousin')).toBeInTheDocument()
      expect(screen.queryByText('Far Blue')).not.toBeInTheDocument()
    })

    it('labels layered suggestions as simulated estimates', async () => {
      setPreferences({ showDemo: false })
      const base = await createPolish(input('Milk', '#F4F1EE'))
      const jelly = await createPolish(input('Berry Jelly', '#C2123F', 'jelly', 'semi-sheer'))
      await createPolish(input('Navy', '#1E2A5A'))
      const pool: Polish[] = [base, jelly]
      const hex = compositeColor(
        resolveLayers(
          [
            { polishId: base.id, opacity: 1, coats: 2, finish: 'creme', visible: true },
            { polishId: jelly.id, opacity: 1, coats: 1, finish: 'jelly', visible: true },
          ],
          (id) => pool.find((p) => p.id === id),
        ),
      )
      renderApp(`/playground?tool=dupes&hex=${encodeURIComponent(hex)}`)
      const layered = await screen.findByTestId('group-layered')
      expect(within(layered).getByText(/simulated estimate/i)).toBeInTheDocument()
      expect(within(layered).getByText(/estimates, not exact matches/i)).toBeInTheDocument()
      expect(within(layered).getByText('Milk')).toBeInTheDocument()
      expect(within(layered).getByText('Berry Jelly')).toBeInTheDocument()
    })

    it('includes samples only when shown, always with the Sample label', async () => {
      await createPolish(input('My Pink', '#E58FAE'))
      const app = renderApp('/playground?tool=dupes&hex=%23E58FAE')
      const close = await screen.findByTestId('group-close')
      expect(within(close).getByText('My Pink')).toBeInTheDocument()
      // with samples shown (the default) every sample row carries the badge
      const sampleRows = within(screen.getByRole('region', { name: /matches/i })).queryAllByText('Sample')
      const ownRows = within(screen.getByRole('region', { name: /matches/i })).getAllByRole('link')
      expect(ownRows.length).toBeGreaterThan(sampleRows.length) // owned + labelled samples
      expect(sampleRows.length).toBeGreaterThan(0)
      app.unmount()

      setPreferences({ showDemo: false })
      renderApp('/playground?tool=dupes&hex=%23E58FAE')
      await screen.findByTestId('group-close')
      expect(screen.queryByText('Sample')).not.toBeInTheDocument()
    })

    it('says so when nothing is close', async () => {
      setPreferences({ showDemo: false })
      await createPolish(input('Navy', '#1E2A5A'))
      renderApp('/playground?tool=dupes&hex=%23F5E663')
      expect(await screen.findByText(/nothing close in your stash/i)).toBeInTheDocument()
    })
  })

  describe('skittles and random pick', () => {
    const hexes = ['#C62828', '#F48FB1', '#FDD835', '#2E7D32', '#1565C0', '#6A1B9A', '#EF6C00', '#212121']

    it('keeps locked fingers through shuffles and every mode, and reproduces a hand from its URL', async () => {
      setPreferences({ showDemo: false })
      for (const [i, hex] of hexes.entries()) await createPolish(input(`Shade ${i}`, hex))
      const user = userEvent.setup()
      const app = renderApp('/playground?tool=skittles')
      await waitFor(() => expect(fingers().every(Boolean)).toBe(true)) // first visit rolls a hand
      const first = fingers()
      expect(new Set(first).size).toBe(5)

      await user.click(screen.getByRole('button', { name: /^lock thumb/i }))
      await user.click(screen.getByRole('button', { name: /^lock middle/i }))
      expect(screen.getByRole('button', { name: /^unlock thumb/i })).toHaveAttribute('aria-pressed', 'true')
      for (let k = 0; k < 6; k++) {
        await user.click(screen.getByRole('button', { name: /shuffle 3 unlocked/i }))
        const now = fingers()
        expect(now[0]).toBe(first[0])
        expect(now[2]).toBe(first[2])
        expect(new Set(now).size).toBe(5)
      }
      for (const mode of ['Close hues', 'Contrast', 'Gradient', 'Monochrome', 'Pure chance']) {
        await user.click(screen.getByRole('button', { name: mode }))
        expect(screen.getByRole('button', { name: mode })).toHaveAttribute('aria-pressed', 'true')
        expect(fingers()[0]).toBe(first[0])
        expect(fingers()[2]).toBe(first[2])
      }

      // the URL alone brings back the same hand and locks
      const url = app.router.state.location.pathname + app.router.state.location.search
      const hand = fingers()
      expect(url).toMatch(/nails=/)
      expect(url).toMatch(/locked=0%2C2|locked=0,2/)
      app.unmount()
      renderApp(url)
      await waitFor(() => expect(fingers()).toEqual(hand))
      expect(screen.getByRole('button', { name: /^unlock middle/i })).toBeInTheDocument()
    })

    it('two quick lock taps (no re-render in between) both stick, and Shuffle right after respects them', async () => {
      setPreferences({ showDemo: false })
      for (const [i, hex] of hexes.entries()) await createPolish(input(`Shade ${i}`, hex))
      const app = renderApp('/playground?tool=skittles')
      await waitFor(() => expect(fingers().every(Boolean)).toBe(true))
      const first = fingers()
      act(() => {
        fireEvent.click(screen.getByRole('button', { name: /^lock thumb/i }))
        fireEvent.click(screen.getByRole('button', { name: /^lock ring/i }))
        fireEvent.click(screen.getByRole('button', { name: /^shuffle$/i }))
      })
      await waitFor(() => expect(new URLSearchParams(app.router.state.location.search).get('locked')).toBe('0,3'))
      const now = fingers()
      expect(now[0]).toBe(first[0])
      expect(now[3]).toBe(first[3])
    })

    it('shows a clear empty state with too few polishes, while "pick one" still works', async () => {
      setPreferences({ showDemo: false })
      await createPolish(input('Only Red', '#C62828', 'creme', 'opaque', { favourite: true }))
      await createPolish(input('Only Blue', '#1565C0', 'shimmer'))
      const user = userEvent.setup()
      renderApp('/playground?tool=skittles')
      const empty = await screen.findByTestId('skittle-too-few')
      expect(empty).toHaveTextContent(/at least 5 polishes/i)
      expect(empty).toHaveTextContent(/you have 2 available, and 18 sample shades are hidden/i)

      await user.click(screen.getByRole('checkbox', { name: /favourites only/i }))
      await user.click(screen.getByRole('button', { name: /pick for me/i }))
      expect(await screen.findByTestId('random-pick')).toHaveTextContent('Only Red')
      await user.selectOptions(screen.getByLabelText(/finish/i), 'glitter')
      await user.click(screen.getByRole('button', { name: /pick for me/i }))
      expect(await screen.findByText(/no polish matches those filters/i)).toBeInTheDocument()
    })
  })

  describe('palettes', () => {
    it('filters by season and mood, and "Surprise me" puts a palette first', async () => {
      await createPolish(input('Burgundy', '#5C1A2B'))
      const user = userEvent.setup()
      renderApp('/playground?tool=palettes')
      await screen.findAllByTestId('palette-card')
      await user.click(within(screen.getByRole('group', { name: 'Season' })).getByRole('button', { name: 'Winter' }))
      await user.click(within(screen.getByRole('group', { name: 'Mood' })).getByRole('button', { name: 'Cosy' }))
      await waitFor(() => expect(screen.getAllByTestId('palette-card').map((c) => c.getAttribute('data-palette'))).toEqual(['advent']))
      expect(screen.getByText('Velvet Advent')).toBeInTheDocument()

      await user.click(within(screen.getByRole('group', { name: 'Season' })).getByRole('button', { name: 'Any' }))
      await user.click(within(screen.getByRole('group', { name: 'Mood' })).getByRole('button', { name: 'Any' }))
      await user.click(screen.getByRole('button', { name: /surprise me/i }))
      const firstCard = (await screen.findAllByTestId('palette-card'))[0]
      expect(within(firstCard).getByText(/your surprise palette/i)).toBeInTheDocument()
    })
  })
})
