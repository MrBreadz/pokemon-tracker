import { zip, strToU8 } from 'fflate'
import { collection, getDocsFromServer } from 'firebase/firestore'
import { getBlob, ref } from 'firebase/storage'
import { db, storage } from '../firebase'
import { today } from '../data/collections'
import { APP_VERSION } from '../../version'
import type { GradedItem, ImageRef, SealedItem } from '../types'

export type BackupResult = { items: number; images: number; imagesFailed: number; sizeMb: number }

/**
 * Sauvegarde complète : un .zip avec toutes les données (relues depuis le
 * serveur), l'historique des valeurs et les photos stockées en ligne.
 */
export async function downloadBackup(uid: string, onProgress: (label: string) => void): Promise<BackupResult> {
  onProgress('Lecture des données en ligne…')
  const read = async (name: string) => (await getDocsFromServer(collection(db, 'users', uid, name))).docs.map((d) => ({ ...d.data(), id: d.id }))
  const [sealed, graded, history] = await Promise.all([read('sealed'), read('graded'), read('history')])

  const files: Record<string, Uint8Array> = {}
  const withImages = [...(sealed as SealedItem[]).map((i) => ['sealed', i] as const), ...(graded as GradedItem[]).map((i) => ['graded', i] as const)].filter(
    ([, i]) => i.image && 'path' in (i.image as ImageRef),
  )
  let ok = 0
  let failed = 0
  for (const [kind, i] of withImages) {
    onProgress(`Photos : ${ok + failed + 1} / ${withImages.length}`)
    const img = i.image as Extract<ImageRef, { path: string }>
    try {
      const blob = await getBlob(ref(storage, img.path))
      files[`photos/${kind}/${i.id}.webp`] = new Uint8Array(await blob.arrayBuffer())
      ok++
    } catch {
      failed++
    }
  }

  const data = {
    app: 'PokéTracker',
    version: APP_VERSION,
    exportedAt: new Date().toISOString(),
    note: 'Sauvegarde complète. Les photos sont dans le dossier photos/ (nom = identifiant de la fiche).',
    counts: { sealed: sealed.length, graded: graded.length, history: history.length, photos: ok },
    sealed,
    graded,
    history,
  }
  files['collection.json'] = strToU8(JSON.stringify(data, (_k, v) => (v && typeof v === 'object' && 'seconds' in v && 'nanoseconds' in v ? new Date(v.seconds * 1000).toISOString() : v), 2))
  files['LISEZ-MOI.txt'] = strToU8(
    [
      `Sauvegarde PokéTracker du ${today()} (v${APP_VERSION})`,
      '',
      `- collection.json : ${sealed.length} scellés, ${graded.length} cartes gradées, ${history.length} relevés quotidiens`,
      `- photos/ : ${ok} photos${failed ? ` (${failed} non récupérées)` : ''}`,
      '',
      'Conserve ce fichier en lieu sûr (disque, cloud perso).',
    ].join('\n'),
  )

  onProgress('Compression…')
  const out = await new Promise<Uint8Array>((res, rej) => zip(files, { level: 0 }, (e, d) => (e ? rej(e) : res(d))))
  const blob = new Blob([out as BlobPart], { type: 'application/zip' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `PokeTracker_sauvegarde_${today()}.zip`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
  return { items: sealed.length + graded.length, images: ok, imagesFailed: failed, sizeMb: Math.round((out.length / 1e6) * 10) / 10 }
}
