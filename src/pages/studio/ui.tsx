import { Component, type ReactNode } from 'react'

/* Éléments d'interface partagés par le Studio 3D et les mises en scène. */

export const chip = (active: boolean) =>
  `rounded-full px-3 py-1.5 text-[12px] transition-colors ${active ? 'bg-accent font-semibold text-white' : 'border border-edge bg-tile/80 font-medium text-muted hover:bg-accent-soft hover:text-accent'}`
export const smallBtn = 'inline-flex h-8 items-center rounded-full border border-edge bg-tile/85 px-3 text-[12px] font-medium transition-colors hover:border-accent/40 hover:bg-accent-soft hover:text-accent disabled:opacity-40'

export function Section({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="border-t border-border/70 px-4 py-4 first:border-t-0">
      <div className="mb-3 flex items-center gap-2">
        <h2 className="flex-1 text-[13px] font-semibold">{title}</h2>
        {aside}
      </div>
      <div className="flex flex-col gap-3">{children}</div>
    </section>
  )
}

export function Range({ label, value, min, max, step, onChange, format }: {
  label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; format?: (v: number) => string
}) {
  return (
    <label className="grid grid-cols-[92px_1fr_54px] items-center gap-2 text-[12px]">
      <span className="text-text-2">{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="accent-[var(--accent)]" />
      <span className="text-right font-medium tabular-nums">{format ? format(value) : value}</span>
    </label>
  )
}

/** Si la 3D plante, on affiche un bouton pour la relancer au lieu d'un écran noir figé. */
export class SceneBoundary extends Component<{ onCrash: () => void; children: ReactNode }, { crashed: boolean }> {
  state = { crashed: false }
  static getDerivedStateFromError() {
    return { crashed: true }
  }
  componentDidCatch(e: unknown) {
    console.error('Studio 3D', e)
    this.props.onCrash()
  }
  render() {
    return this.state.crashed ? null : this.props.children
  }
}

export function webglOk() {
  try {
    return !!document.createElement('canvas').getContext('webgl2')
  } catch {
    return false
  }
}
