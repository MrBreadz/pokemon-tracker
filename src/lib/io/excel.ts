import { createItem, newId, today, updateItem } from '../data/collections'
import { collectionTotals, itemPL } from '../calc'
import { LANGUES, SEALED_TYPES, type GradedItem, type SealedItem } from '../types'

/*
 * Import / export Excel.
 * - Export : une feuille Scellés, une feuille Gradées, un Résumé. Un prix marché
 *   manquant reste une cellule VIDE (jamais 0, jamais le prix d'achat).
 * - Import en mode FUSION : chaque ligne reconnue met à jour sa fiche, les
 *   nouvelles lignes sont ajoutées, rien n'est jamais supprimé, les photos sont
 *   conservées. Reconnaissance : colonne ID, sinon même nom + même type
 *   (scellés) ou même nom + même gradeur (gradées).
 * Accepte aussi l'ancien export Excel de la v2.8.
 */

type Kind = 'sealed' | 'graded'
const r2 = (n: number) => Math.round(n * 100) / 100
const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/\(.*?\)/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
const nameKey = (s: string) => norm(s).replace(/\s+/g, ' ')

// ---------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------

const HEAD = { fontWeight: 'bold' as const, backgroundColor: '#E7E9FE' }

export async function exportExcel(sealed: SealedItem[], graded: GradedItem[]) {
  const { default: writeXlsxFile } = await import('write-excel-file/browser')
  const byName = <T extends { nom: string }>(a: T, b: T) => a.nom.localeCompare(b.nom, 'fr', { numeric: true })
  const num = (v: number | null | undefined) => (v == null ? null : { value: v, type: Number, format: '#,##0.00' })
  const pctCell = (v: number | null | undefined) => (v == null ? null : { value: v, type: Number, format: '0.0%' })
  const h = (labels: string[]) => labels.map((value) => ({ value, ...HEAD }))

  const sealedRows = [
    h(['Nom', 'Type', 'Langue', 'Stock', 'Prix achat unitaire (€)', 'Valeur achat (€)', 'Prix marché unitaire (€)', 'Valeur marché (€)', 'Plus-value (€)', 'Plus-value (%)', 'À vendre', 'Qté à vendre', 'Notes', 'Date ajout', 'ID']),
    ...[...sealed].sort(byName).map((i) => {
      const pl = itemPL(i.prixAchat, i.prixMarche, i.stock)
      return [
        i.nom, i.type, i.langue, { value: i.stock, type: Number },
        num(i.prixAchat), num(r2(i.prixAchat * i.stock)),
        num(i.prixMarche), num(i.prixMarche == null ? null : r2(i.prixMarche * i.stock)),
        num(pl?.diff), pctCell(pl?.pct),
        i.revente ? 'Oui' : 'Non', { value: i.revente ? i.qteRevente : 0, type: Number },
        i.notes || null, i.dateAjout, i.id,
      ]
    }),
  ]

  const gradedRows = [
    h(['Nom', 'Note', 'Gradeur', 'Langue', 'N° certification', 'Prix achat (€)', 'Prix marché (€)', 'Plus-value (€)', 'Plus-value (%)', 'Vedette', 'Notes', 'Date ajout', 'ID']),
    ...[...graded].sort(byName).map((i) => {
      const pl = itemPL(i.prixAchat, i.prixMarche)
      return [
        i.nom, i.note ?? null, i.gradeur, i.langue, i.numero || null,
        num(i.prixAchat), num(i.prixMarche), num(pl?.diff), pctCell(pl?.pct),
        i.vedette ? 'Oui' : 'Non', i.notes || null, i.dateAjout, i.id,
      ]
    }),
  ]

  const t = collectionTotals(sealed, graded)
  const summary = [
    h(['Résumé de la collection', '']),
    ['Date de l’export', today()],
    [],
    h(['Scellés', '']),
    ['Fiches', { value: t.sealedFiches, type: Number }],
    ['Unités en stock', { value: t.sealedUnits, type: Number }],
    ['Valeur investie (€)', num(t.sealed.investi)],
    ['Valeur marché (€)', num(t.sealed.marche)],
    ['Prix marché manquants', { value: t.sealed.manquants, type: Number }],
    [],
    h(['Cartes gradées', '']),
    ['Cartes', { value: t.graded, type: Number }],
    ['Valeur investie (€)', num(t.gradedStats.investi)],
    ['Valeur marché (€)', num(t.gradedStats.marche)],
    ['Prix marché manquants', { value: t.gradedStats.manquants, type: Number }],
    [],
    h(['Total', '']),
    ['Valeur investie (€)', num(t.investi)],
    ['Valeur marché (€)', num(t.marche)],
    ['Plus-value latente (€)', num(t.plusValue)],
    ['Plus-value latente (%)', pctCell(t.plusValuePct)],
    ['Note', t.manquants ? 'Valeur marché et plus-value calculées sans les items dont le prix marché manque.' : 'Tous les prix marché sont renseignés.'],
  ]

  const w = (...widths: number[]) => widths.map((width) => ({ width }))
  // Cellules vides : `null` est accepté par write-excel-file.
  await writeXlsxFile(
    [
      { sheet: 'Scellés', data: sealedRows as never, columns: w(42, 20, 8, 8, 14, 14, 14, 14, 14, 12, 10, 10, 30, 12, 24), stickyRowsCount: 1 },
      { sheet: 'Gradées', data: gradedRows as never, columns: w(44, 10, 14, 8, 16, 14, 14, 14, 12, 10, 30, 12, 24), stickyRowsCount: 1 },
      { sheet: 'Résumé', data: summary as never, columns: w(30, 22) },
    ],
  ).toFile(`PokeTracker_${today()}.xlsx`)
}

