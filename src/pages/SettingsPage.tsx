import { useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../lib/auth'
import { useCollections } from '../lib/data/collections'
import { exportExcel } from '../lib/io/excel'
import { downloadBackup, type BackupResult } from '../lib/io/backup'
import { APP_VERSION } from '../version'

const btn = 'inline-flex h-10 items-center justify-center gap-2 rounded-full border border-white bg-white/85 px-4 text-sm font-medium transition-colors hover:border-accent/40 hover:bg-accent-soft hover:text-accent disabled:opacity-50'

export default function SettingsPage() {
  const { user, logOut, isAnonymous } = useAuth()
  const { sealed, graded, loading } = useCollections()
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
