import { createBrowserRouter, Link, Outlet } from 'react-router'
import { AppShell } from './AppShell'
import { navItem } from './navigation'
import { PolishEditorProvider } from '../features/stash/PolishEditorProvider'
import { DashboardPage } from '../features/dashboard/DashboardPage'
import { StashPage } from '../features/stash/StashPage'
import { PolishDetailPage } from '../features/stash/PolishDetailPage'
import { SettingsPage } from '../features/settings/SettingsPage'
import { ComingSoonPage } from '../features/placeholder/ComingSoonPage'
import { EmptyState } from '../components/EmptyState'

function Root() {
  // The editor needs router context (it navigates after creating a polish).
  return (
    <PolishEditorProvider>
      <Outlet />
    </PolishEditorProvider>
  )
}

function NotFound() {
  return (
    <div className="card">
      <EmptyState
        title="This page has chipped"
        action={
          <Link to="/" className="text-cherry underline underline-offset-4">
            Back to your studio
          </Link>
        }
      >
        We couldn't find that page.
      </EmptyState>
    </div>
  )
}

export const routes = [
  {
    element: <Root />,
    children: [
      {
        element: <AppShell />,
        children: [
          { index: true, element: <DashboardPage /> },
          { path: 'stash', element: <StashPage /> },
          { path: 'stash/:id', element: <PolishDetailPage /> },
          {
            path: 'lab',
            element: (
              <ComingSoonPage
                item={navItem('/lab')}
                intro="Stack polishes on a canvas nail to see how they might layer together."
                planned={[
                  'Pick a base and add layers, each with its own opacity, coats, finish and visibility',
                  'Simulations for sheers, jellies, glitter and shimmer toppers, pearls, and glossy or matte top coats',
                  'Jelly sandwiches and side-by-side comparison',
                  'Save combinations with a preview image and notes',
                ]}
              />
            ),
          },
          {
            path: 'try-on',
            element: (
              <ComingSoonPage
                item={navItem('/try-on')}
                intro="Live, on-device virtual try-on using your camera."
                planned={[
                  'Hand tracking with MediaPipe Hand Landmarker, running locally in your browser',
                  'Estimated nail regions with manual correction where detection isn’t precise',
                  'Overlays that keep camera highlights and shadows, with opacity and finish controls',
                  'Before/after toggle and screenshots saved straight to your Mani Diary',
                ]}
              />
            ),
          },
          {
            path: 'diary',
            element: (
              <ComingSoonPage
                item={navItem('/diary')}
                intro="A scrapbook-style journal of every manicure you wear."
                planned={['Photos, dates, names and the polishes you used', 'Base and top coats, wear time and notes', 'A chronological, editorial gallery']}
              />
            ),
          },
          {
            path: 'playground',
            element: (
              <ComingSoonPage
                item={navItem('/playground')}
                intro="Playful ways to rediscover the bottles you already own."
                planned={['Manicure randomizer and skittle generator', 'Seasonal palettes and a mood generator', 'Dupe finder that uses colour distance, with clearly approximate matches']}
              />
            ),
          },
          { path: 'settings', element: <SettingsPage /> },
          { path: '*', element: <NotFound /> },
        ],
      },
    ],
  },
]

export const createRouter = () => createBrowserRouter(routes)
