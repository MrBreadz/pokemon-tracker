import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useAuth } from '../../lib/auth'
import { updateItem, useCollections } from '../../lib/data/collections'
import { euro, itemPL, pct, reventeStats, sealedStats, signedEuro } from '../../lib/calc'
import { LANGUES, SEALED_TYPES, type SealedItem } from '../../lib/types'
import Kpi, { toneOf } from '../../components/ui/Kpi'
import Stepper from '../../components/ui/Stepper'
import InlinePrice from '../../components/ui/InlinePrice'
import ItemImage from '../../components/ui/ItemImage'
import SealedForm from './SealedForm'

type View = 'table' | 'grid' | 'large'
type SortKey = 'nom' | 'type' | 'langue' | 'stock' | 'prixAchat' | 'valeurAchat' | 'prixMarche' | 'valeurMarche' | 'pl' | 'dateAjout'

const VIEW_KEY = 'pt_sealed_view'
const readView = (): View => {
  try {
    const v = localStorage.getItem(VIEW_KEY)
    return v === 'grid' || v === 'large' ? v : 'table'
  } catch {
    return 'table'
  }
}

const sortValue = (i: SealedItem, k: SortKey): number | string | null => {
  switch (k) {
    case 'valeurAchat': return i.prixAchat * i.stock
    case 'valeurMarche': return i.prixMarche == null ? null : i.prixMarche * i.stock
    case 'pl': return i.prixMarche == null ? null : (i.prixMarche - i.prixAchat) * i.stock
    default: return i[k] as number | string | null
  }
}