// ---------------------------------------------------------------------------
// Lecture
// ---------------------------------------------------------------------------

type Cell = string | number | boolean | Date | null

/** Colonne Excel → champ de la fiche (en-têtes normalisés : sans accents, ni unités entre parenthèses). */
const SEALED_COLS: Record<string, keyof SealedItem | 'ignore'> = {
  nom: 'nom', type: 'type', langue: 'langue', stock: 'stock', quantite: 'stock',
  'prix achat unitaire': 'prixAchat', 'prix unitaire': 'prixAchat', 'prix achat': 'prixAchat',
  'prix marche unitaire': 'prixMarche', 'prix marche': 'prixMarche',
  'a vendre': 'revente', revente: 'revente', 'qte a vendre': 'qteRevente', 'quantite a vendre': 'qteRevente',
  notes: 'notes', 'date ajout': 'dateAjout', id: 'id',
}
const GRADED_COLS: Record<string, keyof GradedItem | 'ignore'> = {
  nom: 'nom', note: 'note', gradeur: 'gradeur', langue: 'langue',
  'n certification': 'numero', 'numero certification': 'numero', 'n certif': 'numero', numero: 'numero', certification: 'numero',
  'prix achat': 'prixAchat', 'prix marche': 'prixMarche', vedette: 'vedette',
  notes: 'notes', 'date ajout': 'dateAjout', id: 'id',
}

const LABELS: Record<string, string> = {
  nom: 'Nom', type: 'Type', langue: 'Langue', stock: 'Stock', prixAchat: 'Prix d’achat', prixMarche: 'Prix marché',
  revente: 'À vendre', qteRevente: 'Qté à vendre', notes: 'Notes', dateAjout: 'Date d’ajout', note: 'Note',
  gradeur: 'Gradeur', numero: 'N° certif.', vedette: 'Vedette',
}

