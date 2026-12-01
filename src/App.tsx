import { Navigate, Route, Routes } from 'react-router'
import { useAuth } from './lib/auth'
import Layout from './components/Layout'
import LoginPage from './pages/LoginPage'
import DeniedPage from './pages/DeniedPage'
import DashboardPage from './pages/DashboardPage'
import PlaceholderPage from './pages/PlaceholderPage'
import SettingsPage from './pages/SettingsPage'
import MigrationPage from './pages/MigrationPage'
import SealedPage from './pages/sealed/SealedPage'

export default function App() {
  const { status } = useAuth()

  if (status === 'loading') {
    return (
      <div className="grid min-h-dvh place-items-center text-sm text-text-3" role="status">
        Chargement…
      </div>
    )
  }
  if (status === 'signedOut') return <LoginPage />
  if (status === 'denied') return <DeniedPage />

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<DashboardPage />} />
        <Route path="scelles" element={<SealedPage />} />
        <Route path="gradees" element={<PlaceholderPage title="Cartes gradées" version="3.3" />} />
        <Route path="reglages" element={<SettingsPage />} />
        <Route path="reglages/migration" element={<MigrationPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
