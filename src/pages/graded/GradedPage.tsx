import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useAuth } from '../../lib/auth'
import { updateItem, useCollections } from '../../lib/data/collections'
import { euro, gradedStats, itemPL, noteRank, pct, signedEuro } from '../../lib/calc'
import { LANGUES, NOTES, type GradedItem } from '../../lib/types'
import Kpi, { toneOf } from '../../components/ui/Kpi'
import InlinePrice from '../../components/ui/InlinePrice'
import ItemImage from '../../components/ui/ItemImage'
import GradedForm from './GradedForm'

type View = 'table' | 'grid' | 'large'
type SortKey = 'nom' | 'note' | 'gradeur' | 'langue' | 'prixAchat' | 'prixMarche' | 'pl' | 'dateAjout'

const VIEW_KEY = 'pt_graded_view'
const readView = (): View => {
  try {
    const v = localStorage.getItem(VIEW_KEY)
    return v === 'grid' || v === 'large' ? v : 'table'
  } catch {
    return 'table'
  }
}

const sortValue = (i: GradedItem, k: SortKey): number | string | null => {
  switch (k) {
    case 'note': return noteRank(i.note)
    case 'pl': return i.prixMarche == null ? null : i.prixMarche - i.prixAchat
    default: return i[k] as number | string | null
  }
}

const normalize = (s: string) => s.toLocaleLowerCase('fr').normalize('NFD').replace(/\p{Diacritic}/gu, '')

