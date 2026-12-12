import { useEffect, useState } from 'react'
import { collection, deleteDoc, doc, onSnapshot, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore'
import { deleteObject, getDownloadURL, ref, uploadBytes } from 'firebase/storage'
import { db, storage } from '../firebase'
import { trackWrite } from '../sync'
import type { Quad } from '../../pages/studio/imaging'
import type { Plate, PlateSlot } from '../../pages/studio/plate'

// Firestore n'accepte pas les listes de listes : les 4 coins sont rangés en une liste de 8 nombres
type StoredSlot = Omit<PlateSlot, 'quad'> & { quad: number[] }
const toStored = (slots: PlateSlot[]): StoredSlot[] => slots.map((s) => ({ ...s, quad: s.quad.flat() }))
const fromStored = (slots: StoredSlot[] = []): PlateSlot[] =>
  slots.map((s) => ({ ...s, quad: [0, 1, 2, 3].map((k) => [s.quad[k * 2], s.quad[k * 2 + 1]]) as Quad }))

/**
 * Mises en scène sur photo (« plaques ») : une fiche par scène dans users/{uid}/plates,
 * la photo de fond dans Storage (privée, comme les photos de la collection).
 */
export function usePlates(uid: string | undefined) {
  const [plates, setPlates] = useState<Plate[] | null>(null)
  useEffect(() => {
    if (!uid) return
    return onSnapshot(collection(db, 'users', uid, 'plates'), (s) => {
      const list = s.docs.map((d) => {
        const data = d.data() as Omit<Plate, 'id' | 'slots'> & { slots: StoredSlot[] }
        return { ...data, slots: fromStored(data.slots), id: d.id } as Plate
      })
      list.sort((a, b) => a.label.localeCompare(b.label, 'fr'))
      setPlates(list)
    })
  }, [uid])
  return plates
}

export const newPlateId = (uid: string) => doc(collection(db, 'users', uid, 'plates')).id

/** Photo de fond : grande taille conservée (jusqu'à 3000 px), WebP de bonne qualité. */
export async function uploadPlateImage(uid: string, id: string, file: Blob) {
  if (!navigator.onLine) throw new Error('offline')
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const scale = Math.min(1, 3000 / Math.max(bmp.width, bmp.height))
  const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale)
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  c.getContext('2d')!.drawImage(bmp, 0, 0, w, h)
  bmp.close()
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/webp', 0.9))
  if (!blob) throw new Error('Conversion de l’image impossible')
  const r = ref(storage, `users/${uid}/plates/${id}/plate-${Date.now()}.webp`)
  await uploadBytes(r, blob, { contentType: 'image/webp', cacheControl: 'public, max-age=31536000' })
  return { url: await getDownloadURL(r), path: r.fullPath, width: w, height: h }
}

export function savePlate(uid: string, plate: Plate) {
  const { id, slots, ...data } = plate
  return trackWrite(setDoc(doc(db, 'users', uid, 'plates', id), { ...data, slots: toStored(slots), createdAt: data.createdAt ?? serverTimestamp() }))
}

export function updatePlate(uid: string, id: string, patch: Partial<Omit<Plate, 'id'>>) {
  const { slots, ...rest } = patch
  return trackWrite(updateDoc(doc(db, 'users', uid, 'plates', id), slots ? { ...rest, slots: toStored(slots) } : rest))
}

export async function deletePlate(uid: string, plate: Plate) {
  await trackWrite(deleteDoc(doc(db, 'users', uid, 'plates', plate.id)))
  await deleteObject(ref(storage, plate.image.path)).catch(() => {})
}

export const deletePlateImage = (path: string) => deleteObject(ref(storage, path)).catch(() => {})
