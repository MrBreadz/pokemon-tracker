import { useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../lib/auth'
import { useCollections } from '../lib/data/collections'
import { exportExcel } from '../lib/io/excel'
import { downloadBackup, type BackupResult } from '../lib/io/backup'
import { APP_VERSION } from '../version'
import { useTheme, type ThemePref } from '../lib/theme'
import { useHistory } from '../lib/history'
import { DEMO_START, deleteDemoHistory, generateDemoHistory } from '../lib/demoHistory'

const btn = 'inline-flex h-10 items-center justify-center gap-2 rounded-full border border-edge bg-tile/85 px-4 text-sm font-medium transition-colors hover:border-accent/40 hover:bg-accent-soft hover:text-accent disabled:opacity-50'

export default function SettingsPage() {
  const { user, logOut, isAnonymous } = useAuth()
  const { sealed, graded, loading } = useCollections()
  const { pref, setPref } = useTheme()
  const history = useHistory(user!.uid)
  const demoCount = history?.filter((h) => h.demo).length ?? 0
  const realCount = history?.filter((h) => !h.demo).length ?? 0
  const [demo, setDemo] = useState<{ busy: boolean; msg?: string; error?: string }>({ busy: false })

  async function onDemo(action: 'add' | 'remove') {
    if (!navigator.onLine) return setDemo({ busy: false, error: 'Connexion nécessaire.' })
    setDemo({ busy: true })
    try {
      if (action === 'add') {
        const n = await generateDemoHistory(user!.uid, history ?? [])
        setDemo({ busy: false, msg: `${n} points de démonstration ajoutés (un par semaine depuis le 01/09/2024).` })
      } else {
        const n = await deleteDemoHistory(user!.uid)
        setDemo({ busy: false, msg: `${n} points de démonstration supprimés. Tes vrais relevés sont intacts.` })
      }
    } catch (e) {
      console.error(e)
      setDemo({ busy: false, error: e instanceof Error && e.message === 'no-real-history' ? 'Il faut au moins un vrai relevé (ouvre le dashboard une fois).' : 'L’opération a échoué. Réessaie.' })
    }
  }
  const [excelBusy, setExcelBusy] = useState(false)
  const [backup, setBackup] = useState<{ busy: boolean; label?: string; result?: BackupResult; error?: string }>({ busy: false })

  async function onExcel() {
    setExcelBusy(true)
    try {
      await exportExcel(sealed, graded)
    } finally {
      setExcelBusy(false)
    }
  }

  async function onBackup() {
    if (!navigator.onLine) {
      setBackup({ busy: false, error: 'La sauvegarde complète se fait en ligne (elle relit tout depuis le serveur).' })
      return
    }
    setBackup({ busy: true, label: 'Préparation…' })
    try {
      const result = await downloadBackup(user!.uid, (label) => setBackup({ busy: true, label }))
      setBackup({ busy: false, result })
    } catch (e) {
      console.error(e)
      setBackup({ busy: false, error: 'La sauvegarde a échoué. Réessaie dans un instant.' })
    }
  }

  return (
    <section className="max-w-3xl">
      <h1 className="text-[28px] font-semibold tracking-tight md:text-[30px]">Réglages</h1>

      <div className="glass mt-6 p-5">
        <h2 className="text-sm font-semibold">Apparence</h2>
        <p className="mt-1 text-sm text-text-2">« Automatique » suit le réglage de ton appareil. Ton choix est enregistré en ligne et s’applique sur tous tes appareils.</p>
        <div role="radiogroup" aria-label="Thème" className="mt-4 inline-flex gap-0.5 rounded-full border border-edge bg-tile/60 p-1">
          {([['system', 'Automatique'], ['light', 'Clair'], ['dark', 'Sombre']] as [ThemePref, string][]).map(([v, label]) => (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={pref === v}
              onClick={() => setPref(v)}
              className={`rounded-full px-4 py-2 text-[13px] transition-colors ${pref === v ? 'bg-pill font-semibold text-text shadow-[0_1px_3px_rgba(0,0,0,.08)]' : 'font-medium text-muted hover:bg-accent-soft hover:text-accent'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="glass mt-4 p-5">
        <h2 className="text-sm font-semibold">Données</h2>
        <p className="mt-1 text-sm text-text-2">Tout est déjà enregistré en ligne automatiquement. Ces outils servent à garder une copie chez toi ou à modifier en masse.</p>

        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <div className="glass-sub flex flex-col gap-2 p-4">
            <p className="text-sm font-semibold">Export Excel</p>
            <p className="flex-1 text-xs text-text-2">Scellés, gradées et résumé, prêts à ouvrir dans Excel.</p>
            <button type="button" onClick={onExcel} disabled={excelBusy || loading} className={btn}>
              {excelBusy ? 'Export…' : 'Télécharger .xlsx'}
            </button>
          </div>
          <div className="glass-sub flex flex-col gap-2 p-4">
            <p className="text-sm font-semibold">Import Excel</p>
            <p className="flex-1 text-xs text-text-2">Met à jour ou ajoute des items depuis un fichier. Aperçu avant de valider.</p>
            <Link to="/reglages/import" className={btn}>Importer un fichier</Link>
          </div>
          <div className="glass-sub flex flex-col gap-2 p-4">
            <p className="text-sm font-semibold">Sauvegarde complète</p>
            <p className="flex-1 text-xs text-text-2">Un .zip avec toutes les données, l’historique et les photos.</p>
            <button type="button" onClick={onBackup} disabled={backup.busy || loading} className={btn}>
              {backup.busy ? 'En cours…' : 'Télécharger .zip'}
            </button>
          </div>
        </div>
        {backup.busy && backup.label && <p className="mt-3 text-xs text-text-2" role="status">{backup.label}</p>}
        {backup.result && (
          <p className="mt-3 text-xs text-positive" role="status">
            Sauvegarde téléchargée : {backup.result.items} fiches, {backup.result.images} photos ({backup.result.sizeMb} Mo).
            {backup.result.imagesFailed > 0 && (
              <span className="text-warning"> {backup.result.imagesFailed} photo(s) n’ont pas pu être incluses : le stockage en ligne doit autoriser l’app à les relire (réglage « CORS », voir avec Claude).</span>
            )}
          </p>
        )}
        {backup.error && <p className="mt-3 text-xs text-negative">{backup.error}</p>}
      </div>

      <div className="glass mt-4 p-5">
        <h2 className="text-sm font-semibold">Historique de démonstration</h2>
        <p className="mt-1 text-sm text-text-2">
          Remplit la courbe d’évolution avec des valeurs fictives depuis le {new Date(DEMO_START + 'T12:00:00').toLocaleDateString('fr-FR')}, qui rejoignent tes vraies valeurs.
          Ces points sont signalés dans la courbe et se suppriment d’un clic. Tes vrais relevés ({realCount}) ne sont jamais modifiés.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {demoCount === 0 ? (
            <button type="button" onClick={() => onDemo('add')} disabled={demo.busy || !history} className={btn}>
              {demo.busy ? 'Génération…' : 'Générer l’historique de démonstration'}
            </button>
          ) : (
            <>
              <span className="text-sm text-text-2">{demoCount} points de démonstration en place.</span>
              <button type="button" onClick={() => onDemo('remove')} disabled={demo.busy} className={btn}>
                {demo.busy ? 'Suppression…' : 'Supprimer l’historique de démonstration'}
              </button>
            </>
          )}
        </div>
        {demo.msg && <p className="mt-3 text-xs text-positive" role="status">{demo.msg}</p>}
        {demo.error && <p className="mt-3 text-xs text-negative">{demo.error}</p>}
      </div>

      <div className="glass mt-4 p-5">
        <h2 className="text-sm font-semibold">Compte</h2>
        <div className="mt-3 flex items-center gap-3">
          {user?.photoURL && <img src={user.photoURL} alt="" className="size-11 rounded-full" referrerPolicy="no-referrer" />}
          <div className="min-w-0">
            <div className="text-xs text-text-2">Connecté avec</div>
            <div className="text-[15px] font-semibold break-all">
              {isAnonymous ? 'Session anonyme (pas encore associée à Google)' : user?.email ?? user?.providerData[0]?.email ?? 'adresse inconnue'}
            </div>
            {user?.displayName && <div className="text-xs text-text-2">{user.displayName}</div>}
          </div>
        </div>
        <p className="mt-3 text-xs text-text-2">Utilise ce même compte Google sur tous tes appareils (ordinateur, téléphone).</p>
        {isAnonymous ? (
          <p className="mt-4 rounded-2xl bg-warning/5 px-4 py-3 text-xs text-warning">
            La déconnexion est désactivée tant que ton compte Google n’est pas associé (bandeau en haut de page) : te déconnecter maintenant te ferait perdre l’accès à ta collection.
          </p>
        ) : (
          <button type="button" onClick={logOut} className={`${btn} mt-4`}>Se déconnecter</button>
        )}
      </div>

      <div className="glass mt-4 p-5">
        <h2 className="text-sm font-semibold">Migration depuis la v2.8</h2>
        <p className="mt-1 text-sm text-text-2">Déjà faite le 1er décembre 2026. Gardée ici au cas où.</p>
        <Link to="/reglages/migration" className={`${btn} mt-4`}>Ouvrir la migration</Link>
      </div>

      <p className="mt-6 text-xs text-text-3">PokéTracker v{APP_VERSION}</p>
    </section>
  )
}
