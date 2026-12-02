import { useMemo, useState } from 'react'
import { euro, itemPL, pct, signedEuro } from '../../lib/calc'
import { imageSrc } from '../../lib/images'
import type { SealedItem } from '../../lib/types'
import ItemImage from '../../components/ui/ItemImage'

/**
 * Vue « Stockage » (WIP) : une étagère, un emplacement par catégorie.
 * L'étagère est une illustration provisoire : Clément fournira une vraie photo.
 */
const LAYOUT: { code: string; type: string; label: string }[] = [
  { code: 'A1', type: 'Display', label: 'Displays' },
  { code: 'A2', type: 'ETB', label: 'ETB' },
  { code: 'A3', type: 'Coffret Ultra Premium', label: 'Coffrets Ultra Premium' },
  { code: 'A4', type: 'Coffret', label: 'Coffrets' },
  { code: 'B1', type: 'Booster', label: 'Boosters & blisters' },
  { code: 'B2', type: 'Bundle', label: 'Bundles' },
  { code: 'B3', type: 'Duo pack', label: 'Duo packs' },
  { code: 'B4', type: 'Tri pack', label: 'Tri packs' },
  { code: 'C1', type: 'Tinbox', label: 'Tinbox' },
  { code: 'C2', type: 'Pokebox', label: 'Pokebox' },
  { code: 'C3', type: 'Produit dérivé', label: 'Produits dérivés' },
]

type Bay = (typeof LAYOUT)[number] & {
  items: SealedItem[]
  unites: number
  investi: number
  marche: number
  plusValue: number
  vente: number
  manquants: number
}

function buildBays(items: SealedItem[]): Bay[] {
  return LAYOUT.map((l) => {
    const list = items
      .filter((i) => i.type === l.type)
      .sort((a, b) => (b.prixMarche ?? -1) * b.stock - (a.prixMarche ?? -1) * a.stock)
    let unites = 0, investi = 0, marche = 0, investiAvecPrix = 0, vente = 0, manquants = 0
    for (const i of list) {
      unites += i.stock
      investi += i.prixAchat * i.stock
      if (i.revente) vente += i.qteRevente
      if (i.prixMarche == null) manquants++
      else {
        marche += i.prixMarche * i.stock
        investiAvecPrix += i.prixAchat * i.stock
      }
    }
    return { ...l, items: list, unites, investi, marche, plusValue: marche - investiAvecPrix, vente, manquants }
  })
}