export default function GradedPage() {
  const { user } = useAuth()
  const uid = user!.uid
  const { graded, loading } = useCollections()

  const [q, setQ] = useState('')
  const [gradeur, setGradeur] = useState('')
  const [note, setNote] = useState('')
  const [langue, setLangue] = useState('')
  const [view, setViewState] = useState<View>(readView)
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'prixMarche', dir: -1 })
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

  // Gradeurs réellement présents dans la collection (la liste s'adapte toute seule).
  const gradeurs = useMemo(() => [...new Set(graded.map((g) => g.gradeur))].sort((a, b) => a.localeCompare(b, 'fr')), [graded])

  const filtered = useMemo(() => {
    const needle = normalize(q.trim())
    const list = graded.filter((i) => {
      if (gradeur && i.gradeur !== gradeur) return false
      if (langue && i.langue !== langue) return false
      if (note === '__none' ? i.note != null && i.note !== '' : note && i.note !== note) return false
      if (needle && !normalize(`${i.nom} ${i.numero} ${i.notes} ${i.gradeur}`).includes(needle)) return false
      return true
    })
    return list.sort((a, b) => {
      const va = sortValue(a, sort.key)
      const vb = sortValue(b, sort.key)
      if (va == null && vb == null) return 0
      if (va == null) return 1
      if (vb == null) return -1
      const c = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb), 'fr', { numeric: true })
      return c * sort.dir
    })
  }, [graded, q, gradeur, note, langue, sort])

  const stats = useMemo(() => gradedStats(filtered), [filtered])
  const editingItem = editing.id ? graded.find((i) => i.id === editing.id) ?? null : null
  const filtersActive = !!(q || gradeur || note || langue)
  const missingNotes = graded.filter((g) => g.note == null || g.note === '').length

  const changePrice = (i: GradedItem, prixMarche: number | null) => updateItem(uid, 'graded', i.id, { prixMarche }).catch(() => {})
  const open = (i: GradedItem) => setEditing({ open: true, id: i.id })
  const toggleSort = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: key === 'nom' || key === 'gradeur' || key === 'langue' ? 1 : -1 }))

  const selectCls = 'h-10 rounded-full border border-white bg-white/80 px-4 text-sm outline-none backdrop-blur transition-colors hover:border-accent/40 hover:bg-white focus:border-accent'

  // Pas de chiffres à 0 € pendant le chargement : on attend les vraies données.
  if (loading) {
    return <p className="py-20 text-center text-sm text-text-3" role="status">Chargement…</p>
  }

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-semibold tracking-tight md:text-[30px]">Cartes gradées</h1>
          <p className="mt-1 text-sm text-text-2">
            {stats.cartes} carte{stats.cartes > 1 ? 's' : ''}
            {filtersActive && ` (sur ${graded.length})`}
          </p>
        </div>
        <button type="button" onClick={() => setEditing({ open: true, id: null })} className="btn-primary h-11 px-5 text-[13px] transition hover:brightness-110 hover:shadow-[0_8px_20px_rgba(47,62,232,.3)]">
          + Ajouter
        </button>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Valeur investie" value={euro(stats.investi)} sub={`${stats.cartes} cartes`} />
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
        <Kpi
          label="Notes à compléter"
          value={missingNotes}
          tone={missingNotes ? 'warning' : undefined}
          sub={missingNotes ? 'Filtrer : Note → Non renseignée' : 'Toutes les notes sont renseignées'}
        />
      </div>

      {/* Barre d'outils */}
      <div className="mt-8 flex flex-wrap items-center gap-2">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher (nom, n° de certif…)" aria-label="Rechercher" className={`${selectCls} w-full sm:w-72`} />
        <select value={gradeur} onChange={(e) => setGradeur(e.target.value)} className={selectCls} aria-label="Filtrer par gradeur">
          <option value="">Tous les gradeurs</option>
          {gradeurs.map((g) => <option key={g}>{g}</option>)}
        </select>
        <select value={note} onChange={(e) => setNote(e.target.value)} className={selectCls} aria-label="Filtrer par note">
          <option value="">Toutes les notes</option>
          {NOTES.map((n) => <option key={n}>{n}</option>)}
          <option value="__none">Non renseignée</option>
        </select>
        <select value={langue} onChange={(e) => setLangue(e.target.value)} className={selectCls} aria-label="Filtrer par langue">
          <option value="">Toutes les langues</option>
          {LANGUES.map((l) => <option key={l}>{l}</option>)}
        </select>
        {filtersActive && (
          <button type="button" onClick={() => { setQ(''); setGradeur(''); setNote(''); setLangue('') }} className="rounded-full px-3 py-2 text-sm font-medium text-accent transition-colors hover:bg-accent-soft">Réinitialiser</button>
        )}
        <div className="ml-auto flex gap-0.5 rounded-full border border-white bg-white/60 p-1 backdrop-blur" role="group" aria-label="Affichage">
          {([['table', 'Tableau'], ['grid', 'Grille'], ['large', 'Vignettes']] as const).map(([v, label]) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={`rounded-full px-3.5 py-1.5 text-[13px] transition-colors ${view === v ? 'bg-white font-semibold text-text shadow-[0_1px_3px_rgba(0,0,0,.08)]' : 'font-medium text-[#4a4f61] hover:bg-accent-soft hover:text-accent'}`}>
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4">
        {loading ? (
          <p className="py-10 text-center text-sm text-text-3">Chargement…</p>
        ) : filtered.length === 0 ? (
          <p className="glass py-10 text-center text-sm text-text-2">
            {graded.length === 0 ? 'Aucune carte gradée pour l’instant.' : 'Aucune carte ne correspond aux filtres.'}
          </p>
        ) : view === 'table' ? (
          <GradedTable items={filtered} sort={sort} onSort={toggleSort} onOpen={open} onPrice={changePrice} />
        ) : (
          <GradedCards items={filtered} large={view === 'large'} onOpen={open} onPrice={changePrice} />
        )}
      </div>

      <GradedForm uid={uid} open={editing.open} item={editingItem} onClose={() => setEditing({ open: false, id: null })} />
    </section>
  )
}

type RowProps = {
  items: GradedItem[]
  onOpen: (i: GradedItem) => void
  onPrice: (i: GradedItem, v: number | null) => void
}

function NoteBadge({ i }: { i: GradedItem }) {
  if (i.note == null || i.note === '') return <span className="whitespace-nowrap rounded-full bg-warning/15 px-2 py-0.5 text-xs font-medium text-warning">À compléter</span>
  return (
    <span className="whitespace-nowrap rounded-full bg-text/[0.07] px-2 py-0.5 text-xs font-semibold">
      {i.gradeur} {i.note}
    </span>
  )
}

function PL({ i }: { i: GradedItem }) {
  const pl = itemPL(i.prixAchat, i.prixMarche)
  if (!pl) return <span className="text-text-3">—</span>
  return (
    <span className={pl.diff > 0 ? 'text-positive' : pl.diff < 0 ? 'text-negative' : ''}>
      {signedEuro(pl.diff)}
      {pl.pct != null && <span className="block text-xs opacity-80">{pct(pl.pct)}</span>}
    </span>
  )
}

function Star({ on }: { on?: boolean }) {
  if (!on) return null
  return <span title="Mise en avant sur le dashboard" aria-label="Vedette" className="text-accent">★</span>
}

