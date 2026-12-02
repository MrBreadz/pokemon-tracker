import { useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../lib/auth'
import { euro, type ControlTotals } from '../lib/calc'
import { dryRun, readPack, runMigration, verifyFromServer, type Pack, type Progress } from '../lib/migration/pack'

type DryRun = Awaited<ReturnType<typeof dryRun>>
type After = Awaited<ReturnType<typeof verifyFromServer>>

const ROWS: { key: keyof ControlTotals; label: string; money?: boolean }[] = [
  { key: 'scelles', label: 'Scellés (fiches)' },
  { key: 'scellesUnites', label: 'Scellés (unités en stock)' },
  { key: 'scellesInvesti', label: 'Scellés : valeur investie', money: true },
  { key: 'scellesMarche', label: 'Scellés : valeur marché', money: true },
  { key: 'scellesPrixManquants', label: 'Scellés : prix marché manquants' },
  { key: 'gradees', label: 'Cartes gradées' },
  { key: 'gradeesInvesti', label: 'Gradées : valeur investie', money: true },
  { key: 'gradeesMarche', label: 'Gradées : valeur marché', money: true },
  { key: 'gradeesPrixManquants', label: 'Gradées : prix marché manquants' },
]

const fmtDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' }) : 'inconnue'

export default function MigrationPage() {
  const { user } = useAuth()
  const uid = user!.uid
  const [pack, setPack] = useState<Pack | null>(null)
  const [dry, setDry] = useState<DryRun | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<Progress | null>(null)
  const [after, setAfter] = useState<After | null>(null)
  const [replaceOk, setReplaceOk] = useState(false)

  async function onFile(file: File | undefined) {
    if (!file) return
    setError(null)
    setPack(null)
    setDry(null)
    setAfter(null)
    setBusy(true)
    try {
      const p = await readPack(file)
      setPack(p)
      setDry(await dryRun(uid, p))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Impossible de lire ce fichier.')
    } finally {
      setBusy(false)
    }
  }

  async function onRun() {
    if (!pack) return
    if (!navigator.onLine) {
      setError('Pas de connexion : la migration doit se faire en ligne.')
      return
    }
    setError(null)
    setBusy(true)
    try {
      await runMigration(uid, pack, setProgress)
      setAfter(await verifyFromServer(uid))
    } catch (e) {
      console.error(e)
      setError('La migration s’est interrompue. Rien n’est perdu : vous pouvez la relancer, elle reprendra proprement.')
    } finally {
      setBusy(false)
    }
  }

  const existing = dry ? dry.existing.sealed + dry.existing.graded : 0
  const canRun = !!pack && !!dry?.matches && !busy && !after && (existing === 0 || replaceOk)

  return (
    <section className="max-w-3xl">
      <Link to="/reglages" className="text-sm text-text-2 hover:text-text">
        ← Réglages
      </Link>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">Migration depuis la v2.8</h1>
      <p className="mt-2 text-sm text-text-2">
        Importez le pack de migration préparé à partir de votre ancienne collection. Un essai à blanc s’affiche
        d’abord : rien n’est enregistré tant que vous n’avez pas cliqué sur « Lancer la migration ».
      </p>

      {/* Étape 1 : choix du fichier */}
      <div className="mt-6 rounded-xl border border-border bg-surface p-5">
        <h2 className="text-sm font-semibold">1. Choisir le pack</h2>
        <label className="mt-3 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-accent-soft hover:text-accent">
          <input
            type="file"
            accept=".zip,application/zip"
            className="sr-only"
            disabled={busy}
            onChange={(e) => onFile(e.target.files?.[0])}
          />
          Choisir le fichier .zip…
        </label>
        {busy && !progress && <p className="mt-3 text-sm text-text-2">Lecture du pack…</p>}
      </div>

      {error && (
        <p className="mt-4 rounded-lg border border-negative/30 bg-negative/5 px-4 py-3 text-sm text-negative">{error}</p>
      )}

      {/* Étape 2 : essai à blanc */}
      {pack && dry && (
        <div className="mt-4 rounded-xl border border-border bg-surface p-5">
          <h2 className="text-sm font-semibold">2. Essai à blanc</h2>
          <p className="mt-1 text-sm text-text-2">
            Données de l’ancienne app au <strong className="text-text">{fmtDate(pack.manifest.source.lastUpdated)}</strong>.
            Si vous avez modifié l’ancienne app depuis, demandez un nouveau pack.
          </p>

          <Totals
            before={pack.manifest.controle}
            after={after?.totals}
            check={dry.recomputed}
          />

          <ul className="mt-4 space-y-1 text-sm text-text-2">
            <li>
              Images à copier dans le stockage en ligne : <strong className="text-text">{dry.imagesToUpload}</strong>
            </li>
            {pack.manifest.images.echecs.map((e) => (
              <li key={e.id}>
                Image non récupérée pour « {e.nom} » : le lien d’origine est conservé, à remplacer plus tard.
              </li>
            ))}
            {pack.manifest.avertissements.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>

          {!dry.matches && (
            <p className="mt-4 text-sm text-negative">
              Les totaux recalculés ne correspondent pas au contrôle du pack : migration bloquée par sécurité.
            </p>
          )}

          {existing > 0 && !after && (
            <label className="mt-4 flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/5 px-4 py-3 text-sm">
              <input type="checkbox" className="mt-0.5" checked={replaceOk} onChange={(e) => setReplaceOk(e.target.checked)} />
              <span>
                La nouvelle base contient déjà {dry.existing.sealed} scellé(s) et {dry.existing.graded} carte(s). Les
                fiches du pack remplaceront celles qui ont le même identifiant. Je confirme.
              </span>
            </label>
          )}
        </div>
      )}

      {/* Étape 3 : migration */}
      {pack && dry && (
        <div className="mt-4 rounded-xl border border-border bg-surface p-5">
          <h2 className="text-sm font-semibold">3. Migration</h2>
          {!after && (
            <button
              type="button"
              disabled={!canRun}
              onClick={onRun}
              className="mt-3 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
            >
              {busy ? 'Migration en cours…' : 'Lancer la migration'}
            </button>
          )}
          {progress && !after && (
            <div className="mt-4">
              <div className="h-2 overflow-hidden rounded-full bg-text/10">
                <div
                  className="h-full bg-accent transition-all"
                  style={{ width: `${Math.round((progress.done / Math.max(progress.total, 1)) * 100)}%` }}
                />
              </div>
              <p className="mt-2 truncate text-xs text-text-2">
                {progress.done}/{progress.total} — {progress.label}
              </p>
            </div>
          )}
          {after && (
            <p className="mt-3 text-sm">
              {JSON.stringify(after.totals) === JSON.stringify(pack.manifest.controle) ? (
                <span className="text-positive">
                  ✓ Migration terminée : les totaux relus depuis la base en ligne sont identiques. {after.images} images
                  copiées.
                </span>
              ) : (
                <span className="text-negative">
                  Les totaux relus ne correspondent pas. Ne supprimez rien et prévenez Claude.
                </span>
              )}
            </p>
          )}
        </div>
      )}
    </section>
  )
}

function Totals({ before, after, check }: { before: ControlTotals; after?: ControlTotals; check: ControlTotals }) {
  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border text-left text-xs text-text-3">
            <th className="py-2 pr-4 font-medium">Contrôle</th>
            <th className="py-2 pr-4 text-right font-medium">Ancienne app</th>
            <th className="py-2 pr-4 text-right font-medium">Pack</th>
            <th className="py-2 text-right font-medium">Nouvelle base</th>
          </tr>
        </thead>
        <tbody>
          {ROWS.map(({ key, label, money }) => {
            const f = (v: number | undefined) => (v === undefined ? '—' : money ? euro(v) : v)
            const ok = after ? after[key] === before[key] : check[key] === before[key]
            return (
              <tr key={key} className="border-b border-border/60 last:border-0">
                <td className="py-2 pr-4 text-text-2">{label}</td>
                <td className="py-2 pr-4 text-right tabular-nums">{f(before[key])}</td>
                <td className="py-2 pr-4 text-right tabular-nums">{f(check[key])}</td>
                <td className="py-2 text-right tabular-nums">
                  {f(after?.[key])} {after && <span className={ok ? 'text-positive' : 'text-negative'}>{ok ? '✓' : '✗'}</span>}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
