import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import './index.css'
import App from './App'
import { AuthProvider } from './lib/auth'
import { SyncProvider } from './lib/sync'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter basename="/pokemon-tracker">
      <SyncProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </SyncProvider>
    </BrowserRouter>
  </StrictMode>,
)
