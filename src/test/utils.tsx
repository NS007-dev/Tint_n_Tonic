import { render } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { routes } from '../app/routes'
import { StudioDataProvider } from '../data/StudioDataProvider'
import { FeedbackProvider } from '../components/Feedback'
import { closeDBForTests, DB_NAME } from '../data/db'
import { resetPreferencesForTests } from '../lib/preferences'

export async function resetDatabase() {
  await closeDBForTests()
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.deleteDatabase(DB_NAME)
    req.onsuccess = () => resolve()
    req.onerror = () => reject(req.error)
    req.onblocked = () => resolve()
  })
  resetPreferencesForTests()
}

export function renderApp(path = '/') {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  const utils = render(
    <StudioDataProvider>
      <FeedbackProvider>
        <RouterProvider router={router} />
      </FeedbackProvider>
    </StudioDataProvider>,
  )
  return { ...utils, router }
}