export default function SealedPage() {
  const { user } = useAuth()
  const uid = user!.uid
  const { sealed, loading } = useCollections()

  const [q, setQ] = useState('')
  const [type, setType] = useState('')
  const [langue, setLangue] = useState('')
  const [onlyResale, setOnlyResale] = useState(false)
  const [view, setViewState] = useState<View>(readView)
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'nom', dir: 1 })
  const [editing, setEditing] = useState<{ open: boolean; id: string | null }>({ open: false, id: null })
  const [params, setParams] = useSearchParams()

  // Liens directs depuis le dashboard : ?ajouter=1 ou ?ouvrir=<id>
  useEffect(() => {
    const add = params.get('ajouter')
    const id = params.get('ouvrir')
    if (!add && !id) return
    setEditing({ open: true, id: add ? null : id })
    setParams({}, { replace: true })
  }, [params, setParams])

  const setView = (v: View) => {
    setViewState(v)
    try { localStorage.setItem(VIEW_KEY, v) } catch { /* stockage indisponible */ }
  }

  const filtered = useMemo(() => {
    const needle = q.trim().toLocaleLowerCase('fr').normalize('NFD').replace(/\p{Diacritic}/gu, '')
    const list = sealed.filter((i) => {
      if (type && i.type !== type) return false
      if (langue && i.langue !== langue) return false
      if (onlyResale && !(i.revente && i.qteRevente > 0)) return false
      if (needle) {
        const hay = `${i.nom} ${i.notes} ${i.type}`.toLocaleLowerCase('fr').normalize('NFD').replace(/\p{Diacritic}/gu, '')
        if (!hay.includes(needle)) return false
      }
      return true
    })
    return list.sort((a, b) => {
      const va = sortValue(a, sort.key)
      const vb = sortValue(b, sort.key)
      if (va == null && vb == null) return 0
      if (va == null) return 1 // valeurs inconnues toujours en bas
      if (vb == null) return -1
      const c = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb), 'fr', { numeric: true })
      return c * sort.dir
    })
  }, [sealed, q, type, langue, onlyResale, sort])

  const stats = useMemo(() => sealedStats(filtered), [filtered])
  const revente = useMemo(() => reventeStats(sealed), [sealed])
  const editingItem = editing.id ? sealed.find((i) => i.id === editing.id) ?? null : null
  const filtersActive = !!(q || type || langue || onlyResale)

  const changeStock = (i: SealedItem, stock: number) =>
    updateItem(uid, 'sealed', i.id, { stock, ...(i.qteRevente > stock ? { qteRevente: stock } : {}) }).catch(() => {})
  const changePrice = (i: SealedItem, prixMarche: number | null) => updateItem(uid, 'sealed', i.id, { prixMarche }).catch(() => {})
  const open = (i: SealedItem) => setEditing({ open: true, id: i.id })

  const toggleSort = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: key === 'nom' || key === 'type' || key === 'langue' ? 1 : -1 }))

  const selectCls = 'rounded-lg border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-accent'

  // Pas de chiffres à 0 € pendant le chargement : on attend les vraies données.
  if (loading) {
    return <p className="py-20 text-center text-sm text-text-3" role="status">Chargement…</p>
  }

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Scellés</h1>
          <p className="mt-1 text-sm text-text-2">
            {stats.fiches} fiche{stats.fiches > 1 ? 's' : ''} · {stats.unites} unité{stats.unites > 1 ? 's' : ''}
            {filtersActive && ` (sur ${sealed.length} fiches)`}
          </p>
        </div>
        <button type="button" onClick={() => setEditing({ open: true, id: null })} className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white">
          + Ajouter
        </button>
      </div>

      {/* Stats (suivent les filtres) */}
      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Valeur investie" value={euro(stats.investi)} sub={`${stats.unites} unités`} />
        <Kpi
          label="Valeur marché"
          value={euro(stats.marche)}
          sub={stats.manquants > 0 ? <span className="text-warning">Prix marché manquants ({stats.manquants})</span> : 'Tous les prix renseignés'}
        />
        <Kpi
          label="Plus-value latente"
          value={signedEuro(stats.plusValue)}
          tone={toneOf(stats.plusValue)}
          sub={stats.plusValuePct == null ? '—' : `${pct(stats.plusValuePct)}${stats.manquants ? ' · hors prix manquants' : ''}`}
        />
        <Kpi label="Fiches affichées" value={stats.fiches} sub={filtersActive ? 'Filtres actifs' : 'Toute la collection'} />
      </div>

      {/* KPIs revente (toute la collection) */}
      <div className="mt-6">
        <h2 className="text-sm font-semibold">Revente <span className="font-normal text-text-3">· toute la collection</span></h2>
        <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi label="Items à vendre" value={revente.qte} sub={`${sealed.filter((i) => i.revente && i.qteRevente > 0).length} fiches`} />
          <Kpi label="Capital investi" value={euro(revente.capital)} sub="Achat × qté à vendre" />
          <Kpi label="Valeur marché revente" value={euro(revente.valeur)} sub="Prix d’achat si marché absent" />
          <Kpi
            label="Bénéfice potentiel"
            value={signedEuro(revente.benefice)}
            tone={toneOf(revente.benefice)}
            sub={revente.beneficePct == null ? '—' : pct(revente.beneficePct)}
          />
        </div>
      </div>

      {/* Barre d'outils */}
      <div className="mt-8 flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Rechercher…"
          aria-label="Rechercher"
          className={`${selectCls} w-full sm:w-64`}
        />
        <select value={type} onChange={(e) => setType(e.target.value)} className={selectCls} aria-label="Filtrer par type">
          <option value="">Tous les types</option>
          {SEALED_TYPES.map((t) => <option key={t}>{t}</option>)}
        </select>
        <select value={langue} onChange={(e) => setLangue(e.target.value)} className={selectCls} aria-label="Filtrer par langue">
          <option value="">Toutes les langues</option>
          {LANGUES.map((l) => <option key={l}>{l}</option>)}
        </select>
        <label className="flex items-center gap-2 px-1 text-sm text-text-2">
          <input type="checkbox" checked={onlyResale} onChange={(e) => setOnlyResale(e.target.checked)} />
          À vendre
        </label>
        {filtersActive && (
          <button type="button" onClick={() => { setQ(''); setType(''); setLangue(''); setOnlyResale(false) }} className="px-1 text-sm text-accent hover:underline">
            Réinitialiser
          </button>
        )}
        <div className="ml-auto flex rounded-lg border border-border bg-surface p-0.5" role="group" aria-label="Affichage">
          {([['table', 'Tableau'], ['grid', 'Grille'], ['large', 'Vignettes']] as const).map(([v, label]) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => setView(v)}
              className={`rounded-md px-3 py-1.5 text-sm font-medium ${view === v ? 'bg-text/10 text-text' : 'text-text-2 hover:text-text'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Liste */}
      <div className="mt-4">
        {loading ? (
          <p className="py-10 text-center text-sm text-text-3">Chargement…</p>
        ) : filtered.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border py-10 text-center text-sm text-text-2">
            {sealed.length === 0 ? 'Aucun scellé pour l’instant.' : 'Aucun scellé ne correspond aux filtres.'}
          </p>
        ) : view === 'table' ? (
          <SealedTable items={filtered} sort={sort} onSort={toggleSort} onOpen={open} onStock={changeStock} onPrice={changePrice} />
        ) : (
          <SealedCards items={filtered} large={view === 'large'} onOpen={open} onStock={changeStock} onPrice={changePrice} />
        )}
      </div>

      <SealedForm uid={uid} open={editing.open} item={editingItem} onClose={() => setEditing({ open: false, id: null })} />
    </section>
  )
}

type RowProps = {
  items: SealedItem[]
  onOpen: (i: SealedItem) => void
  onStock: (i: SealedItem, v: number) => void
  onPrice: (i: SealedItem, v: number | null) => void
}

function PL({ i }: { i: SealedItem }) {
  const pl = itemPL(i.prixAchat, i.prixMarche, i.stock)
  if (!pl) return <span className="text-text-3">—</span>
  return (
    <span className={pl.diff > 0 ? 'text-positive' : pl.diff < 0 ? 'text-negative' : ''}>
      {signedEuro(pl.diff)}
      {pl.pct != null && <span className="block text-xs opacity-80">{pct(pl.pct)}</span>}
    </span>
  )
}

function ResaleBadge({ i }: { i: SealedItem }) {
  if (!i.revente || !i.qteRevente) return null
  return <span className="whitespace-nowrap rounded-full bg-accent/10 px-2 py-0.5 text-xs font-medium text-accent">À vendre ×{i.qteRevente}</span>
}

function SealedTable({ items, sort, onSort, onOpen, onStock, onPrice }: RowProps & {
  sort: { key: SortKey; dir: 1 | -1 }
  onSort: (k: SortKey) => void
}) {
  const Th = ({ k, children, right }: { k: SortKey; children: string; right?: boolean }) => (
    <th className={`px-3 py-2.5 font-medium ${right ? 'text-right' : 'text-left'}`} aria-sort={sort.key === k ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
      <button type="button" onClick={() => onSort(k)} className={`inline-flex items-center gap-1 hover:text-text ${sort.key === k ? 'text-text' : ''}`}>
        {children}
        <span className="w-2 text-[10px]">{sort.key === k ? (sort.dir === 1 ? '▲' : '▼') : ''}</span>
      </button>
    </th>
  )
  return (
    <>
      {/* Ordinateur */}
      <div className="hidden overflow-x-auto rounded-xl border border-border bg-surface md:block">
        <table className="w-full text-sm">
          <thead className="border-b border-border text-xs text-text-2">
            <tr>
              <th className="w-14 px-3 py-2.5" aria-label="Image" />
              <Th k="nom">Nom</Th>
              <Th k="type">Type</Th>
              <Th k="langue">Langue</Th>
              <Th k="stock">Stock</Th>
              <Th k="prixAchat" right>Achat unit.</Th>
              <Th k="valeurAchat" right>Valeur achat</Th>
              <Th k="prixMarche" right>Marché unit.</Th>
              <Th k="valeurMarche" right>Valeur marché</Th>
              <Th k="pl" right>Plus-value</Th>
            </tr>
          </thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.id} onClick={() => onOpen(i)} className="cursor-pointer border-b border-border/60 last:border-0 hover:bg-text/[0.03]">
                <td className="px-3 py-2"><ItemImage image={i.image} className="size-10 rounded-md" /></td>
                <td className="max-w-72 px-3 py-2">
                  <div className="truncate font-medium">{i.nom}</div>
                  <ResaleBadge i={i} />
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-text-2">{i.type}</td>
                <td className="px-3 py-2 text-text-2">{i.langue}</td>
                <td className="px-3 py-2"><Stepper label={`Stock de ${i.nom}`} value={i.stock} onChange={(v) => onStock(i, v)} /></td>
                <td className="px-3 py-2 text-right tabular-nums">{euro(i.prixAchat)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{euro(i.prixAchat * i.stock)}</td>
                <td className="px-3 py-2 text-right"><InlinePrice label={i.nom} value={i.prixMarche} onSave={(v) => onPrice(i, v)} /></td>
                <td className="px-3 py-2 text-right tabular-nums">{i.prixMarche == null ? <span className="text-text-3">—</span> : euro(i.prixMarche * i.stock)}</td>
                <td className="px-3 py-2 text-right tabular-nums"><PL i={i} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile : lignes compactes */}
      <ul className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border bg-surface md:hidden">
        {items.map((i) => (
          <li key={i.id} onClick={() => onOpen(i)} className="flex cursor-pointer gap-3 px-3 py-3">
            <ItemImage image={i.image} className="size-14 shrink-0 rounded-md" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium">{i.nom}</div>
              <div className="mt-0.5 text-xs text-text-2">{i.type} · {i.langue} · achat {euro(i.prixAchat)}</div>
              <div className="mt-2 flex items-center justify-between gap-2">
                <Stepper label={`Stock de ${i.nom}`} value={i.stock} onChange={(v) => onStock(i, v)} />
                <div className="text-right text-sm"><InlinePrice label={i.nom} value={i.prixMarche} onSave={(v) => onPrice(i, v)} /></div>
              </div>
              <div className="mt-1"><ResaleBadge i={i} /></div>
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}

function SealedCards({ items, large, onOpen, onStock, onPrice }: RowProps & { large: boolean }) {
  return (
    <ul className={`grid gap-3 ${large ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5'}`}>
      {items.map((i) => (
        <li key={i.id} onClick={() => onOpen(i)} className="flex cursor-pointer flex-col overflow-hidden rounded-xl border border-border bg-surface hover:border-text/20">
          <ItemImage image={i.image} size={large ? 'full' : 'thumb'} className={`w-full ${large ? 'aspect-[4/3]' : 'aspect-square'} border-b border-border p-2`} />
          <div className="flex flex-1 flex-col p-3">
            <div className={`font-medium ${large ? 'text-base' : 'line-clamp-2 text-sm'}`}>{i.nom}</div>
            <div className="mt-0.5 text-xs text-text-2">{i.type} · {i.langue}</div>
            <div className="mt-auto pt-3">
              <div className="flex items-center justify-between text-sm">
                <span className="text-xs text-text-2">Marché</span>
                <InlinePrice label={i.nom} value={i.prixMarche} onSave={(v) => onPrice(i, v)} />
              </div>
              {large && (
                <div className="mt-1 flex items-center justify-between text-sm">
                  <span className="text-xs text-text-2">Plus-value</span>
                  <span className="text-right tabular-nums"><PL i={i} /></span>
                </div>
              )}
              <div className="mt-2 flex items-center justify-between">
                <Stepper label={`Stock de ${i.nom}`} value={i.stock} onChange={(v) => onStock(i, v)} />
                <ResaleBadge i={i} />
              </div>
            </div>
          </div>
        </li>
      ))}
    </ul>
  )
}
