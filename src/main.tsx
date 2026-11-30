import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/instrument-serif/latin-400.css'
import './styles/tokens.css'
import './styles/base.css'
import './styles/shell.css'
import './styles/calendar.css'
import './styles/panels.css'
import './styles/screens.css'
import './styles/logger.css'
import './styles/coach.css'
import { registerSW } from 'virtual:pwa-register'
import App from './App.tsx'

// Take a new release as soon as it's downloaded: the page reloads itself (logged values are already saved).
// Check again whenever the app comes back on screen, because a phone app that's only resumed never reloads.
registerSW({
  immediate: true,
  onRegisteredSW(_url, registration) {
    if (!registration) return
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') registration.update().catch(() => undefined)
    })
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
