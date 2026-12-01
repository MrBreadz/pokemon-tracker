import { NavLink, Outlet } from 'react-router'
import SyncIndicator from './SyncIndicator'
import { useAuth } from '../lib/auth'
import { CollectionsProvider } from '../lib/data/collections'

const NAV = [
  { to: '/', label: 'Dashboard', end: true },
  { to: '/scelles', label: 'Scellés' },
  { to: '/gradees', label: 'Gradées' },
  { to: '/reglages', label: 'Réglages' },
]

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `rounded-md px-3 py-2 text-sm font-medium transition-colors ${
    isActive ? 'bg-text/5 text-text' : 'text-text-2 hover:bg-text/5 hover:text-text'
  }`

export default function Layout() {
  const { user } = useAuth()
  return (
    <CollectionsProvider uid={user!.uid}>
    <div className="min-h-dvh md:grid md:grid-cols-[220px_1fr]">
      {/* Barre latérale (ordinateur) */}
      <aside className="hidden border-r border-border bg-surface md:flex md:flex-col md:gap-6 md:p-4">
        <div className="px-3 pt-1 text-base font-semibold tracking-tight">PokéTracker</div>
        <nav className="flex flex-col gap-1">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={linkClass}>
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto px-3 pb-1">
          <SyncIndicator />
        </div>
      </aside>

      {/* En-tête (mobile) */}
      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-border bg-surface/90 px-4 py-3 backdrop-blur md:hidden">
        <span className="text-base font-semibold tracking-tight">PokéTracker</span>
        <SyncIndicator />
      </header>

      <main className="px-4 pt-6 pb-28 md:px-10 md:py-10">
        <div className="mx-auto max-w-6xl">
          <Outlet />
        </div>
      </main>

      {/* Barre d'onglets (mobile) */}
      <nav className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-4 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        {NAV.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.end}
            className={({ isActive }) =>
              `py-3 text-center text-xs font-medium ${isActive ? 'text-accent' : 'text-text-2'}`
            }
          >
            {n.label}
          </NavLink>
        ))}
      </nav>
    </div>
    </CollectionsProvider>
  )
}
