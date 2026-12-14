import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router'
import '@fontsource-variable/bricolage-grotesque/standard.css'
import '@fontsource-variable/martian-mono/wdth.css'
import '@fontsource-variable/fraunces/soft-italic.css'
import '@fontsource-variable/nunito'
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
