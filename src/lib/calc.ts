import type { GradedItem, SealedItem } from './types'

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
