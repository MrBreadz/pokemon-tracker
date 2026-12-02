import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { euro, itemPL, pct, signedEuro } from '../../lib/calc'
import { imageSrc } from '../../lib/images'
import type { GradedItem } from '../../lib/types'

const DELAY = 7000

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/**
 * Slider automatique des cartes gradées.
 * Cartes « vedette » (★ dans la page Gradées) ; à défaut, les 6 plus chères avec photo.
 */
export default function GradedSlider({ graded }: { graded: GradedItem[] }) {
  const { cards, featured } = useMemo(() => {
    const withImg = graded.filter((g) => imageSrc(g.image))
    const fav = withImg.filter((g) => g.vedette)
    const list = fav.length
      ? fav
      : [...withImg].sort((a, b) => (b.prixMarche ?? -1) - (a.prixMarche ?? -1)).slice(0, 6)
    return { cards: [...list].sort((a, b) => (b.prixMarche ?? -1) - (a.prixMarche ?? -1)), featured: fav.length > 0 }
  }, [graded])

  const [i, setI] = useState(0)
  const [playing, setPlaying] = useState(() => !prefersReducedMotion())
  const [hover, setHover] = useState(false)
  const n = cards.length
  const idx = n ? i % n : 0

  useEffect(() => {
    if (!playing || hover || n < 2) return
    const t = window.setInterval(() => {
      if (document.visibilityState === 'visible') setI((v) => (v + 1) % n)
    }, DELAY)
    return () => window.clearInterval(t)
  }, [playing, hover, n])

  if (!n) {
    return (
      <section className="glass grid min-h-[420px] place-items-center p-8 text-center">
        <div>
          <p className="font-semibold">Aucune carte gradée avec photo</p>
          <p className="mt-1 text-sm text-text-2">Ajoute des photos dans la page Gradées pour les voir défiler ici.</p>
          <Link to="/gradees" className="btn-primary mt-4 h-10 px-4 text-sm">Ouvrir les gradées</Link>
        </div>
      </section>
    )
  }

  const cur = cards[idx]
  const pl = itemPL(cur.prixAchat, cur.prixMarche)

  return (
    <section
      aria-roledescription="carrousel"
      aria-label="Cartes gradées mises en avant"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={() => setHover(true)}
      onBlur={() => setHover(false)}
      className="flex flex-col gap-4"
    >
      <div className="relative h-[460px] [perspective:1400px] md:h-[600px]">
        <div aria-hidden className="absolute top-[20%] left-[15%] h-[60%] w-[70%] rounded-full bg-[radial-gradient(closest-side,rgba(255,150,110,.35),rgba(150,140,255,.25),rgba(255,255,255,0))] blur-[30px]" />
        {cards.map((c, k) => (
          <img
            key={c.id}
            src={imageSrc(c.image, 'full')!}
            alt={k === idx ? c.nom : ''}
            aria-hidden={k !== idx}
            loading={Math.abs(k - idx) <= 1 ? 'eager' : 'lazy'}
            className="absolute top-[46%] left-1/2 w-[230px] rounded-[14px] shadow-[-30px_50px_70px_-30px_rgba(40,25,70,.45)] transition-[opacity,transform] duration-700 ease-out md:w-[300px]"
            style={{
              opacity: k === idx ? 1 : 0,
              transform:
                k === idx
                  ? 'translate(-50%, -50%) rotateY(14deg) rotateX(4deg) rotateZ(-2deg)'
                  : 'translate(-50%, -50%) scale(.85) rotateY(30deg)',
            }}
          />
        ))}

        {/* Valeur marché de la carte affichée */}
        <div className="glass glass-strong absolute top-[60%] right-0 hidden w-[172px] rounded-2xl p-2.5 md:block" aria-live="polite">
          <div className="flex items-center gap-1.5">
            <span className="grid size-[22px] place-items-center rounded-full bg-accent-soft">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" className="text-accent" aria-hidden>
                <path d="M4 17 9 11l4 4 7-8" />
              </svg>
            </span>
            <p className="text-xs font-semibold">Valeur marché</p>
          </div>
          <div className="glass-sub mt-2 px-2.5 py-2">
            <div className="flex items-center justify-between text-[11px] text-text-2">
              <span className="tabular-nums">Achat {euro(cur.prixAchat)}</span>
              {pl?.pct != null && (
                <span className={`rounded-full px-2 py-0.5 font-semibold tabular-nums ${pl.diff >= 0 ? 'bg-positive-soft text-positive' : 'bg-negative/10 text-negative'}`}>
                  {pct(pl.pct)}
                </span>
              )}
            </div>
            {cur.prixMarche == null ? (
              <p className="mt-1.5 text-sm font-semibold text-warning">Prix manquant</p>
            ) : (
              <>
                <p className="mt-1.5 text-[19px] font-semibold tabular-nums">{euro(cur.prixMarche)}</p>
                {pl && <p className={`text-xs font-semibold tabular-nums ${pl.diff >= 0 ? 'text-positive' : 'text-negative'}`}>{signedEuro(pl.diff)}</p>}
              </>
            )}
          </div>
        </div>

        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-[17px] font-semibold">{cur.nom}</p>
            <p className="mt-1 text-xs text-text-2">
              {cur.gradeur}
              {cur.note ? ` ${cur.note}` : ''} · {cur.langue}
              {cur.numero ? ` · Certif. ${cur.numero}` : ''}
            </p>
            {/* Sur mobile, le prix passe sous le nom (la bulle masquerait la carte) */}
            <p className="mt-1 text-sm font-semibold tabular-nums md:hidden">
              {cur.prixMarche == null ? <span className="text-warning">Prix manquant</span> : euro(cur.prixMarche)}
              {pl && <span className={`ml-2 text-xs ${pl.diff >= 0 ? 'text-positive' : 'text-negative'}`}>{signedEuro(pl.diff)}{pl.pct != null ? ` · ${pct(pl.pct)}` : ''}</span>}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button type="button" onClick={() => setI((idx - 1 + n) % n)} aria-label="Carte précédente" className="grid size-9 place-items-center rounded-full border border-edge bg-tile/85 transition-colors hover:border-accent/40 hover:bg-accent-soft hover:text-accent">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden><path d="m15 6-6 6 6 6" /></svg>
            </button>
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              aria-label={playing ? 'Mettre en pause le défilement' : 'Relancer le défilement'}
              className="grid size-9 place-items-center rounded-full bg-text text-bg transition-colors hover:bg-accent hover:text-white"
            >
              {playing ? (
                <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden><rect x="5" y="4" width="5" height="16" rx="1" /><rect x="14" y="4" width="5" height="16" rx="1" /></svg>
              ) : (
                <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M7 4v16l13-8z" /></svg>
              )}
            </button>
            <button type="button" onClick={() => setI((idx + 1) % n)} aria-label="Carte suivante" className="grid size-9 place-items-center rounded-full border border-edge bg-tile/85 transition-colors hover:border-accent/40 hover:bg-accent-soft hover:text-accent">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden><path d="m9 6 6 6-6 6" /></svg>
            </button>
          </div>
        </div>
      </div>

      {/* Vignettes */}
      <div role="group" aria-label="Choisir une carte" className="flex gap-2.5 overflow-x-auto pb-1">
        {cards.map((c, k) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setI(k)}
            aria-label={c.nom}
            aria-pressed={k === idx}
            className={`relative grid h-[84px] max-w-[110px] min-w-[64px] flex-1 place-items-center overflow-hidden rounded-2xl bg-tile/75 ${k === idx ? 'border-[1.5px] border-accent' : 'border border-edge transition-colors hover:border-accent/50 hover:bg-accent-soft'}`}
          >
            <img src={imageSrc(c.image)!} alt="" loading="lazy" className="h-[66px] rounded-[3px]" />
            {k === idx && playing && !hover && n > 1 && (
              <span key={idx} aria-hidden className="absolute bottom-0 left-0 h-[3px] bg-accent" style={{ animation: `pt-progress ${DELAY}ms linear forwards` }} />
            )}
          </button>
        ))}
      </div>
      <p className="-mt-1 text-xs text-text-2">
        {featured ? 'Cartes mises en avant (★)' : 'Les plus chères · coche ★ « Mettre en avant » dans une fiche gradée pour choisir'}
      </p>
      <style>{'@keyframes pt-progress{from{width:0}to{width:100%}}'}</style>
    </section>
  )
}
