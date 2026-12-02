// Modèle de données v3 (Firestore : users/{uid}/sealed/{id} et users/{uid}/graded/{id})

export const SEALED_TYPES = [
  'ETB', 'Display', 'Booster', 'Coffret', 'Coffret Ultra Premium', 'Bundle',
  'Tinbox', 'Pokebox', 'Duo pack', 'Tri pack', 'Produit dérivé',
] as const
export const LANGUES = ['FR', 'JAP', 'EN', 'CHI', 'KOR'] as const
export const NOTES = ['10', '9.5', '9', '8.5', '8', '7', 'En cours'] as const
export const GRADEURS = ['PSA', 'CGC', 'PCA', 'Collect Aura', 'Ace Grading', 'SFG', 'BGS', 'SGC'] as const

/** Image stockée dans Firebase Storage (ou, à défaut, lien externe conservé). */
export type ImageRef =
  | { url: string; thumbUrl: string; path: string; thumbPath: string; width?: number; height?: number }
  | { externalUrl: string }

/** Source d'un prix marché : saisi à la main, ou plus tard une source automatique (pokemon-monitor). */
export type PriceSource = 'manuel' | string

type Common = {
  id: string
  nom: string
  langue: string
  prixAchat: number
  /** null = prix marché inconnu : jamais affiché comme 0 € */
  prixMarche: number | null
  prixMarcheMaj: string | null // AAAA-MM-JJ
  prixMarcheSource: PriceSource | null
  notes: string
  dateAjout: string // AAAA-MM-JJ
  image: ImageRef | null
}

export type SealedItem = Common & {
  type: string
  /** prixAchat est unitaire */
  stock: number
  revente: boolean
  qteRevente: number
}

export type GradedItem = Common & {
  /** null = note non renseignée */
  note: string | null
  gradeur: string
  numero: string
  /** Carte mise en avant dans le slider du dashboard */
  vedette?: boolean
}
