import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/fonts.css'
import './styles/tokens.css'
import './styles/base.css'
import './styles/shell.css'
import './styles/calendar.css'
import './styles/panels.css'
import './styles/analytics.css'
import './styles/screens.css'
import './styles/logger.css'
import './styles/coach.css'
import './styles/public.css'
import './styles/lanes.css'
import './styles/pool.css'
import './styles/print.css'
import { verifyLinkInUrl } from './auth/auth'
import { moveLegacyStorage } from './db/legacyStorage'
import { startPaletteClock } from './lib/palette'
import { LINK_ERROR_KEY, RESET_STEP_KEY } from './screens/AuthScreen'
import { supabase } from './sync/supabase'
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

// An email's confirm or reset link (?token_hash=…&type=…): check it, then open the right page.
if (supabase) {
  void verifyLinkInUrl(supabase.auth, window.location, window.history).then((outcome) => {
    if (!outcome) return
    if (outcome.kind === 'recovery') {
      sessionStorage.setItem(RESET_STEP_KEY, '1')
      window.location.hash = '#/reset'
    } else if (outcome.kind === 'confirmed') window.location.hash = '#/start'
    else {
      sessionStorage.setItem(LINK_ERROR_KEY, outcome.error)
      window.location.hash = '#/sign-in'
    }
  })
}

// Chlorine by day, Night Swim from 17:00 to 05:00 (the public pages' palette).
startPaletteClock()

// Data saved under the old name (Bot Bowman) moves across before the app reads anything.
void moveLegacyStorage()
  .catch((e: unknown) => console.error('Moving Bot Bowman data failed', e))
  .finally(() =>
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <App />
      </StrictMode>,
    ),
  )
