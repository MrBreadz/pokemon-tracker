import { useSync } from '../lib/sync'

const LABELS = {
  saved: { text: 'Enregistré', color: 'bg-positive' },
  saving: { text: 'Enregistrement…', color: 'bg-accent animate-pulse' },
  offline: { text: 'Hors ligne', color: 'bg-warning' },
  error: { text: 'Erreur d’enregistrement', color: 'bg-negative' },
} as const

export default function SyncIndicator() {
  const { state, pending } = useSync()
  const { text, color } = LABELS[state]
  const title =
    state === 'offline'
      ? pending > 0
        ? `${pending} modification(s) en attente : elles seront envoyées au retour du réseau.`
        : 'Pas de réseau : vos modifications seront envoyées au retour du réseau.'
      : state === 'saved'
        ? 'Toutes les modifications sont enregistrées en ligne.'
        : text
  return (
    <span className="inline-flex items-center gap-2 text-xs font-medium text-text-2" title={title} aria-live="polite">
      <span className={`size-2 rounded-full ${color}`} aria-hidden />
      {/* Sur petit écran : seulement la pastille (le texte reste lu par les lecteurs d'écran) */}
      <span className="max-sm:sr-only">{text}</span>
    </span>
  )
}
