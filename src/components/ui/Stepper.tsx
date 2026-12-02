/** Compteur −/+ compact. */
export default function Stepper({ value, onChange, min = 0, max = Infinity, label, size = 'sm' }: {
  value: number
  onChange: (v: number) => void
  min?: number
  max?: number
  label: string
  size?: 'sm' | 'md'
}) {
  const btn = `grid place-items-center rounded-full border border-border bg-white font-medium text-text-2 transition-colors hover:border-accent/50 hover:bg-accent-soft hover:text-accent disabled:opacity-30 disabled:hover:border-border disabled:hover:bg-white disabled:hover:text-text-2 ${
    size === 'md' ? 'size-9 text-base' : 'size-7 text-sm'
  }`
  return (
    <div className="inline-flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
      <button type="button" className={btn} disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))} aria-label={`Retirer 1 (${label})`}>
        −
      </button>
      <span className={`min-w-[2ch] text-center tabular-nums ${size === 'md' ? 'text-base' : 'text-sm'}`} aria-label={label}>
        {value}
      </span>
      <button type="button" className={btn} disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))} aria-label={`Ajouter 1 (${label})`}>
        +
      </button>
    </div>
  )
}
