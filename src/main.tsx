import {ThemeProvider} from './Theme'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import AuthGate from './AuthGate.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider><AuthGate><App /></AuthGate></ThemeProvider>
  </StrictMode>,
)

import './Refresh.css'
