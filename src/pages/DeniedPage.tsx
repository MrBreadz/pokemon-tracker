import { useState } from 'react'
import { useAuth } from '../lib/auth'

export default function DeniedPage() {
  const { user, signIn, logOut } = useAuth()
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const uid = user?.uid ?? ''
  const email = user?.email ?? user?.providerData[0]?.email ?? 'inconnu'

  async function switchAccount() {
    setError(null)
    try {
      // La fenêtre Google propose de choisir un compte ; la connexion remplace l'actuelle.
      await signIn()
    } catch (e) {
      const code = (e as { code?: string }).code ?? ''
      if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        setError(code === 'auth/popup-blocked' ? 'La fenêtre de connexion a été bloquée : autorise les pop-ups pour ce site.' : 'Le changement de compte a échoué. Réessaie.')
      }
    }
  }

  return (
    <div className="grid min-h-dvh place-items-center px-4">
      <div className="glass w-full max-w-md p-7">
        <h1 className="text-xl font-semibold tracking-tight">Ce n’est pas le bon compte</h1>
        <p className="mt-3 text-sm text-text-2">Tu es connecté avec :</p>
        <p className="mt-1 rounded-2xl bg-white/85 px-4 py-3 text-[15px] font-semibold break-all">{email}</p>
        <p className="mt-3 text-sm text-text-2">
          Ce compte n’a pas accès à la collection. Choisis le compte Google que tu utilises sur ton ordinateur.
        </p>

        <button type="button" onClick={switchAccount} className="btn-primary mt-5 h-11 w-full text-sm transition hover:brightness-110">
          Changer de compte
        </button>
        <button
          type="button"
          onClick={logOut}
          className="mt-2.5 h-11 w-full rounded-full border border-white bg-white/85 text-sm font-medium transition-colors hover:border-accent/40 hover:bg-accent-soft hover:text-accent"
        >
          Se déconnecter
        </button>
        {error && <p className="mt-3 text-sm text-negative">{error}</p>}

        <details className="mt-6 text-xs text-text-2">
          <summary className="cursor-pointer hover:text-accent">Détails techniques</summary>
          <p className="mt-2">Identifiant de ce compte :</p>
          <div className="mt-1 flex items-center gap-2">
            <code className="flex-1 truncate rounded-lg bg-text/5 px-3 py-2 font-mono">{uid}</code>
            <button
              type="button"
              className="rounded-full border border-border bg-white px-3 py-2 font-medium hover:bg-accent-soft hover:text-accent"
              onClick={() => navigator.clipboard?.writeText(uid).then(() => setCopied(true))}
            >
              {copied ? 'Copié' : 'Copier'}
            </button>
          </div>
        </details>
      </div>
    </div>
  )
}
