import { unzipSync, strFromU8 } from 'fflate'
import { collection, doc, getCountFromServer, getDocsFromServer, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore'
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage'
import { db, storage } from '../firebase'
import { trackWrite } from '../sync'
import { controlTotals, type ControlTotals } from '../calc'
import type { GradedItem, ImageRef, SealedItem } from '../types'

/** Image telle que décrite dans le pack (avant envoi vers Storage). */
type PackImage = { file: string; thumb: string; width: number; height: number; origin: string } | { externalUrl: string } | null

type PackSealed = Omit<SealedItem, 'image'> & { image: PackImage }
type PackGraded = Omit<GradedItem, 'image'> & { image: PackImage }

export type Pack = {
  manifest: {
    format: string
    formatVersion: number
    createdAt: string
    source: { file: string; lastUpdated: string | null }
    controle: ControlTotals
    images: { copiees: number; echecs: { id: string; nom: string; source: string; erreur: string }[] }
    avertissements: string[]
    sealed: PackSealed[]
    graded: PackGraded[]
  }
  files: Record<string, Uint8Array>
}

export async function readPack(file: File): Promise<Pack> {
  const buf = new Uint8Array(await file.arrayBuffer())
  let files: Record<string, Uint8Array>
  try {
    files = unzipSync(buf)
  } catch {
    throw new Error('Ce fichier n’est pas un pack de migration valide (zip illisible).')
  }
  if (!files['manifest.json']) throw new Error('Ce fichier n’est pas un pack de migration (manifest.json absent).')
  const manifest = JSON.parse(strFromU8(files['manifest.json']))
  if (manifest.format !== 'poketracker-migration' || manifest.formatVersion !== 1) {
    throw new Error('Format de pack non reconnu.')
  }
  for (const it of [...manifest.sealed, ...manifest.graded] as PackSealed[]) {
    if (it.image && 'file' in it.image && (!files[it.image.file] || !files[it.image.thumb])) {
      throw new Error(`Image manquante dans le pack pour « ${it.nom} ».`)
    }
  }
  return { manifest, files }
}

/** Essai à blanc : recalcule les totaux depuis les fiches et regarde l'état actuel de la base. */
export async function dryRun(uid: string, pack: Pack) {
  const recomputed = controlTotals(pack.manifest.sealed, pack.manifest.graded)
  const [s, g] = await Promise.all([
    getCountFromServer(collection(db, 'users', uid, 'sealed')),
    getCountFromServer(collection(db, 'users', uid, 'graded')),
  ])
  const imagesToUpload = [...pack.manifest.sealed, ...pack.manifest.graded].filter((i) => i.image && 'file' in i.image).length
  return {
    recomputed,
    matches: JSON.stringify(recomputed) === JSON.stringify(pack.manifest.controle),
    existing: { sealed: s.data().count, graded: g.data().count },
    imagesToUpload,
  }
}

export type Progress = { done: number; total: number; label: string }

async function uploadImage(uid: string, kind: 'sealed' | 'graded', id: string, img: PackImage, files: Pack['files']): Promise<ImageRef | null> {
  if (!img) return null
  if ('externalUrl' in img) return { externalUrl: img.externalUrl }
  const base = `users/${uid}/${kind}/${id}`
  const meta = { contentType: 'image/webp', cacheControl: 'public, max-age=31536000' }
  const fullRef = ref(storage, `${base}/full.webp`)
  const thumbRef = ref(storage, `${base}/thumb.webp`)
  await Promise.all([uploadBytes(fullRef, files[img.file], meta), uploadBytes(thumbRef, files[img.thumb], meta)])
  const [url, thumbUrl] = await Promise.all([getDownloadURL(fullRef), getDownloadURL(thumbRef)])
  return { url, thumbUrl, path: fullRef.fullPath, thumbPath: thumbRef.fullPath, width: img.width, height: img.height }
}

/** Migration réelle. Les identifiants sont conservés : relancer la migration remplace les fiches, sans doublons. */
export async function runMigration(uid: string, pack: Pack, onProgress: (p: Progress) => void) {
  const { sealed, graded } = pack.manifest
  const total = sealed.length + graded.length
  let done = 0

  const prepared: { kind: 'sealed' | 'graded'; data: SealedItem | GradedItem }[] = []
  for (const [kind, list] of [['sealed', sealed], ['graded', graded]] as const) {
    for (const it of list as (PackSealed | PackGraded)[]) {
      onProgress({ done, total, label: `Images : ${it.nom}` })
      const image = await uploadImage(uid, kind, it.id, it.image, pack.files)
      prepared.push({ kind, data: { ...it, image } as SealedItem | GradedItem })
      done++
    }
  }

  onProgress({ done, total, label: 'Enregistrement des fiches…' })
  for (let i = 0; i < prepared.length; i += 400) {
    const batch = writeBatch(db)
    for (const { kind, data } of prepared.slice(i, i + 400)) {
      batch.set(doc(db, 'users', uid, kind, data.id), {
        ...data,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        migreDepuis: 'v2.8',
      })
    }
    await trackWrite(batch.commit())
  }

  await trackWrite(
    setDoc(doc(db, 'users', uid, 'meta', 'migration'), {
      date: serverTimestamp(),
      source: pack.manifest.source,
      packCreatedAt: pack.manifest.createdAt,
      controle: pack.manifest.controle,
    }),
  )
  onProgress({ done: total, total, label: 'Terminé' })
}

/** Relit la base depuis le serveur et recalcule les totaux (« après »). */
export async function verifyFromServer(uid: string) {
  const [s, g] = await Promise.all([
    getDocsFromServer(collection(db, 'users', uid, 'sealed')),
    getDocsFromServer(collection(db, 'users', uid, 'graded')),
  ])
  const sealed = s.docs.map((d) => d.data() as SealedItem)
  const graded = g.docs.map((d) => d.data() as GradedItem)
  const images = [...sealed, ...graded].filter((i) => i.image && 'url' in i.image).length
  return { totals: controlTotals(sealed, graded), images }
}
