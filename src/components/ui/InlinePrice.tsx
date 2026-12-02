import { useState } from 'react'
import { euro } from '../../lib/calc'

/** Prix marché modifiable sur place : clic → champ, Entrée valide, Échap annule. Vide = prix inconnu. */
export default function InlinePrice({ value, onSave, label }: { value: number | null; onSave: (v: number | null) => void; label: string }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')

  if (!editing) {
    return (
      <button
        type="button"
        title="Modifier le prix marché"
        aria-label={`Modifier le prix marché de ${label}`}
        onClick={(e) => {
          e.stopPropagation()
          setDraft(value == null ? '' : String(value).replace('.', ','))
          setEditing(true)
        }}
        className="-mx-1.5 rounded px-1.5 py-0.5 tabular-nums hover:bg-accent-soft hover:text-accent hover:ring-1 hover:ring-accent/30"
      >
        {value == null ? <span className="text-xs font-medium text-warning">Manquant</span> : euro(value)}
      </button>
    )
  }

  const commit = () => {
    setEditing(false)
    const t = draft.trim().replace(/\s/g, '').replace(',', '.')
    const v = t === '' ? null : Number(t)
    if (v !== null && (!Number.isFinite(v) || v < 0)) return
    const rounded = v === null ? null : Math.round(v * 100) / 100
    if (rounded !== value) onSave(rounded)
  }

  return (
    <input
      autoFocus
      inputMode="decimal"
      value={draft}
      aria-label={`Prix marché de ${label}`}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') setEditing(false)
      }}
      className="w-24 rounded border border-accent bg-surface px-1.5 py-0.5 text-right tabular-nums outline-none"
    />
  )
}