export default function StorageView({ items, onOpen, onAdd }: {
  items: SealedItem[]
  onOpen: (i: SealedItem) => void
  onAdd: () => void
}) {
  const bays = useMemo(() => buildBays(items), [items])
  const totalMarche = bays.reduce((s, b) => s + b.marche, 0)
  const [selCode, setSelCode] = useState<string | null>(null)
  const sel = bays.find((b) => b.code === selCode) ?? [...bays].sort((a, b) => b.marche - a.marche)[0]
  // Le plus précieux = prix marché unitaire le plus élevé (la liste, elle, est triée par valeur totale).
  const top = [...sel.items].sort((a, b) => (b.prixMarche ?? -1) - (a.prixMarche ?? -1))[0]

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap gap-5">
        {/* Étagère (illustration provisoire) */}
        <section aria-label="Étagère" className="relative min-w-0 flex-[999_1_620px] overflow-hidden rounded-[24px] bg-[linear-gradient(180deg,#c9ccd3_0%,#e4e5e9_18%,#d4d6dc_62%,#b9bcc4_63%,#e7e8ec_100%)] px-4 pt-6 pb-14 sm:px-6">
          <span className="absolute bottom-4 left-4 z-10 rounded-full bg-[#141826]/75 px-2.5 py-1.5 text-[11px] font-semibold text-white">
            Illustration provisoire · ta photo la remplacera
          </span>
          <div className="relative grid grid-cols-2 border-x-[14px] border-[#233a66] bg-[linear-gradient(180deg,rgba(60,70,90,.18),rgba(60,70,90,.32))] shadow-[0_30px_40px_-20px_rgba(0,0,0,.35)] sm:grid-cols-4">
            {[...bays, null].map((b, k) => {
              if (!b) {
                return (
                  <div key="libre" className="flex min-h-[172px] flex-col border-r-[10px] border-b-[12px] border-r-[#233a66] border-b-[#f07b22] p-2.5">
                    <span className="m-auto grid w-full flex-1 place-items-center rounded-2xl border-2 border-dashed border-[#ffffff]/85 bg-[#ffffff]/35 text-xs font-semibold text-[#141826]">Emplacement libre</span>
                  </div>
                )
              }
              const on = b.code === sel.code
              const imgs = b.items.filter((i) => imageSrc(i.image)).slice(0, 2)
              return (
                <button
                  key={b.code}
                  type="button"
                  onClick={() => setSelCode(b.code)}
                  aria-pressed={on}
                  aria-label={`Emplacement ${b.code}, ${b.label}, ${b.items.length} fiches`}
                  className={`group relative flex min-h-[172px] flex-col justify-between border-r-[10px] border-b-[12px] border-r-[#233a66] border-b-[#f07b22] px-2.5 pt-2.5 text-left shadow-[inset_0_-2px_0_rgba(0,0,0,.25)] transition-colors ${
                    on ? 'bg-[linear-gradient(180deg,rgba(120,130,250,.45),rgba(255,179,138,.35))]' : 'hover:bg-[#ffffff]/25'
                  } ${k % 4 === 3 ? 'sm:border-r-0' : ''} ${k % 2 === 1 ? 'max-sm:border-r-0' : ''}`}
                >
                  <span className={`w-fit max-w-full rounded-xl bg-[#ffffff]/95 px-2.5 text-[#141826] py-2 shadow-[0_4px_14px_rgba(0,0,0,.18)] transition ${on ? 'ring-2 ring-accent' : 'group-hover:ring-2 group-hover:ring-accent/50'}`}>
                    <span className="flex items-center gap-1.5">
                      <strong className="text-sm">{b.code}</strong>
                      <span aria-hidden className={`size-2 rounded-full ${b.manquants ? 'bg-warning' : b.vente ? 'bg-accent' : b.items.length ? 'bg-[#1fa463]' : 'bg-text-3'}`} />
                    </span>
                    <span className="block truncate text-[11px] text-muted">{b.label}</span>
                    <span className="block text-[11px] font-bold tabular-nums">
                      {b.items.length ? `${b.unites} u · ${b.manquants && !b.marche ? 'prix manquant' : euro(Math.round(b.marche))}` : 'Vide'}
                    </span>
                  </span>
                  <span className="mt-2 flex h-[78px] items-end justify-center gap-0.5">
                    {imgs.map((i) => (
                      <img key={i.id} src={imageSrc(i.image)!} alt="" loading="lazy" className="h-[78px] max-w-[48%] object-contain drop-shadow-[0_6px_6px_rgba(0,0,0,.3)]" />
                    ))}
                    {!imgs.length && b.items.length > 0 && <span aria-hidden className="h-14 w-16 rounded-md bg-[linear-gradient(135deg,#d9b48a,#b98a5a)] shadow-[0_6px_8px_rgba(0,0,0,.25)]" />}
                  </span>
                </button>
              )
            })}
          </div>
        </section>

        {/* Infos de l'emplacement */}
        <aside aria-label="Emplacement sélectionné" className="glass flex min-w-0 flex-[1_1_300px] flex-col gap-3.5 p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-medium text-text-2">Emplacement {sel.code}</p>
              <h2 className="mt-1 text-[22px] font-semibold tracking-tight">{sel.label}</h2>
            </div>
            {sel.vente > 0 && <span className="rounded-full bg-accent-soft px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap text-accent">{sel.vente} à vendre</span>}
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <Stat label="Fiches · unités" value={`${sel.items.length} · ${sel.unites}`} />
            <Stat label="Investi" value={euro(sel.investi)} />
            <Stat label="Valeur marché" value={sel.marche || !sel.manquants ? euro(sel.marche) : 'Manquant'} accent />
            <Stat label="Plus-value" value={sel.marche ? signedEuro(sel.plusValue) : '—'} tone={sel.plusValue} />
          </div>
          {sel.manquants > 0 && <p className="text-xs text-warning">Prix marché manquants ({sel.manquants})</p>}
          <div className="glass-sub p-3">
            <p className="text-[11px] font-medium text-text-2">Part de la valeur des scellés affichés</p>
            <div aria-hidden className="mt-2.5 h-2 overflow-hidden rounded-full bg-accent-soft">
              <div className="h-full rounded-full bg-[linear-gradient(90deg,#3a49f0,#8790f6)]" style={{ width: `${totalMarche ? (sel.marche / totalMarche) * 100 : 0}%` }} />
            </div>
            <p className="mt-2 text-xs font-semibold tabular-nums">
              {totalMarche ? Math.round((sel.marche / totalMarche) * 100) : 0} % de {euro(Math.round(totalMarche))}
            </p>
          </div>
          {top && (
            <button type="button" onClick={() => onOpen(top)} className="glass-sub flex items-center gap-2.5 p-3 text-left ring-accent/30 transition hover:bg-accent-soft hover:ring-1">
              <ItemImage image={top.image} className="size-11 shrink-0 rounded-[10px]" />
              <span className="min-w-0 flex-1">
                <span className="block text-[11px] font-medium text-text-2">Le plus précieux</span>
                <strong className="block truncate text-[13px]">{top.nom}</strong>
                <span className="text-xs text-text-2 tabular-nums">{top.prixMarche == null ? 'Prix manquant' : `${euro(top.prixMarche)} l’unité`}</span>
              </span>
            </button>
          )}
          <div className="flex-1" />
          <button type="button" onClick={onAdd} className="btn-primary h-11 text-[13px] transition hover:brightness-110">+ Ajouter un scellé</button>
        </aside>
      </div>

      {/* Produits de l'emplacement */}
      <section aria-label={`Produits de ${sel.label}`} className="glass p-5">
        <h2 className="text-sm font-semibold">
          {sel.code} · {sel.label} <span className="font-medium text-text-2">· {sel.items.length} produit{sel.items.length > 1 ? 's' : ''}</span>
        </h2>
        {sel.items.length === 0 ? (
          <p className="mt-4 text-sm text-text-2">Aucun produit dans cet emplacement (avec les filtres actuels).</p>
        ) : (
          <ul className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-3.5">
            {sel.items.map((i) => {
              const pl = itemPL(i.prixAchat, i.prixMarche)
              return (
                <li key={i.id}>
                  <button
                    type="button"
                    onClick={() => onOpen(i)}
                    className="glass-sub flex h-full w-full flex-col overflow-hidden text-left transition duration-200 hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-[0_18px_40px_rgba(47,62,232,.14)]"
                  >
                    <span className="relative grid h-[130px] place-items-center bg-[#ffffff]">
                      <ItemImage image={i.image} className="h-[112px] w-[86%]" />
                      <span className="absolute top-2 left-2 rounded-full bg-[#141826]/75 px-2 py-0.5 text-[11px] font-semibold text-white tabular-nums">×{i.stock}</span>
                      {i.revente && i.qteRevente > 0 && (
                        <span className="absolute top-2 right-2 rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-white tabular-nums">À vendre ×{i.qteRevente}</span>
                      )}
                    </span>
                    <span className="flex flex-1 flex-col gap-2 p-3">
                      <span className="min-h-[34px] text-[13px] leading-snug font-semibold">{i.nom}</span>
                      <span className="text-[11px] text-text-2">
                        {i.langue} · ajouté le {new Date(i.dateAjout + 'T12:00:00').toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })}
                      </span>
                      <span className="grid grid-cols-2 gap-1.5">
                        <span><span className="block text-[11px] text-text-2">Achat</span><strong className="text-[13px] tabular-nums">{euro(i.prixAchat)}</strong></span>
                        <span><span className="block text-[11px] text-text-2">Marché</span><strong className={`text-[13px] tabular-nums ${i.prixMarche == null ? 'text-warning' : 'text-accent'}`}>{i.prixMarche == null ? 'Manquant' : euro(i.prixMarche)}</strong></span>
                      </span>
                      {pl && (
                        <span className={`text-xs font-semibold tabular-nums ${pl.diff > 0 ? 'text-positive' : pl.diff < 0 ? 'text-negative' : 'text-text-2'}`}>
                          {signedEuro(pl.diff)} {pl.pct != null && <span className="font-medium">{pct(pl.pct)}</span>} <span className="font-normal text-text-2">/ unité</span>
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}

function Stat({ label, value, accent, tone }: { label: string; value: string; accent?: boolean; tone?: number }) {
  const color = accent ? 'text-accent' : tone == null || tone === 0 ? '' : tone > 0 ? 'text-positive' : 'text-negative'
  return (
    <div className="glass-sub p-3">
      <p className="text-[11px] font-medium text-text-2">{label}</p>
      <p className={`mt-1.5 text-lg font-semibold tabular-nums ${color}`}>{value}</p>
    </div>
  )
}