const toStr = (v: Cell) => (v == null ? '' : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).trim())
function toNum(v: Cell): number | null | 'invalid' {
  if (v == null || v === '') return null
  if (typeof v === 'number') return Number.isFinite(v) ? r2(v) : 'invalid'
  const t = String(v).replace(/[\s€]/g, '').replace(',', '.')
  if (t === '' || t === '-' || t === '—') return null
  const n = Number(t)
  return Number.isFinite(n) ? r2(n) : 'invalid'
}
function toBool(v: Cell) {
  const s = norm(toStr(v))
  return s === 'oui' || s === 'true' || s === 'vrai' || s === 'x' || s === '1' || s === 'yes'
}
function toDate(v: Cell): string | null {
  if (v == null || v === '') return null
  if (v instanceof Date) return v.toISOString().slice(0, 10)
  const s = String(v).trim()
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (m) return `${m[1]}-${m[2]}-${m[3]}`
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
  return null
}
const canonical = <T extends string>(v: string, list: readonly T[]) => list.find((x) => norm(x) === norm(v))

export type Change = { field: string; label: string; from: string; to: string }
export type PlanRow = {
  kind: Kind
  sheet: string
  row: number // numéro de ligne Excel
  nom: string
  status: 'new' | 'update' | 'same' | 'error'
  id?: string
  changes: Change[]
  fields: Record<string, unknown>
  message?: string
}
export type ImportPlan = { rows: PlanRow[]; sheets: string[]; ignoredSheets: string[] }

const show = (field: string, v: unknown) => {
  if (v == null || v === '') return '—'
  if (typeof v === 'boolean') return v ? 'Oui' : 'Non'
  if (typeof v === 'number') return field === 'stock' || field === 'qteRevente' ? String(v) : `${String(v).replace('.', ',')} €`
  return String(v)
}

/** Lit le fichier et calcule ce que la fusion ferait, sans rien écrire. */
export async function planImport(file: File, sealed: SealedItem[], graded: GradedItem[]): Promise<ImportPlan> {
  const { default: readXlsxFile } = await import('read-excel-file/browser')
  const sheets = await readXlsxFile(file)
  const rows: PlanRow[] = []
  const used: string[] = []
  const ignored: string[] = []

  for (const { sheet, data } of sheets) {
    const n = norm(sheet)
    const kind: Kind | null = n.includes('scell') ? 'sealed' : n.includes('grad') ? 'graded' : null
    if (!kind) {
      ignored.push(sheet)
      continue
    }
    const headerIdx = (data as Cell[][]).findIndex((r) => r.some((c) => norm(toStr(c)) === 'nom'))
    if (headerIdx < 0) {
      ignored.push(sheet)
      continue
    }
    used.push(sheet)
    const map = kind === 'sealed' ? SEALED_COLS : GRADED_COLS
    const cols = (data[headerIdx] as Cell[]).map((c) => map[norm(toStr(c))] ?? null)
    const seen = new Set<string>()

    for (let r = headerIdx + 1; r < data.length; r++) {
      const cells = data[r] as Cell[]
      if (!cells.some((c) => toStr(c) !== '')) continue
      const raw: Record<string, Cell> = {}
      cols.forEach((f, k) => {
        if (f && f !== 'ignore') raw[f] = cells[k] ?? null
      })
      const plan = kind === 'sealed' ? planSealed(raw, sealed) : planGraded(raw, graded)
      plan.sheet = sheet
      plan.row = r + 1
      if (plan.id && plan.status !== 'error') {
        if (seen.has(plan.id)) {
          plan.status = 'error'
          plan.message = 'Cette fiche apparaît plusieurs fois dans le fichier.'
        }
        seen.add(plan.id)
      }
      rows.push(plan)
    }
  }
  return { rows, sheets: used, ignoredSheets: ignored }
}

