import type { ReactNode } from 'react'

/** Bloc KPI : montant en grand, détail (pourcentage…) en petit dessous. */
export default function Kpi({ label, value, sub, tone }: {
  label: string
  value: ReactNode
  sub?: ReactNode
  tone?: 'positive' | 'negative' | 'warning'
}) {
  const color = tone === 'positive' ? 'text-positive' : tone === 'negative' ? 'text-negative' : tone === 'warning' ? 'text-warning' : 'text-text'
  return (
    <div className="min-w-0 rounded-xl border border-border bg-surface px-4 py-3">
      <div className="truncate text-xs font-medium text-text-2">{label}</div>
      <div className={`mt-1 truncate text-xl font-semibold tabular-nums tracking-tight ${color}`}>{value}</div>
      {sub && <div className="mt-0.5 text-xs leading-snug text-text-2 tabular-nums">{sub}</div>}
    </div>
  )
}

export const toneOf = (n: number | null | undefined) => (n == null || n === 0 ? undefined : n > 0 ? 'positive' : 'negative')
