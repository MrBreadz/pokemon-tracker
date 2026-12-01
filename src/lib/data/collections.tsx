import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  type DocumentData,
} from 'firebase/firestore'
import { db } from '../firebase'
import { trackWrite } from '../sync'
import { deleteItemImages } from '../images'
import type { GradedItem, SealedItem } from '../types'

type Kind = 'sealed' | 'graded'

type CollectionsValue = {
  sealed: SealedItem[]
  graded: GradedItem[]
  loading: boolean
}

const Ctx = createContext<CollectionsValue>({ sealed: [], graded: [], loading: true })

/**
 * Écoute en direct les collections de l'utilisateur. Grâce au cache local de
 * Firestore, les données s'affichent instantanément (même hors ligne) et toute
 * modification faite sur un autre appareil arrive sans recharger.
 */
export function CollectionsProvider({ uid, children }: { uid: string; children: ReactNode }) {
  const [sealed, setSealed] = useState<SealedItem[] | null>(null)
  const [graded, setGraded] = useState<GradedItem[] | null>(null)

  useEffect(() => {
    const map = (d: DocumentData, id: string) => ({ ...d, id })
    const u1 = onSnapshot(collection(db, 'users', uid, 'sealed'), (s) =>
      setSealed(s.docs.map((d) => map(d.data(), d.id) as SealedItem)),
    )
    const u2 = onSnapshot(collection(db, 'users', uid, 'graded'), (s) =>
      setGraded(s.docs.map((d) => map(d.data(), d.id) as GradedItem)),
    )
    return () => {
      u1()
      u2()
    }
  }, [uid])

  return (
    <Ctx.Provider value={{ sealed: sealed ?? [], graded: graded ?? [], loading: sealed === null || graded === null }}>
      {children}
    </Ctx.Provider>
  )
}

export const useCollections = () => useContext(Ctx)

// ---------- Écritures (toutes suivies par l'indicateur de synchro) ----------

const today = () => new Date().toLocaleDateString('sv-SE') // AAAA-MM-JJ, heure locale

export function newId(uid: string, kind: Kind) {
  return doc(collection(db, 'users', uid, kind)).id
}

export function createItem<T extends { id: string }>(uid: string, kind: Kind, item: T) {
  return trackWrite(
    setDoc(doc(db, 'users', uid, kind, item.id), { ...item, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }),
  )
}

export function updateItem(uid: string, kind: Kind, id: string, patch: Record<string, unknown>) {
  const data: Record<string, unknown> = { ...patch, updatedAt: serverTimestamp() }
  // Toute saisie de prix marché est datée et marquée « manuel ».
  if ('prixMarche' in patch) {
    data.prixMarcheMaj = patch.prixMarche == null ? null : today()
    data.prixMarcheSource = patch.prixMarche == null ? null : 'manuel'
  }
  return trackWrite(updateDoc(doc(db, 'users', uid, kind, id), data))
}

export async function deleteItem(uid: string, kind: Kind, item: SealedItem | GradedItem) {
  await trackWrite(deleteDoc(doc(db, 'users', uid, kind, item.id)))
  deleteItemImages(item.image).catch(() => {})
}

export { today }
