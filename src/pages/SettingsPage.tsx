import { Link } from 'react-router'
import { useAuth } from '../lib/auth'
import { APP_VERSION } from '../version'

export default function SettingsPage() {
  const { user, logOut } = useAuth()
  return (
    <section className="max-w-xl">
      <h1 className="text-2xl font-semibold tracking-tight">Réglages</h1>

      <div className="mt-6 rounded-xl border border-border bg-surface p-5">
        <h2 className="text-sm font-semibold">Compte</h2>
        <div className="mt-3 flex items-center gap-3">
          {user?.photoURL && (
            <img src={user.photoURL} alt="" className="size-10 rounded-full" referrerPolicy="no-referrer" />
          )}
          <div className="min-w-0">
            <div className="truncate text-sm font-medium">{user?.displayName}</div>
            <div className="truncate text-xs text-text-2">{user?.email}</div>
          </div>
        </div>
        <button
          type="button"
          onClick={logOut}
          className="mt-4 rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-accent-soft hover:text-accent"
        >
          Se déconnecter
        </button>
      </div>

      <div className="mt-4 rounded-xl border border-border bg-surface p-5">
        <h2 className="text-sm font-semibold">Migration depuis la v2.8</h2>
        <p className="mt-1 text-sm text-text-2">Importer la collection de l’ancienne app (essai à blanc avant écriture).</p>
        <Link
          to="/reglages/migration"
          className="mt-4 inline-block rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-accent-soft hover:text-accent"
        >
          Ouvrir la migration
        </Link>
      </div>

      <p className="mt-6 text-xs text-text-3">PokéTracker v{APP_VERSION}</p>
    </section>
  )
}