function GradedTable({ items, sort, onSort, onOpen, onPrice }: RowProps & { sort: { key: SortKey; dir: 1 | -1 }; onSort: (k: SortKey) => void }) {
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
      <div className="glass hidden overflow-x-auto md:block">
        <table className="w-full text-sm">
          <thead className="border-b border-border text-xs text-text-2">
            <tr>
              <th className="w-12 px-3 py-2.5" aria-label="Photo" />
              <Th k="nom">Nom</Th>
              <Th k="note">Note</Th>
              <Th k="gradeur">Gradeur</Th>
              <Th k="langue">Langue</Th>
              <th className="px-3 py-2.5 text-left font-medium">N° certif.</th>
              <Th k="prixAchat" right>Achat</Th>
              <Th k="prixMarche" right>Marché</Th>
              <Th k="pl" right>Plus-value</Th>
            </tr>
          </thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.id} onClick={() => onOpen(i)} className="cursor-pointer border-b border-border/60 last:border-0 hover:bg-accent-soft">
                <td className="px-3 py-2"><ItemImage image={i.image} className="h-12 w-8 rounded" /></td>
                <td className="max-w-80 px-3 py-2"><div className="truncate font-medium">{i.nom} <Star on={i.vedette} /></div></td>
                <td className="px-3 py-2">{i.note ? <span className="font-semibold">{i.note}</span> : <span className="text-xs font-medium text-warning">À compléter</span>}</td>
                <td className="whitespace-nowrap px-3 py-2 text-text-2">{i.gradeur}</td>
                <td className="px-3 py-2 text-text-2">{i.langue}</td>
                <td className="px-3 py-2 font-mono text-xs text-text-2">{i.numero || '—'}</td>
                <td className="px-3 py-2 text-right tabular-nums">{euro(i.prixAchat)}</td>
                <td className="px-3 py-2 text-right"><InlinePrice label={i.nom} value={i.prixMarche} onSave={(v) => onPrice(i, v)} /></td>
                <td className="px-3 py-2 text-right tabular-nums"><PL i={i} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="glass divide-y divide-border overflow-hidden md:hidden">
        {items.map((i) => (
          <li key={i.id} onClick={() => onOpen(i)} className="flex cursor-pointer gap-3 px-3 py-3 transition-colors active:bg-accent-soft hover:bg-accent-soft">
            <ItemImage image={i.image} className="h-20 w-12 shrink-0 rounded" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium">{i.nom} <Star on={i.vedette} /></div>
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-text-2"><NoteBadge i={i} /> {i.langue} · achat {euro(i.prixAchat)}</div>
              <div className="mt-2 flex items-center justify-between text-sm">
                <span className="text-xs text-text-2">Marché</span>
                <InlinePrice label={i.nom} value={i.prixMarche} onSave={(v) => onPrice(i, v)} />
              </div>
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}

function GradedCards({ items, large, onOpen, onPrice }: RowProps & { large: boolean }) {
  return (
    <ul className={`grid gap-3 ${large ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4' : 'grid-cols-3 sm:grid-cols-4 lg:grid-cols-6'}`}>
      {items.map((i) => (
        <li key={i.id} onClick={() => onOpen(i)} className="glass flex cursor-pointer flex-col overflow-hidden !rounded-2xl transition duration-200 hover:-translate-y-0.5 hover:!border-accent/40 hover:shadow-[0_18px_40px_rgba(47,62,232,.14)]">
          <ItemImage image={i.image} size={large ? 'full' : 'thumb'} className="aspect-[3/5] w-full border-b border-border p-2" />
          <div className="flex flex-1 flex-col p-3">
            <div className={`font-medium ${large ? 'text-sm' : 'line-clamp-2 text-xs'}`}>{i.nom} <Star on={i.vedette} /></div>
            <div className="mt-1.5"><NoteBadge i={i} /></div>
            <div className="mt-auto flex items-center justify-between pt-3 text-sm">
              <span className="text-xs text-text-2">{i.langue}</span>
              <InlinePrice label={i.nom} value={i.prixMarche} onSave={(v) => onPrice(i, v)} />
            </div>
            {large && (
              <div className="mt-1 flex items-center justify-between text-sm">
                <span className="text-xs text-text-2">Plus-value</span>
                <span className="text-right tabular-nums"><PL i={i} /></span>
              </div>
            )}
          </div>
        </li>
      ))}
    </ul>
  )
}
