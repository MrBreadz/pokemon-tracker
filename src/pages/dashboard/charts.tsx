import { useMemo, useState } from 'react'
import { euro, euroCompact, type Slice } from '../../lib/calc'
import type { Snapshot } from '../../lib/history'

// ---------------------------------------------------------------------------
// Courbe d'évolution (valeur marché + investi), un point par jour
// ---------------------------------------------------------------------------

type Period = '1M' | '6M' | '1Y' | 'ALL'
const PERIODS: [Period, string][] = [['1M', '1 M'], ['6M', '6 M'], ['1Y', '1 an'], ['ALL', 'Tout']]
const DAY = 86400000
const dateMs = (d: string) => new Date(d + 'T12:00:00').getTime()
const fmtDay = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })
const fmtDayYear = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })

export function EvolutionChart({ points }: { points: Snapshot[] }) {
  const [period, setPeriod] = useState<Period>('6M')
  const [hover, setHover] = useState<number | null>(null)

  const data = useMemo(() => {
    if (period === 'ALL' || !points.length) return points
    const last = dateMs(points[points.length - 1].date)
    const from = last - (period === '1M' ? 31 : period === '6M' ? 183 : 366) * DAY
    return points.filter((p) => dateMs(p.date) >= from)
  }, [points, period])

  const W = 600
  const H = 150
  const scale = useMemo(() => {
    if (!data.length) return null
    const vals = data.flatMap((p) => [p.marche, p.investi])
    const min = Math.min(...vals)
    const max = Math.max(...vals)
    // Graduations « rondes » (1, 2, 2,5 ou 5 × 10^n) pour l'axe des montants
    const raw = Math.max((max - min) / 4, max * 0.02, 1)
    const mag = 10 ** Math.floor(Math.log10(raw))
    const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!
    const lo = Math.max(0, Math.floor((min - step * 0.15) / step) * step)
    const hi = Math.ceil((max + step * 0.15) / step) * step
    const ticks: number[] = []
    for (let v = lo; v <= hi + step / 2; v += step) ticks.push(v)
    const t0 = dateMs(data[0].date)
    const t1 = dateMs(data[data.length - 1].date)
    const x = (d: string) => (t1 === t0 ? W : ((dateMs(d) - t0) / (t1 - t0)) * W)
    const y = (v: number) => H - ((v - lo) / (hi - lo)) * H
    return { x, y, ticks }
  }, [data])

  const line = (key: 'marche' | 'investi') =>
    scale ? data.map((p, k) => `${k ? 'L' : 'M'}${scale.x(p.date).toFixed(1)} ${scale.y(p[key]).toFixed(1)}`).join(' ') : ''

  const h = hover != null ? data[hover] : data[data.length - 1]
  // Premier vrai relevé, si la période affichée contient des points de démonstration
  const demoUntil = data.some((p) => p.demo) ? data.find((p) => !p.demo)?.date : undefined

  return (
    <section className="glass p-[18px]" aria-label="Évolution de la valeur">
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="grid size-8 place-items-center rounded-[10px] bg-accent-soft" aria-hidden>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="text-accent"><path d="M3 17 9 11l4 4 8-8" /><path d="M15 7h6v6" /></svg>
        </span>
        <h2 className="flex-1 text-sm font-semibold">Évolution de la valeur</h2>
        <span className="flex items-center gap-1.5 text-xs text-text-2"><span className="size-2.5 rounded-full bg-accent" />Marché</span>
        <span className="flex items-center gap-1.5 text-xs text-text-2"><span className="size-2.5 rounded-full bg-[#b4b9f5]" />Investi</span>
        <div role="group" aria-label="Période" className="flex gap-0.5 rounded-full bg-text/[0.06] p-[3px]">
          {PERIODS.map(([p, label]) => (
            <button
              key={p}
              type="button"
              aria-pressed={period === p}
              onClick={() => setPeriod(p)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${period === p ? 'bg-pill text-text shadow-[0_1px_2px_rgba(0,0,0,.1)]' : 'text-muted hover:bg-tile/70 hover:text-accent'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-3.5 flex gap-2">
      <div className={`relative h-[150px] min-w-0 flex-1 rounded-[14px] ${data.length > 1 ? '' : 'bg-[repeating-linear-gradient(to_top,var(--grid-line)_0_1px,transparent_1px_37px)]'}`}>
        {scale && data.length > 1 && (
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" aria-hidden>
            {scale.ticks.map((t) => (
              <line key={t} x1="0" x2={W} y1={scale.y(t)} y2={scale.y(t)} stroke="var(--grid-line)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
            ))}
            <defs>
              <linearGradient id="evo-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#2f3ee8" stopOpacity=".18" />
                <stop offset="1" stopColor="#2f3ee8" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d={`${line('marche')} L${W} ${H} L0 ${H} Z`} fill="url(#evo-fill)" />
            <path d={line('investi')} fill="none" stroke="#b4b9f5" strokeWidth="2" vectorEffect="non-scaling-stroke" />
            <path d={line('marche')} fill="none" stroke="#2f3ee8" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
          </svg>
        )}
        {scale && h && (
          <>
            <span aria-hidden className="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent shadow-[0_0_0_6px_rgba(47,62,232,.15)]" style={{ left: `${(scale.x(h.date) / W) * 100}%`, top: `${(scale.y(h.marche) / H) * 100}%` }} />
            <span aria-hidden className="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#b4b9f5] shadow-[0_0_0_6px_rgba(180,185,245,.25)]" style={{ left: `${(scale.x(h.date) / W) * 100}%`, top: `${(scale.y(h.investi) / H) * 100}%` }} />
            <div className="glass pointer-events-none absolute top-1 rounded-[10px] px-2.5 py-1.5" style={scale.x(h.date) / W > 0.6 ? { right: `${100 - (scale.x(h.date) / W) * 100 + 3}%` } : { left: `${(scale.x(h.date) / W) * 100 + 3}%` }}>
              <p className="text-xs font-semibold whitespace-nowrap tabular-nums">
                {fmtDayYear(h.date)}{h.demo ? ' (démo)' : ''} · <span className="text-accent">{euro(h.marche)}</span> · <span className="text-text-2">{euro(h.investi)}</span>
              </p>
            </div>
          </>
        )}
        {data.length > 1 && (
          <div
            className="absolute inset-0"
            onMouseMove={(e) => {
              const r = e.currentTarget.getBoundingClientRect()
              const xw = ((e.clientX - r.left) / r.width) * W
              let best = 0
              data.forEach((p, k) => {
                if (Math.abs(scale!.x(p.date) - xw) < Math.abs(scale!.x(data[best].date) - xw)) best = k
              })
              setHover(best)
            }}
            onMouseLeave={() => setHover(null)}
          />
        )}
        {data.length <= 1 && (
          <p className="absolute bottom-2.5 left-3.5 text-xs text-text-2">
            {data.length ? `Premier relevé le ${fmtDay(data[0].date)} : la courbe se remplit jour après jour.` : 'Aucun relevé pour l’instant.'}
          </p>
        )}
      </div>
      {/* Axe des montants, à droite */}
      {scale && data.length > 1 && (
        <div className="relative h-[150px] w-12 shrink-0" aria-hidden>
          {scale.ticks.map((t) => (
            <span key={t} className="absolute right-0 -translate-y-1/2 text-[10px] whitespace-nowrap text-text-3 tabular-nums" style={{ top: `${(scale.y(t) / H) * 100}%` }}>
              {euroCompact(t)}
            </span>
          ))}
        </div>
      )}
      </div>
      {data.length > 1 && (
        <div className="mt-1.5 mr-14 flex justify-between gap-3 text-[11px] text-text-3">
          <span>{fmtDayYear(data[0].date)}</span>
          {demoUntil && <span className="text-warning">Avant le {fmtDayYear(demoUntil)} : données de démonstration</span>}
          <span>{fmtDayYear(data[data.length - 1].date)}</span>
        </div>
      )}
    </section>
  )
}

// ---------------------------------------------------------------------------
// Camembert creux
// ---------------------------------------------------------------------------

const DONUT_COLORS = ['#2f3ee8', '#ff9c6e', '#3fb98a', '#8790f6', '#d3d6fa']

export function Donut({ title, slices, unit, center }: {
  title: string
  slices: Slice[]
  unit: 'euro' | 'count'
  center: { value: string; label: string }
}) {
  const total = slices.reduce((s, x) => s + x.value, 0)
  const C = 2 * Math.PI * 40
  const gap = slices.length > 1 ? 1.5 : 0
  let acc = 0
  const fmt = (v: number) => (unit === 'euro' ? euro(v) : String(v))
  const desc = slices.map((s) => `${s.label} ${total ? Math.round((s.value / total) * 100) : 0} %`).join(', ')
  return (
    <section className="glass p-4" aria-label={title}>
      <h2 className="text-[13px] font-semibold">{title}</h2>
      <div className="relative mx-auto mt-3 size-[116px]">
        <svg viewBox="0 0 100 100" className="size-full" role="img" aria-label={desc || 'Aucune donnée'}>
          <g transform="rotate(-90 50 50)" fill="none" strokeWidth="13">
            <circle cx="50" cy="50" r="40" style={{ stroke: 'var(--accent-soft)' }} />
            {total > 0 &&
              slices.map((s, k) => {
                const len = (s.value / total) * C
                const el = (
                  <circle
                    key={s.label}
                    cx="50"
                    cy="50"
                    r="40"
                    stroke={DONUT_COLORS[k % DONUT_COLORS.length]}
                    strokeDasharray={`${Math.max(len - gap, 0.8)} ${C}`}
                    strokeDashoffset={-acc}
                  />
                )
                acc += len
                return el
              })}
          </g>
        </svg>
        <div className="absolute inset-0 grid place-items-center text-center">
          <span>
            <strong className="block text-[17px] tabular-nums">{center.value}</strong>
            <span className="text-[10px] text-text-2">{center.label}</span>
          </span>
        </div>
      </div>
      <ul className="mt-3 flex flex-col gap-1 text-[11px]">
        {slices.map((s, k) => (
          <li key={s.label} className="flex items-center gap-1.5">
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: DONUT_COLORS[k % DONUT_COLORS.length] }} />
            <span className="flex-1 truncate">{s.label}</span>
            <strong className="tabular-nums">{fmt(s.value)}</strong>
          </li>
        ))}
      </ul>
    </section>
  )
}

// ---------------------------------------------------------------------------
// Barres verticales fines par catégorie
// ---------------------------------------------------------------------------

const BAR_COLORS = ['#2f3ee8', '#5b67f2', '#8790f6', '#b4b9f5', '#b4b9f5', '#d3d6fa', '#d3d6fa']
const SHORT: Record<string, string> = {
  'Coffret Ultra Premium': 'UPC',
  'Cartes gradées': 'Gradées',
  'Produit dérivé': 'Dérivés',
}

export function CategoryBars({ slices }: { slices: Slice[] }) {
  const max = Math.max(1, ...slices.map((s) => s.value))
  return (
    <section className="glass p-[18px]" aria-label="Valeur marché par catégorie">
      <div className="flex items-center gap-2.5">
        <span className="grid size-8 place-items-center rounded-[10px] bg-accent-soft" aria-hidden>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="text-accent"><path d="M5 20V10m7 10V4m7 16v-7" /></svg>
        </span>
        <h2 className="flex-1 text-sm font-semibold">Par catégorie</h2>
        <span className="rounded-full bg-text/[0.06] px-2.5 py-1 text-[11px] font-semibold text-muted">Valeur marché</span>
      </div>
      <ul className="mt-4 grid items-end gap-2" style={{ gridTemplateColumns: `repeat(${slices.length}, minmax(0, 1fr))` }}>
        {slices.map((s, k) => (
          <li key={s.label} className="flex flex-col items-center gap-1.5" title={`${s.label} : ${euro(s.value)}`}>
            <span className="flex h-24 items-end">
              <span className="w-3 rounded-full" style={{ height: `${Math.max((s.value / max) * 100, 4)}%`, background: BAR_COLORS[k] ?? '#d3d6fa' }} />
            </span>
            <span className="w-full truncate text-center text-[10px] text-text-2">{SHORT[s.label] ?? s.label}</span>
            <span className="text-[10px] font-semibold whitespace-nowrap tabular-nums">{euroCompact(s.value)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
