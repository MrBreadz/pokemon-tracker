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

const EUR0 = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })
const EUR2 = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** Montant en euros : sans décimales si le montant est rond (« 11 813 € »), sinon 2 décimales (« 6 140,10 € »). */
export const euro = (n: number) => (Number.isInteger(Math.round(n * 100) / 100) ? EUR0 : EUR2).format(n)

/** Montant compact pour les petits graphiques (« 3,2 k€ »). */
export const euroCompact = (n: number) =>
  n >= 1000 ? `${(n / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} k€` : `${Math.round(n)} €`

export const pct = (n: number) =>
  new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 1, signDisplay: 'exceptZero' }).format(n)

export const signedEuro = (n: number) =>
  new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: Number.isInteger(Math.round(n * 100) / 100) ? 0 : 2,
    maximumFractionDigits: 2,
    signDisplay: 'exceptZero',
  }).format(n)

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

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------

/** Totaux de toute la collection (scellés + gradées). Prix manquants jamais comptés à 0 €. */
export function collectionTotals(sealed: SealedItem[], graded: GradedItem[]) {
  const s = sealedStats(sealed)
  const g = gradedStats(graded)
  const investiAvecPrix = s.marche - s.plusValue + (g.marche - g.plusValue)
  const plusValue = r2(s.plusValue + g.plusValue)
  return {
    investi: r2(s.investi + g.investi),
    marche: r2(s.marche + g.marche),
    plusValue,
    plusValuePct: investiAvecPrix > 0 ? plusValue / investiAvecPrix : null,
    manquants: s.manquants + g.manquants,
    sealedUnits: s.unites,
    sealedFiches: s.fiches,
    graded: g.cartes,
    sealed: s,
    gradedStats: g,
  }
}

export type Slice = { label: string; value: number }

/** Valeur marché par catégorie (types de scellés + « Cartes gradées »), regroupée au-delà de `max`. */
export function byCategory(sealed: SealedItem[], graded: GradedItem[], max = 6): Slice[] {
  const m = new Map<string, number>()
  for (const i of sealed) if (i.prixMarche != null) m.set(i.type, (m.get(i.type) ?? 0) + i.prixMarche * i.stock)
  const g = graded.reduce((s, i) => s + (i.prixMarche ?? 0), 0)
  if (g > 0) m.set('Cartes gradées', g)
  const all = [...m.entries()].map(([label, value]) => ({ label, value: r2(value) })).sort((a, b) => b.value - a.value)
  if (all.length <= max + 1) return all
  const rest = all.slice(max).reduce((s, x) => s + x.value, 0)
  return [...all.slice(0, max), { label: 'Autres', value: r2(rest) }]
}

/** Valeur marché par langue. */
export function byLanguage(sealed: SealedItem[], graded: GradedItem[]): Slice[] {
  const m = new Map<string, number>()
  for (const i of sealed) if (i.prixMarche != null) m.set(i.langue, (m.get(i.langue) ?? 0) + i.prixMarche * i.stock)
  for (const i of graded) if (i.prixMarche != null) m.set(i.langue, (m.get(i.langue) ?? 0) + i.prixMarche)
  return [...m.entries()].map(([label, value]) => ({ label, value: r2(value) })).sort((a, b) => b.value - a.value)
}

/** Nombre de cartes par gradeur (au-delà de `max`, regroupées dans « Autres »). */
export function byGradeur(graded: GradedItem[], max = 3): Slice[] {
  const m = new Map<string, number>()
  for (const i of graded) m.set(i.gradeur, (m.get(i.gradeur) ?? 0) + 1)
  const all = [...m.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value || a.label.localeCompare(b.label))
  if (all.length <= max + 1) return all
  const rest = all.slice(max)
  return [...all.slice(0, max), { label: rest.map((r) => r.label).join(' · '), value: rest.reduce((s, x) => s + x.value, 0) }]
}

export type TopItem = { id: string; kind: 'sealed' | 'graded'; nom: string; detail: string; prix: number; image: SealedItem['image'] }

/** Items les plus chers (prix marché unitaire). */
export function topItems(sealed: SealedItem[], graded: GradedItem[], n = 8): TopItem[] {
  const all: TopItem[] = [
    ...sealed.filter((i) => i.prixMarche != null).map((i) => ({ id: i.id, kind: 'sealed' as const, nom: i.nom, detail: `${i.type} · ${i.langue}${i.stock > 1 ? ` · ×${i.stock}` : ''}`, prix: i.prixMarche!, image: i.image })),
    ...graded.filter((i) => i.prixMarche != null).map((i) => ({ id: i.id, kind: 'graded' as const, nom: i.nom, detail: `${i.gradeur}${i.note ? ' ' + i.note : ''} · ${i.langue}`, prix: i.prixMarche!, image: i.image })),
  ]
  return all.sort((a, b) => b.prix - a.prix).slice(0, n)
}

/** Derniers ajouts (date d'ajout décroissante). */
export function recentItems(sealed: SealedItem[], graded: GradedItem[], n = 5) {
  return [
    ...sealed.map((i) => ({ id: i.id, kind: 'sealed' as const, nom: i.nom, date: i.dateAjout, detail: i.type, image: i.image })),
    ...graded.map((i) => ({ id: i.id, kind: 'graded' as const, nom: i.nom, date: i.dateAjout, detail: `${i.gradeur}${i.note ? ' ' + i.note : ''}`, image: i.image })),
  ]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, n)
}
