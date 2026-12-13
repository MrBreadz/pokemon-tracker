import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useAuth } from '../lib/auth'
import { useCollections } from '../lib/data/collections'
import { useHistory } from '../lib/history'
import { byCategory, byGradeur, byLanguage, collectionTotals, euro, pct, recentItems, reventeStats, signedEuro, topItems } from '../lib/calc'
import ItemImage from '../components/ui/ItemImage'
import GradedSlider from './dashboard/GradedSlider'
import { CategoryBars, Donut, EvolutionChart } from './dashboard/charts'

const hello = () => {
  const h = new Date().getHours()
  return h >= 18 || h < 5 ? 'Bonsoir' : 'Bonjour'
}

function Icon({ d }: { d: string }) {
  return (
    <span className="grid size-8 shrink-0 place-items-center rounded-[10px] bg-accent-soft" aria-hidden>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="text-accent"><path d={d} /></svg>
    </span>
  )
}

export default function DashboardPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { sealed, graded, loading } = useCollections()
  const history = useHistory(user!.uid)
  const [addOpen, setAddOpen] = useState(false)

  const t = useMemo(() => collectionTotals(sealed, graded), [sealed, graded])
  const rev = useMemo(() => reventeStats(sealed), [sealed])
  const cats = useMemo(() => byCategory(sealed, graded), [sealed, graded])
  const langs = useMemo(() => byLanguage(sealed, graded), [sealed, graded])
  const gradeurs = useMemo(() => byGradeur(graded), [graded])
  const top = useMemo(() => topItems(sealed, graded, 10), [sealed, graded])
  const recent = useMemo(() => recentItems(sealed, graded, 6), [sealed, graded])

  const firstName = user?.displayName?.split(' ')[0] ?? ''
  const langTotal = langs.reduce((s, x) => s + x.value, 0)
  const investedShare = t.marche > 0 ? Math.min(t.investi / t.marche, 1) : 0
  const open = (kind: 'sealed' | 'graded', id: string) => navigate(`/${kind === 'sealed' ? 'scelles' : 'gradees'}?ouvrir=${id}`)
  const dateLabel = new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })

  if (loading) return <p className="py-20 text-center text-sm text-text-3" role="status">Chargement…</p>

  return (
    <div>
      {/* Titre */}
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[260px] flex-1">
          <h1 className="text-[28px] font-semibold tracking-tight md:text-[30px]">{hello()} {firstName}</h1>
          <p className="mt-1.5 text-sm text-text-2">
            Ta collection vaut <strong className="text-text tabular-nums">{euro(t.marche)}</strong>
            {' · '}{t.sealedUnits} scellés · {t.graded} cartes gradées
            {rev.qte > 0 && <> · {rev.qte} items à vendre</>}
          </p>
        </div>
        <span className="hidden h-10 items-center gap-1.5 rounded-full border border-edge bg-tile/80 px-3.5 text-[13px] font-semibold text-muted sm:inline-flex">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4m8-4v4" /></svg>
          {dateLabel}
        </span>
        <div className="relative">
          <button type="button" aria-expanded={addOpen} aria-haspopup="menu" onClick={() => setAddOpen((o) => !o)} className="btn-primary h-11 pr-1.5 pl-[18px] text-[13px] transition hover:brightness-110 hover:shadow-[0_8px_20px_rgba(47,62,232,.3)]">
            Ajouter un item
            <span aria-hidden className="grid size-8 place-items-center rounded-full bg-[#ffffff]">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#2532c9" strokeWidth="2.4"><path d="M12 5v14M5 12h14" /></svg>
            </span>
          </button>
          {addOpen && (
            <div role="menu" className="glass absolute right-0 z-20 mt-2 flex w-48 flex-col p-1.5">
              <Link role="menuitem" to="/scelles?ajouter=1" className="rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-accent-soft hover:text-accent">Un scellé</Link>
              <Link role="menuitem" to="/gradees?ajouter=1" className="rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-accent-soft hover:text-accent">Une carte gradée</Link>
            </div>
          )}
        </div>
      </div>

      <div className="mt-6 flex flex-wrap gap-6">
        {/* Gauche : slider + derniers ajouts */}
        <div className="flex min-w-0 flex-[1_1_380px] flex-col gap-6">
          <GradedSlider graded={graded} />
          <section className="glass flex-1 p-[18px]" aria-label="Derniers ajouts">
            <div className="flex items-center gap-2.5">
              <Icon d="M12 8v4l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0" />
              <h2 className="text-sm font-semibold">Derniers ajouts</h2>
            </div>
            <ul className="mt-3 flex flex-col">
              {recent.map((r) => (
                <li key={r.kind + r.id}>
                  <button type="button" onClick={() => open(r.kind, r.id)} className="flex w-full items-center gap-3 rounded-xl px-1.5 py-2 text-left transition-colors hover:bg-accent-soft">
                    <ItemImage image={r.image} className="size-9 shrink-0 rounded-lg" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold">{r.nom}</span>
                      <span className="text-[11px] text-text-2">{r.detail}</span>
                    </span>
                    <span className="text-xs text-text-2 tabular-nums">{new Date(r.date + 'T12:00:00').toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* Droite : stats */}
        <div className="flex min-w-0 flex-[1.45_1_540px] flex-col gap-5">
          <section className="glass p-[18px]" aria-label="Analyse de la collection">
            <div className="flex items-center gap-2.5">
              <Icon d="M5 20V10m7 10V4m7 16v-7" />
              <h2 className="flex-1 text-sm font-semibold">Analyse de la collection</h2>
              <span className="rounded-full bg-tile/85 px-3 py-1.5 text-xs font-semibold text-muted">Temps réel</span>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="glass-sub p-3.5">
                <p className="text-[13px] font-semibold">Valeur marché</p>
                <div className="mt-3 flex items-center justify-between text-[11px] text-text-2">
                  <span>Investi</span>
                  <span className="rounded-full bg-text/[0.06] px-2 py-0.5 font-semibold tabular-nums">{euro(t.investi)}</span>
                </div>
                <p className="mt-2 text-[26px] font-semibold tracking-tight text-accent tabular-nums">{euro(t.marche)}</p>
                <div aria-hidden className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-accent-soft">
                  <span className="block h-full rounded-full bg-[#8790f6]" style={{ width: `${investedShare * 100}%` }} />
                </div>
                <p className="mt-1.5 text-[11px] text-text-2 tabular-nums">
                  {t.manquants > 0 ? <span className="text-warning">Prix marché manquants ({t.manquants})</span> : `Investi = ${Math.round(investedShare * 100)} % de la valeur`}
                </p>
              </div>
              <div className="glass-sub p-3.5">
                <p className="text-[13px] font-semibold">Plus-value latente</p>
                <p className="mt-3 text-[11px] text-text-2">{t.manquants > 0 ? `Hors ${t.manquants} prix manquant${t.manquants > 1 ? 's' : ''}` : 'Sur toute la collection'}</p>
                <p className={`mt-2 text-[26px] font-semibold tracking-tight tabular-nums ${t.plusValue >= 0 ? 'text-positive' : 'text-negative'}`}>{signedEuro(t.plusValue)}</p>
                <p className={`mt-0.5 text-xs font-semibold tabular-nums ${t.plusValue >= 0 ? 'text-positive' : 'text-negative'}`}>{t.plusValuePct == null ? '—' : pct(t.plusValuePct)}</p>
              </div>
              <div className="glass-sub p-3.5">
                <p className="text-[13px] font-semibold">Valeur à la revente</p>
                <p className="mt-3 text-[11px] text-text-2 tabular-nums">{rev.qte} items · capital {euro(rev.capital)}</p>
                <p className="mt-2 text-[26px] font-semibold tracking-tight tabular-nums">{euro(rev.valeur)}</p>
                <p className="mt-0.5 text-xs tabular-nums">
                  <span className="text-text-2">Bénéfice </span>
                  <span className={`font-semibold ${rev.benefice >= 0 ? 'text-positive' : 'text-negative'}`}>
                    {signedEuro(rev.benefice)}{rev.beneficePct == null ? '' : ` · ${pct(rev.beneficePct)}`}
                  </span>
                </p>
              </div>
            </div>
          </section>

          <EvolutionChart points={history ?? []} />

          <div className="flex flex-1 flex-wrap gap-5">
            <section className="glass min-w-0 flex-[1_1_280px] p-[18px]" aria-label="Les plus précieux">
              <div className="flex items-center gap-2.5">
                <Icon d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" />
                <h2 className="flex-1 text-sm font-semibold">Les plus précieux</h2>
                <span className="rounded-full bg-accent-soft px-2.5 py-1 text-[11px] font-semibold text-accent">Top 10</span>
              </div>
              <ol className="mt-3.5 flex flex-col gap-2">
                {top.map((it, k) => (
                  <li key={it.kind + it.id}>
                    <button type="button" onClick={() => open(it.kind, it.id)} className="flex w-full items-center gap-2.5 rounded-full bg-tile/85 py-1.5 pr-3.5 pl-2.5 text-left ring-accent/30 transition hover:bg-accent-soft hover:ring-1">
                      <span className="w-4 shrink-0 text-center text-[11px] font-semibold text-text-3 tabular-nums">{k + 1}</span>
                      <ItemImage image={it.image} className="size-9 shrink-0 rounded-full" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-semibold">{it.nom}</span>
                        <span className="block truncate text-[11px] text-text-2">{it.detail}</span>
                      </span>
                      <span className="text-[13px] font-semibold tabular-nums">{euro(it.prix)}</span>
                    </button>
                  </li>
                ))}
              </ol>
              <p className="mt-2.5 text-[11px] text-text-3">Prix marché à l’unité</p>
            </section>

            <div className="flex min-w-0 flex-[1_1_280px] flex-col gap-5">
              <CategoryBars slices={cats} />
              <div className="grid flex-1 grid-cols-2 gap-5">
                <Donut
                  title="Par langue"
                  slices={langs}
                  unit="euro"
                  center={{ value: langTotal && langs[0] ? `${Math.round((langs[0].value / langTotal) * 100)} %` : '—', label: langs[0]?.label ?? '' }}
                />
                <Donut title="Gradeurs" slices={gradeurs} unit="count" center={{ value: String(graded.length), label: 'cartes' }} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
