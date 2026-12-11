import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import { useAuth } from './lib/auth'
import Layout from './components/Layout'
import LoginPage from './pages/LoginPage'
import DeniedPage from './pages/DeniedPage'
import DashboardPage from './pages/DashboardPage'
import SettingsPage from './pages/SettingsPage'
import MigrationPage from './pages/MigrationPage'
import ImportPage from './pages/ImportPage'
import SealedPage from './pages/sealed/SealedPage'
import GradedPage from './pages/graded/GradedPage'

// Studio photo (WIP) : la 3D n'est chargée qu'à l'ouverture de l'onglet
const StudioPage = lazy(() => import('./pages/studio/StudioPage'))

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
        <Route path="gradees" element={<GradedPage />} />
        <Route
          path="studio"
          element={
            <Suspense fallback={<p className="py-20 text-center text-sm text-text-3" role="status">Chargement du studio…</p>}>
              <StudioPage />
            </Suspense>
          }
        />
        <Route path="reglages" element={<SettingsPage />} />
        <Route path="reglages/migration" element={<MigrationPage />} />
        <Route path="reglages/import" element={<ImportPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
