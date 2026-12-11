import { Link, NavLink, Outlet } from 'react-router'
import SyncIndicator from './SyncIndicator'
import LinkGoogleBanner from './LinkGoogleBanner'
import ThemeToggle from './ThemeToggle'
import { useAuth } from '../lib/auth'
import { CollectionsProvider, useCollections } from '../lib/data/collections'
import { useDailySnapshot } from '../lib/history'

const NAV = [
  { to: '/', label: 'Dashboard', end: true },
  { to: '/scelles', label: 'Scellés' },
  { to: '/gradees', label: 'Gradées' },
  { to: '/studio', label: 'Studio', wip: true },
  { to: '/reglages', label: 'Réglages' },
]

function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2.5" aria-label="PokéTracker, accueil">
      <span aria-hidden className="grid size-10 place-items-center rounded-xl border border-edge bg-[#ffffff] shadow-[0_1px_3px_rgba(0,0,0,.06)]">
        <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width="28" height="28" className="size-7" style={{ imageRendering: 'pixelated' }} />
      </span>
      <span className="text-lg font-bold tracking-tight sm:text-xl">PokéTracker.</span>
    </Link>
  )
}

function Avatar() {
  const { user } = useAuth()
  const initial = (user?.displayName ?? user?.email ?? '?').trim().charAt(0).toUpperCase()
  return (
    <Link to="/reglages" aria-label="Réglages du compte" className="grid size-10 place-items-center overflow-hidden rounded-full bg-accent-soft font-bold text-accent ring-accent/40 transition hover:ring-2">
      {user?.photoURL ? <img src={user.photoURL} alt="" className="size-full object-cover" referrerPolicy="no-referrer" /> : initial}
    </Link>
  )
}

/** Relevé quotidien des valeurs (pour la courbe d'évolution), quelle que soit la page ouverte. */
function SnapshotRecorder({ uid }: { uid: string }) {
  const { sealed, graded, synced } = useCollections()
  useDailySnapshot(uid, sealed, graded, synced)
  return null
}

export default function Layout() {
  const { user } = useAuth()
  return (
    <CollectionsProvider uid={user!.uid}>
      <SnapshotRecorder uid={user!.uid} />
      <div className="mx-auto min-h-dvh max-w-[1440px] px-4 pt-4 pb-28 md:px-7 md:pt-6 md:pb-10">
        <header className="flex items-center gap-4">
          <div className="flex-1"><Logo /></div>

          {/* Menu en pastilles (ordinateur / tablette) */}
          <nav aria-label="Navigation principale" className="hidden gap-1 rounded-full border border-edge/95 bg-tile/60 p-[5px] backdrop-blur md:flex">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.end}
                className={({ isActive }) =>
                  `rounded-full px-4 py-2 text-[13px] transition-colors ${
                    isActive ? 'bg-pill font-semibold text-text shadow-[0_1px_3px_rgba(0,0,0,.08)]' : 'font-medium text-muted hover:bg-tile/80 hover:text-accent'
                  }`
                }
              >
                {n.label}
                {n.wip && <span className="ml-1.5 rounded-full bg-warn-soft px-1.5 py-px text-[9px] font-bold tracking-wide text-warn-strong">WIP</span>}
              </NavLink>
            ))}
          </nav>

          <div className="flex flex-1 items-center justify-end gap-2.5">
            <span className="grid h-10 place-items-center rounded-full border border-edge bg-tile/80 px-3.5 max-sm:w-10 max-sm:px-0">
              <SyncIndicator />
            </span>
            <ThemeToggle />
            <span className="hidden md:block"><Avatar /></span>
          </div>
        </header>

        <main className="mt-7">
          <LinkGoogleBanner />
          <Outlet />
        </main>
      </div>

      {/* Barre d'onglets (mobile) */}
      <nav aria-label="Navigation principale" className="fixed inset-x-3 bottom-[calc(.75rem+env(safe-area-inset-bottom))] z-30 grid grid-cols-5 items-center rounded-full border border-edge/95 bg-surface-solid/90 p-1.5 shadow-[0_10px_30px_rgba(60,40,110,.15)] backdrop-blur-xl md:hidden">
        {NAV.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.end}
            className={({ isActive }) =>
              `rounded-full py-2.5 text-center text-[11px] font-semibold ${isActive ? 'bg-accent text-white' : 'text-muted'}`
            }
          >
            {n.label}
          </NavLink>
        ))}
      </nav>
    </CollectionsProvider>
  )
}