function finish(kind: Kind, nom: string, existing: Record<string, unknown> | undefined, fields: Record<string, unknown>): PlanRow {
  const base = { kind, sheet: '', row: 0, nom, fields }
  if (!existing) return { ...base, status: 'new', changes: [] }
  const changes: Change[] = []
  const patch: Record<string, unknown> = {}
  for (const [f, v] of Object.entries(fields)) {
    const cur = existing[f] ?? (f === 'vedette' || f === 'revente' ? false : f === 'notes' || f === 'numero' ? '' : null)
    if (JSON.stringify(cur) !== JSON.stringify(v)) {
      changes.push({ field: f, label: LABELS[f] ?? f, from: show(f, cur), to: show(f, v) })
      patch[f] = v
    }
  }
  return { ...base, id: existing.id as string, fields: patch, status: changes.length ? 'update' : 'same', changes }
}
const err = (kind: Kind, nom: string, message: string): PlanRow => ({ kind, sheet: '', row: 0, nom: nom || '(sans nom)', status: 'error', changes: [], fields: {}, message })

function match<T extends { id: string; nom: string }>(list: T[], id: string, nom: string, same: (i: T) => boolean) {
  if (id) {
    const byId = list.find((i) => i.id === id)
    if (byId) return { item: byId }
  }
  const cands = list.filter((i) => nameKey(i.nom) === nameKey(nom) && same(i))
  if (cands.length > 1) return { error: 'Plusieurs fiches portent ce nom : ajoute la colonne ID (export Excel) pour lever le doute.' }
  return { item: cands[0] }
}

function planSealed(raw: Record<string, Cell>, list: SealedItem[]): PlanRow {
  const nom = toStr(raw.nom)
  if (!nom) return err('sealed', nom, 'Nom manquant.')
  const fields: Record<string, unknown> = { nom }
  if ('type' in raw) {
    const t = canonical(toStr(raw.type), SEALED_TYPES)
    if (!t) return err('sealed', nom, `Type inconnu « ${toStr(raw.type)} ».`)
    fields.type = t
  }
  if ('langue' in raw) {
    const l = canonical(toStr(raw.langue), LANGUES)
    if (!l) return err('sealed', nom, `Langue inconnue « ${toStr(raw.langue)} ».`)
    fields.langue = l
  }
  for (const f of ['stock', 'prixAchat', 'prixMarche', 'qteRevente'] as const) {
    if (!(f in raw)) continue
    const v = toNum(raw[f])
    if (v === 'invalid' || (v != null && v < 0)) return err('sealed', nom, `${LABELS[f]} invalide.`)
    if (f === 'prixAchat' && v == null) return err('sealed', nom, 'Prix d’achat manquant.')
    fields[f] = f === 'stock' || f === 'qteRevente' ? Math.round(v ?? 0) : v
  }
  if ('revente' in raw) fields.revente = toBool(raw.revente)
  if ('notes' in raw) fields.notes = toStr(raw.notes)
  if ('dateAjout' in raw) {
    const d = toDate(raw.dateAjout)
    if (d) fields.dateAjout = d
  }
  const m = match(list, toStr(raw.id), nom, (i) => !fields.type || i.type === fields.type)
  if (m.error) return err('sealed', nom, m.error)
  if (!m.item && !fields.type) return err('sealed', nom, 'Type manquant pour un nouvel item.')
  if (!m.item && fields.prixAchat == null) return err('sealed', nom, 'Prix d’achat manquant pour un nouvel item.')
  // Cohérence revente / stock
  const stock = (fields.stock as number | undefined) ?? m.item?.stock ?? 0
  const revente = (fields.revente as boolean | undefined) ?? m.item?.revente ?? false
  if ('qteRevente' in fields || 'revente' in fields || 'stock' in fields) {
    const q = (fields.qteRevente as number | undefined) ?? m.item?.qteRevente ?? 0
    fields.qteRevente = revente ? Math.min(q, stock) : 0
  }
  return finish('sealed', nom, m.item as unknown as Record<string, unknown>, fields)
}

