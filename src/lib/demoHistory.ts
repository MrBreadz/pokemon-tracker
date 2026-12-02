import { collection, doc, getDocsFromServer, query, where, writeBatch } from 'firebase/firestore'
import { db } from './firebase'
import { trackWrite } from './sync'
import type { Snapshot } from './history'

/**
 * Historique de DÉMONSTRATION (demandé par Clément le 03/12/2026) : un point par semaine
 * depuis le 1er septembre 2024 jusqu'à la veille du premier vrai relevé, qui rejoint
 * en douceur les vraies valeurs. Chaque point porte `demo: true` : il est signalé dans
 * la courbe et peut être supprimé d'un clic. Les vrais relevés ne sont jamais modifiés.
 */
export const DEMO_START = '2024-09-01'
const DAY = 86400000
const iso = (t: number) => new Date(t).toISOString().slice(0, 10)
const r2 = (n: number) => Math.round(n * 100) / 100

/** Générateur pseudo-aléatoire déterministe (même courbe à chaque génération). */
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return seed / 4294967296
  }
}

export function buildDemoPoints(target: Snapshot): (Snapshot & { demo: true })[] {
  const start = new Date(DEMO_START + 'T12:00:00Z').getTime()
  const end = new Date(target.date + 'T12:00:00Z').getTime() - DAY
  const rand = rng(20240901)
  const weeks: number[] = []
  for (let t = start; t <= end; t += 7 * DAY) weeks.push(t)
  const n = weeks.length
  if (n < 2) return []

  // Investi : achats par paliers (le capital ne fait que monter), de ~12 % à 100 % de l'investi actuel.
  const steps = weeks.map(() => (rand() < 0.45 ? 0.3 + rand() * 1.7 : 0))
  const totalSteps = steps.reduce((s, x) => s + x, 0) || 1
  const startInv = target.investi * 0.12
  let acc = 0
  const investi = steps.map((x) => {
    acc += x
    return startInv + (target.investi - startInv) * (acc / totalSteps)
  })
  investi[n - 1] = target.investi * 0.995

  // Marché : ratio marché / investi qui monte de ~1,02 au ratio actuel, avec de petites variations.
  const endRatio = target.investi > 0 ? target.marche / target.investi : 1
  let noise = 0
  return weeks.map((t, k) => {
    const p = k / (n - 1)
    noise = noise * 0.7 + (rand() - 0.5) * 0.06
    const dip = p > 0.35 && p < 0.42 ? -0.06 * Math.sin(((p - 0.35) / 0.07) * Math.PI) : 0 // petite correction du marché
    const ratio = 1.02 + (endRatio - 1.02) * Math.pow(p, 1.3) + noise * (1 - p * 0.7) + dip
    const inv = r2(investi[k])
    const marche = r2(k === n - 1 ? target.marche * 0.99 : inv * ratio)
    return {
      date: iso(t),
      investi: inv,
      marche,
      plusValue: r2(marche - inv),
      manquants: 0,
      sealedInvesti: 0,
      sealedMarche: 0,
      gradedInvesti: 0,
      gradedMarche: 0,
      sealedUnits: 0,
      graded: 0,
      demo: true as const,
    }
  })
}

export async function generateDemoHistory(uid: string, realHistory: Snapshot[]) {
  const real = realHistory.filter((s) => !s.demo).sort((a, b) => a.date.localeCompare(b.date))
  if (!real.length) throw new Error('no-real-history')
  const points = buildDemoPoints(real[0])
  for (let i = 0; i < points.length; i += 400) {
    const batch = writeBatch(db)
    for (const p of points.slice(i, i + 400)) batch.set(doc(db, 'users', uid, 'history', p.date), p)
    await trackWrite(batch.commit())
  }
  return points.length
}

export async function deleteDemoHistory(uid: string) {
  const snap = await getDocsFromServer(query(collection(db, 'users', uid, 'history'), where('demo', '==', true)))
  for (let i = 0; i < snap.docs.length; i += 400) {
    const batch = writeBatch(db)
    for (const d of snap.docs.slice(i, i + 400)) batch.delete(d.ref)
    await trackWrite(batch.commit())
  }
  return snap.size
}
