import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router'
import '@fontsource-variable/fraunces/opsz.css'
import '@fontsource-variable/fraunces/opsz-italic.css'
import '@fontsource-variable/dm-sans'
import './styles/index.css'
import { StudioDataProvider } from './data/StudioDataProvider'
import { FeedbackProvider } from './components/Feedback'
import { createRouter } from './app/routes'

const router = createRouter()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <StudioDataProvider>
      <FeedbackProvider>
        <RouterProvider router={router} />
      </FeedbackProvider>
    </StudioDataProvider>
  </StrictMode>,
)