function planGraded(raw: Record<string, Cell>, list: GradedItem[]): PlanRow {
  const nom = toStr(raw.nom)
  if (!nom) return err('graded', nom, 'Nom manquant.')
  const fields: Record<string, unknown> = { nom }
  if ('gradeur' in raw) {
    const g = toStr(raw.gradeur)
    if (!g) return err('graded', nom, 'Gradeur manquant.')
    fields.gradeur = g
  }
  if ('note' in raw) {
    const n = toStr(raw.note)
    fields.note = n === '' || n === '-' ? null : n.replace(',', '.')
  }
  if ('langue' in raw) {
    const l = canonical(toStr(raw.langue), LANGUES)
    if (!l) return err('graded', nom, `Langue inconnue « ${toStr(raw.langue)} ».`)
    fields.langue = l
  }
  if ('numero' in raw) fields.numero = toStr(raw.numero)
  for (const f of ['prixAchat', 'prixMarche'] as const) {
    if (!(f in raw)) continue
    const v = toNum(raw[f])
    if (v === 'invalid' || (v != null && v < 0)) return err('graded', nom, `${LABELS[f]} invalide.`)
    if (f === 'prixAchat' && v == null) return err('graded', nom, 'Prix d’achat manquant.')
    fields[f] = v
  }
  if ('vedette' in raw) fields.vedette = toBool(raw.vedette)
  if ('notes' in raw) fields.notes = toStr(raw.notes)
  if ('dateAjout' in raw) {
    const d = toDate(raw.dateAjout)
    if (d) fields.dateAjout = d
  }
  const m = match(list, toStr(raw.id), nom, (i) => !fields.gradeur || norm(i.gradeur) === norm(fields.gradeur as string))
  if (m.error) return err('graded', nom, m.error)
  if (!m.item && !fields.gradeur) return err('graded', nom, 'Gradeur manquant pour une nouvelle carte.')
  if (!m.item && fields.prixAchat == null) return err('graded', nom, 'Prix d’achat manquant pour une nouvelle carte.')
  return finish('graded', nom, m.item as unknown as Record<string, unknown>, fields)
}

// ---------------------------------------------------------------------------
// Application de la fusion
// ---------------------------------------------------------------------------

export async function applyImport(uid: string, plan: ImportPlan, onProgress: (done: number, total: number) => void) {
  const todo = plan.rows.filter((r) => r.status === 'new' || r.status === 'update')
  let done = 0
  // Toutes les écritures partent en même temps ; on compte les confirmations du serveur.
  const write = (r: PlanRow): Promise<unknown> => {
    if (r.status === 'update') return updateItem(uid, r.kind, r.id!, r.fields)
    if (r.kind === 'sealed') {
      const f = r.fields as Partial<SealedItem>
      return createItem<SealedItem>(uid, 'sealed', {
        id: newId(uid, 'sealed'),
        nom: f.nom!, type: f.type!, langue: f.langue ?? 'FR', prixAchat: f.prixAchat!, stock: f.stock ?? 1,
        prixMarche: f.prixMarche ?? null, prixMarcheMaj: f.prixMarche != null ? today() : null, prixMarcheSource: f.prixMarche != null ? 'manuel' : null,
        revente: f.revente ?? false, qteRevente: f.qteRevente ?? 0, notes: f.notes ?? '', dateAjout: f.dateAjout ?? today(), image: null,
      })
    }
    const f = r.fields as Partial<GradedItem>
    return createItem<GradedItem>(uid, 'graded', {
        id: newId(uid, 'graded'),
        nom: f.nom!, note: f.note ?? null, gradeur: f.gradeur!, langue: f.langue ?? 'FR', numero: f.numero ?? '', prixAchat: f.prixAchat!,
        prixMarche: f.prixMarche ?? null, prixMarcheMaj: f.prixMarche != null ? today() : null, prixMarcheSource: f.prixMarche != null ? 'manuel' : null,
        vedette: f.vedette ?? false, notes: f.notes ?? '', dateAjout: f.dateAjout ?? today(), image: null,
    })
  }
  onProgress(0, todo.length)
  await Promise.all(todo.map((r) => write(r).then(() => onProgress(++done, todo.length))))
}
