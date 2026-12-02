import type { SealedItem } from './types'
import type { GradedItem } from './types'

const r2 = (n: number) => Math.round(n * 100) / 100

/** Totaux de contrôle (mêmes définitions que le script de migration). */
export function controlTotals(sealed: Pick<SealedItem, 'prixAchat' | 'stock' | 'prixMarche'>[], graded: Pick<GradedItem, 'prixAchat' | 'prixMarche'>[]) {
  return {
    scelles: sealed.length,
    scellesUnites: sealed.reduce((s, i) => s + i.stock, 0),
    scellesInvesti: r2(sealed.reduce((s, i) => s + i.prixAchat * i.stock, 0)),
    scellesMarche: r2(sealed.reduce((s, i) => s + (i.prixMarche ?? 0) * i.stock, 0)),
    scellesPrixManquants: sealed.filter((i) => i.prixMarche == null).length,
    gradees: graded.length,
    gradeesInvesti: r2(graded.reduce((s, i) => s + i.prixAchat, 0)),
    gradeesMarche: r2(graded.reduce((s, i) => s + (i.prixMarche ?? 0), 0)),
    gradeesPrixManquants: graded.filter((i) => i.prixMarche == null).length,
  }
}
export type ControlTotals = ReturnType<typeof controlTotals>

export const euro = (n: number) =>
  new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 2 }).format(n)

export const pct = (n: number) =>
  new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 1, signDisplay: 'exceptZero' }).format(n)

export const signedEuro = (n: number) =>
  new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 2, signDisplay: 'exceptZero' }).format(n)

/**
 * Stats d'une liste de scellés (suivent les filtres).
 * Règle : un prix marché absent n'est jamais compté comme 0 €. La valeur marché
 * et la plus-value portent sur les items dont le prix est connu ; on signale
 * le nombre d'items sans prix.
 */
export function sealedStats(items: SealedItem[]) {
  let unites = 0, investi = 0, marche = 0, investiAvecPrix = 0, manquants = 0
  for (const i of items) {
    unites += i.stock
    investi += i.prixAchat * i.stock
    if (i.prixMarche == null) manquants++
    else {
      marche += i.prixMarche * i.stock
      investiAvecPrix += i.prixAchat * i.stock
    }
  }
  const plusValue = marche - investiAvecPrix
  return {
    fiches: items.length,
    unites,
    investi: r2(investi),
    marche: r2(marche),
    plusValue: r2(plusValue),
    plusValuePct: investiAvecPrix > 0 ? plusValue / investiAvecPrix : null,
    manquants,
  }
}

/** KPIs revente : toujours sur toute la collection (pas la vue filtrée). */
export function reventeStats(items: SealedItem[]) {
  let qte = 0, capital = 0, valeur = 0
  for (const i of items) {
    if (!i.revente || !i.qteRevente) continue
    qte += i.qteRevente
    capital += i.prixAchat * i.qteRevente
    valeur += (i.prixMarche ?? i.prixAchat) * i.qteRevente
  }
  const benefice = valeur - capital
  return {
    qte,
    capital: r2(capital),
    valeur: r2(valeur),
    benefice: r2(benefice),
    beneficePct: capital > 0 ? benefice / capital : null,
  }
}

/** Plus-value d'une ligne (null si prix marché inconnu). */
export function itemPL(prixAchat: number, prixMarche: number | null, qte = 1) {
  if (prixMarche == null) return null
  const diff = (prixMarche - prixAchat) * qte
  return { diff: r2(diff), pct: prixAchat > 0 ? (prixMarche - prixAchat) / prixAchat : null }
}

/** Stats d'une liste de cartes gradées (suivent les filtres). Même règle sur les prix manquants. */
export function gradedStats(items: GradedItem[]) {
  let investi = 0, marche = 0, investiAvecPrix = 0, manquants = 0
  for (const i of items) {
    investi += i.prixAchat
    if (i.prixMarche == null) manquants++
    else {
      marche += i.prixMarche
      investiAvecPrix += i.prixAchat
    }
  }
  const plusValue = marche - investiAvecPrix
  return {
    cartes: items.length,
    investi: r2(investi),
    marche: r2(marche),
    plusValue: r2(plusValue),
    plusValuePct: investiAvecPrix > 0 ? plusValue / investiAvecPrix : null,
    manquants,
  }
}

/** Rang de tri d'une note : 10 > 9.5 > … > 7 > En cours > non renseignée. */
export function noteRank(note: string | null) {
  if (note == null || note === '') return -2
  if (note === 'En cours') return -1
  const n = Number(note)
  return Number.isFinite(n) ? n : -1
}
