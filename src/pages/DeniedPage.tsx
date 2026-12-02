import { useState } from 'react'
import { useAuth } from '../lib/auth'

export default function DeniedPage() {
  const { user, logOut } = useAuth()
  const [copied, setCopied] = useState(false)
  const uid = user?.uid ?? ''

  return (
    <div className="grid min-h-dvh place-items-center px-4">
      <div className="w-full max-w-md rounded-xl border border-border bg-surface p-8 shadow-sm">
        <h1 className="text-lg font-semibold tracking-tight">Accès refusé</h1>
        <p className="mt-2 text-sm text-text-2">
          Le compte <strong className="text-text">{user?.email}</strong> n’est pas autorisé à accéder à cette
          collection.
        </p>
        <p className="mt-4 text-xs text-text-3">Identifiant du compte (à copier dans les règles Firebase) :</p>
        <div className="mt-1 flex items-center gap-2">
          <code className="flex-1 truncate rounded-md bg-text/5 px-3 py-2 font-mono text-xs">{uid}</code>
          <button
            type="button"
            className="rounded-md border border-border px-3 py-2 text-xs font-medium hover:bg-accent-soft hover:text-accent"
            onClick={() => {
              navigator.clipboard?.writeText(uid).then(() => setCopied(true))
            }}
          >
            {copied ? 'Copié' : 'Copier'}
          </button>
        </div>
        <button
          type="button"
          onClick={logOut}
          className="mt-6 w-full rounded-lg border border-border px-4 py-2.5 text-sm font-medium hover:bg-accent-soft hover:text-accent"
        >
          Se déconnecter
        </button>
      </div>
    </div>
  )
}
