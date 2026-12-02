import { useState } from 'react'
import { useAuth } from '../lib/auth'

/**
 * Affiché tant que l'accès repose sur la session anonyme héritée de l'ancienne app.
 * Associer Google garde le même identifiant : données, photos et règles inchangées.
 */
export default function LinkGoogleBanner() {
  const { isAnonymous, linkGoogle } = useAuth()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<{ text: string; email?: string } | null>(null)
  const [done, setDone] = useState(false)

  if (!isAnonymous && !done) return null
  if (done) {
    return (
      <div className="glass mb-6 border-positive/30! bg-positive-soft/80! p-4 text-sm" role="status">
        ✓ Ton compte Google est associé. Tu peux maintenant te connecter avec Google sur ton téléphone : même collection, mêmes données.
      </div>
    )
  }

  async function onLink() {
    setBusy(true)
    setError(null)
    try {
      await linkGoogle()
      setDone(true)
    } catch (e) {
      const err = e as { code?: string; customData?: { email?: string } }
      const code = err.code ?? ''
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return
      if (code === 'auth/credential-already-in-use' || code === 'auth/email-already-in-use') {
        setError({
          text: 'Ce compte Google existe déjà séparément dans Firebase (créé lors de ta connexion sur le téléphone). Supprime-le dans la console Firebase, puis clique à nouveau sur « Associer ».',
          email: err.customData?.email,
        })
      } else if (code === 'auth/popup-blocked') {
        setError({ text: 'La fenêtre Google a été bloquée : autorise les pop-ups pour ce site.' })
      } else {
        setError({ text: 'L’association a échoué. Réessaie dans un instant.' })
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="glass mb-6 border-warning/40! p-5" role="region" aria-label="Associer ton compte Google">
      <div className="flex flex-wrap items-center gap-4">
        <div className="min-w-[260px] flex-1">
          <p className="text-sm font-semibold">Associe ton compte Google à ta collection</p>
          <p className="mt-1 text-sm text-text-2">
            Ton accès repose sur une session anonyme héritée de l’ancienne app : elle n’existe que dans ce navigateur.
            Associe ton compte Google pour te connecter aussi sur ton téléphone. Ta collection ne bouge pas.
          </p>
        </div>
        <button type="button" onClick={onLink} disabled={busy} className="btn-primary h-11 px-5 text-[13px] transition hover:brightness-110 disabled:opacity-50">
          {busy ? 'Association…' : 'Associer mon compte Google'}
        </button>
      </div>
      {error && (
        <div className="mt-3 rounded-2xl bg-negative/5 px-4 py-3 text-sm text-negative">
          {error.text}
          {error.email && <span className="block mt-1 text-text">Compte concerné : <strong>{error.email}</strong></span>}
          <a
            className="mt-1 block font-medium underline"
            href="https://console.firebase.google.com/project/pokemon-tracker-f4f67/authentication/users"
            target="_blank"
            rel="noreferrer"
          >
            Ouvrir la liste des comptes dans Firebase
          </a>
        </div>
      )}
    </div>
  )
}
