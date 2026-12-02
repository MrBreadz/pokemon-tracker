import { useEffect, useRef, useState } from 'react'
import { collection, doc, onSnapshot, orderBy, query, serverTimestamp, setDoc } from 'firebase/firestore'
import { db } from './firebase'
import { trackWrite } from './sync'
import { collectionTotals } from './calc'
import { today } from './data/collections'
import type { GradedItem, SealedItem } from './types'

/** Un relevé par jour : users/{uid}/history/{AAAA-MM-JJ}. */
export type Snapshot = {
  date: string
  investi: number
  marche: number
  plusValue: number
  manquants: number
  sealedInvesti: number
  sealedMarche: number
  gradedInvesti: number
  gradedMarche: number
  sealedUnits: number
  graded: number
  /** point de démonstration (historique fictif avant le premier vrai relevé) */
  demo?: boolean
}

function toSnapshot(sealed: SealedItem[], graded: GradedItem[]): Snapshot {
  const t = collectionTotals(sealed, graded)
  return {
    date: today(),
    investi: t.investi,
    marche: t.marche,
    plusValue: t.plusValue,
    manquants: t.manquants,
    sealedInvesti: t.sealed.investi,
    sealedMarche: t.sealed.marche,
    gradedInvesti: t.gradedStats.investi,
    gradedMarche: t.gradedStats.marche,
    sealedUnits: t.sealedUnits,
    graded: t.graded,
  }
}

/**
 * Enregistre (ou met à jour) le relevé du jour dès que les valeurs changent,
 * uniquement à partir de données confirmées par le serveur — jamais depuis
 * un cache vide hors ligne.
 */
export function useDailySnapshot(uid: string, sealed: SealedItem[], graded: GradedItem[], synced: boolean) {
  const last = useRef<string>('')
  useEffect(() => {
    if (!synced || (sealed.length === 0 && graded.length === 0)) return
    const snap = toSnapshot(sealed, graded)
    const key = JSON.stringify(snap)
    if (key === last.current) return
    const t = window.setTimeout(() => {
      last.current = key
      trackWrite(setDoc(doc(db, 'users', uid, 'history', snap.date), { ...snap, updatedAt: serverTimestamp() })).catch(() => {
        last.current = ''
      })
    }, 2000)
    return () => window.clearTimeout(t)
  }, [uid, sealed, graded, synced])
}

/** Historique complet, trié par date. */
export function useHistory(uid: string) {
  const [points, setPoints] = useState<Snapshot[] | null>(null)
  useEffect(
    () =>
      onSnapshot(query(collection(db, 'users', uid, 'history'), orderBy('date')), (s) =>
        setPoints(s.docs.map((d) => d.data() as Snapshot)),
      ),
    [uid],
  )
  return points
}
