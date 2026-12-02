import { Link, NavLink, Outlet } from 'react-router'
import SyncIndicator from './SyncIndicator'
import LinkGoogleBanner from './LinkGoogleBanner'
import { useAuth } from '../lib/auth'
import { CollectionsProvider, useCollections } from '../lib/data/collections'
import { useDailySnapshot } from '../lib/history'

const NAV = [
  { to: '/', label: 'Dashboard', end: true },
  { to: '/scelles', label: 'Scellés' },
  { to: '/gradees', label: 'Gradées' },
  { to: '/reglages', label: 'Réglages' },
]

function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2.5" aria-label="PokéTracker, accueil">
      <span aria-hidden className="grid size-9 place-items-center rounded-[10px] bg-accent">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2">
          <circle cx="12" cy="12" r="8" />
          <path d="M4 12h5m6 0h5" />
          <circle cx="12" cy="12" r="2.5" />
        </svg>
      </span>
      <span className="text-xl font-bold tracking-tight">PokéTracker.</span>
    </Link>
  )
}

function Avatar() {
  const { user } = useAuth()
  const initial = (user?.displayName ?? user?.email ?? '?').trim().charAt(0).toUpperCase()
  return (
    <Link to="/reglages" aria-label="Réglages du compte" className="grid size-10 place-items-center overflow-hidden rounded-full bg-[#c9cdf9] font-bold text-accent ring-accent/40 transition hover:ring-2">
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
          <nav aria-label="Navigation principale" className="hidden gap-1 rounded-full border border-white/95 bg-white/60 p-[5px] backdrop-blur md:flex">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.end}
                className={({ isActive }) =>
                  `rounded-full px-4 py-2 text-[13px] transition-colors ${
                    isActive ? 'bg-white font-semibold text-text shadow-[0_1px_3px_rgba(0,0,0,.08)]' : 'font-medium text-[#4a4f61] hover:bg-white/80 hover:text-accent'
                  }`
                }
              >
                {n.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex flex-1 items-center justify-end gap-2.5">
            <span className="rounded-full border border-white bg-white/80 px-3.5 py-2.5">
              <SyncIndicator />
            </span>
            <span className="hidden md:block"><Avatar /></span>
          </div>
        </header>

        <main className="mt-7">
          <LinkGoogleBanner />
          <Outlet />
        </main>
      </div>

      {/* Barre d'onglets (mobile) */}
      <nav aria-label="Navigation principale" className="fixed inset-x-3 bottom-3 z-30 grid grid-cols-4 rounded-full border border-white/95 bg-white/80 p-1.5 pb-[max(.375rem,env(safe-area-inset-bottom))] shadow-[0_10px_30px_rgba(60,40,110,.15)] backdrop-blur-xl md:hidden">
        {NAV.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.end}
            className={({ isActive }) =>
              `rounded-full py-2.5 text-center text-xs font-semibold ${isActive ? 'bg-accent text-white' : 'text-[#4a4f61]'}`
            }
          >
            {n.label}
          </NavLink>
        ))}
      </nav>
    </CollectionsProvider>
  )
}
