import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../lib/auth'
import { useCollections } from '../lib/data/collections'
import { applyImport, planImport, type ImportPlan, type PlanRow } from '../lib/io/excel'

const STATUS: Record<PlanRow['status'], { label: string; cls: string }> = {
  new: { label: 'Nouveau', cls: 'bg-accent text-white' },
  update: { label: 'Modifié', cls: 'bg-[#ffe2cc] text-[#8a3c0b]' },
  same: { label: 'Identique', cls: 'bg-text/[0.07] text-text-2' },
  error: { label: 'Ignoré', cls: 'bg-negative/10 text-negative' },
}

export default function ImportPage() {
  const { user } = useAuth()
  const { sealed, graded, synced } = useCollections()
  const [fileName, setFileName] = useState('')
  const [plan, setPlan] = useState<ImportPlan | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [done, setDone] = useState(false)
  const [showSame, setShowSame] = useState(false)

  const counts = useMemo(() => {
    const c = { new: 0, update: 0, same: 0, error: 0 }
    plan?.rows.forEach((r) => c[r.status]++)
    return c
  }, [plan])

  async function onFile(file: File | undefined) {
    // Sécurité : on ne compare jamais le fichier à une collection pas encore chargée
    // (sinon tout serait vu comme « nouveau » et dupliqué).
    if (!file || !synced) return
    setFileName(file.name)
    setPlan(null)
    setError(null)
    setDone(false)
    setBusy(true)
    try {
      const p = await planImport(file, sealed, graded)
      if (!p.sheets.length) setError('Aucune feuille « Scellés » ou « Gradées » trouvée dans ce fichier.')
      else setPlan(p)
    } catch (e) {
      console.error(e)
      setError('Impossible de lire ce fichier. Vérifie que c’est bien un fichier Excel (.xlsx).')
    } finally {
      setBusy(false)
    }
  }

  async function onApply() {
    if (!plan) return
    if (!navigator.onLine) {
      setError('Pas de connexion : l’import se fait en ligne.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await applyImport(user!.uid, plan, (d, t) => setProgress({ done: d, total: t }))
      setDone(true)
    } catch (e) {
      console.error(e)
      setError('L’import s’est interrompu. Les lignes déjà traitées sont enregistrées ; tu peux relancer l’import, il ne créera pas de doublons.')
    } finally {
      setBusy(false)
    }
  }

  const visible = plan?.rows.filter((r) => showSame || r.status !== 'same') ?? []
  const toWrite = counts.new + counts.update

  return (
    <section className="max-w-4xl">
      <Link to="/reglages" className="text-sm text-text-2 hover:text-accent">← Réglages</Link>
      <h1 className="mt-2 text-[28px] font-semibold tracking-tight md:text-[30px]">Import Excel</h1>
      <p className="mt-2 text-sm text-text-2">
        Mode <strong className="text-text">fusion</strong> : les lignes reconnues mettent à jour leur fiche, les nouvelles sont ajoutées.
        Rien n’est supprimé et les photos sont conservées. Fichiers acceptés : l’export Excel de l’app (le plus fiable, grâce à la colonne ID) ou l’ancien export de la v2.8.
      </p>

      <div className="glass mt-6 p-5">
        <h2 className="text-sm font-semibold">1. Choisir le fichier</h2>
        {!synced ? (
          <p className="mt-3 text-sm text-text-2" role="status">Chargement de ta collection depuis le serveur… (nécessaire pour comparer le fichier)</p>
        ) : (
        <label className={`mt-3 inline-flex h-10 cursor-pointer items-center rounded-full border border-white bg-white/85 px-4 text-sm font-medium transition-colors hover:border-accent/40 hover:bg-accent-soft hover:text-accent ${busy ? 'pointer-events-none opacity-50' : ''}`}>
          <input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = '' }} />
          {fileName ? 'Choisir un autre fichier…' : 'Choisir un fichier .xlsx…'}
        </label>
        )}
        {fileName && <span className="ml-3 text-sm text-text-2">{fileName}</span>}
        {busy && !plan && <p className="mt-3 text-sm text-text-2" role="status">Lecture…</p>}
      </div>

      {error && <p className="mt-4 rounded-2xl border border-negative/30 bg-negative/5 px-4 py-3 text-sm text-negative">{error}</p>}

      {plan && (
        <div className="glass mt-4 p-5">
          <h2 className="text-sm font-semibold">2. Aperçu</h2>
          <p className="mt-1 text-xs text-text-2">
            Feuilles lues : {plan.sheets.join(', ')}
            {plan.ignoredSheets.length > 0 && ` · ignorées : ${plan.ignoredSheets.join(', ')}`}
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {(['new', 'update', 'same', 'error'] as const).map((s) => (
              <div key={s} className="glass-sub p-3">
                <p className="text-[11px] font-medium text-text-2">{s === 'new' ? 'À ajouter' : s === 'update' ? 'À modifier' : s === 'same' ? 'Inchangés' : 'Lignes ignorées'}</p>
                <p className={`mt-1 text-xl font-semibold tabular-nums ${s === 'error' && counts.error ? 'text-negative' : ''}`}>{counts[s]}</p>
              </div>
            ))}
          </div>

          {toWrite > 0 && !done && (
            <p className="mt-4 rounded-2xl border border-warning/40 bg-warning/5 px-4 py-3 text-sm">
              ⚠️ {counts.update > 0 && <><strong>{counts.update} fiche{counts.update > 1 ? 's' : ''} existante{counts.update > 1 ? 's' : ''}</strong> {counts.update > 1 ? 'seront modifiées' : 'sera modifiée'} (anciennes valeurs remplacées){counts.new > 0 ? ' et ' : '. '}</>}
              {counts.new > 0 && <><strong>{counts.new} nouvel{counts.new > 1 ? 's' : ''} item{counts.new > 1 ? 's' : ''}</strong> {counts.new > 1 ? 'seront ajoutés' : 'sera ajouté'}. </>}
              Vérifie la liste ci-dessous avant de valider.
            </p>
          )}

          <div className="mt-4 flex items-center justify-between gap-3">
            <p className="text-xs text-text-2">{visible.length} ligne{visible.length > 1 ? 's' : ''} affichée{visible.length > 1 ? 's' : ''}</p>
            <label className="flex items-center gap-2 text-xs text-text-2">
              <input type="checkbox" checked={showSame} onChange={(e) => setShowSame(e.target.checked)} /> Afficher les lignes inchangées
            </label>
          </div>
          <ul className="mt-2 max-h-[480px] divide-y divide-border overflow-y-auto rounded-2xl bg-white/70">
            {visible.map((r) => (
              <li key={`${r.sheet}-${r.row}`} className="px-4 py-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS[r.status].cls}`}>{STATUS[r.status].label}</span>
                  <strong className="font-semibold">{r.nom}</strong>
                  <span className="text-xs text-text-3">{r.kind === 'sealed' ? 'Scellé' : 'Gradée'} · ligne {r.row}</span>
                </div>
                {r.message && <p className="mt-1 text-xs text-negative">{r.message}</p>}
                {r.changes.length > 0 && (
                  <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                    {r.changes.map((c) => (
                      <li key={c.field}>
                        <span className="text-text-2">{c.label} :</span> <span className="text-text-3 line-through">{c.from}</span> → <strong>{c.to}</strong>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
            {!visible.length && <li className="px-4 py-6 text-center text-sm text-text-2">Rien à modifier : le fichier correspond déjà à ta collection.</li>}
          </ul>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            {!done ? (
              <button type="button" disabled={!toWrite || busy} onClick={onApply} className="btn-primary h-11 px-5 text-[13px] transition hover:brightness-110 disabled:opacity-40">
                {busy ? 'Import en cours…' : `Valider l’import (${toWrite} ligne${toWrite > 1 ? 's' : ''})`}
              </button>
            ) : (
              <p className="text-sm font-medium text-positive" role="status">✓ Import terminé : {counts.update} fiche(s) modifiée(s), {counts.new} ajoutée(s).</p>
            )}
            {progress && busy && <span className="text-xs text-text-2 tabular-nums">{progress.done} / {progress.total}</span>}
            {counts.error > 0 && !done && <span className="text-xs text-text-2">Les lignes ignorées ne seront pas importées.</span>}
          </div>
        </div>
      )}
    </section>
  )
}
