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
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
