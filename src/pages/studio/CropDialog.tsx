import { useEffect, useMemo, useRef, useState } from 'react'
import type { Pt, Quad, Source } from './imaging'
import { autoQuad } from './imaging'
import Loupe from './Loupe'

/**
 * Recadrage en perspective : on place les 4 coins sur les coins de la face du produit,
 * le studio redresse ensuite la photo (utile pour une photo prise de biais).
 */
export default function CropDialog({ src, quad, title, onDone, onClose }: {
  src: Source
  quad: Quad
  title: string
  onDone: (q: Quad) => void
  onClose: () => void
}) {
  const [q, setQ] = useState<Quad>(quad)
  const [drag, setDrag] = useState<number | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const W = src instanceof HTMLImageElement ? src.naturalWidth : src.width
  const H = src instanceof HTMLImageElement ? src.naturalHeight : src.height
  const preview = useRef<HTMLCanvasElement>(null)
  const [boxSize, setBoxSize] = useState({ w: 1, h: 1 })
  // image de la loupe : l'URL de la photo, ou une copie de la photo importée
  const loupeSrc = useMemo(() => {
    if (src instanceof HTMLImageElement) return src.currentSrc || src.src
    try {
      const max = 1600
      const k = Math.min(1, max / Math.max(src.width, src.height))
      if (k === 1) return src.toDataURL('image/jpeg', 0.9)
      const c = document.createElement('canvas')
      c.width = Math.round(src.width * k)
      c.height = Math.round(src.height * k)
      c.getContext('2d')!.drawImage(src, 0, 0, c.width, c.height)
      return c.toDataURL('image/jpeg', 0.9)
    } catch {
      return null
    }
  }, [src])

  useEffect(() => {
    const c = preview.current
    if (!c) return
    c.width = W
    c.height = H
    c.getContext('2d')!.drawImage(src, 0, 0)
  }, [src, W, H])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  function toImage(e: React.PointerEvent): Pt {
    const r = box.current!.getBoundingClientRect()
    return [Math.min(W, Math.max(0, ((e.clientX - r.left) / r.width) * W)), Math.min(H, Math.max(0, ((e.clientY - r.top) / r.height) * H))]
  }

  const handle = Math.max(W, H) * 0.022
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-[#0b0d18]/70 p-3 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={title}>
      <div className="flex max-h-full w-full max-w-3xl flex-col rounded-[22px] bg-surface-solid p-4 shadow-2xl md:p-5">
        <div className="flex items-start gap-3">
          <div className="flex-1">
            <h2 className="text-base font-semibold">{title}</h2>
            <p className="mt-1 text-xs text-text-2">Fais glisser les 4 poignées sur les coins de la face. La photo sera redressée, même prise de biais.</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-md px-2 py-1 text-sm text-text-2 hover:bg-accent-soft hover:text-accent" aria-label="Fermer">✕</button>
        </div>
        <div className="mt-4 grid min-h-0 flex-1 place-items-center overflow-hidden rounded-2xl bg-[#e9e9ee] p-4">
          <div
            ref={box}
            className="relative touch-none select-none"
            style={{ aspectRatio: `${W} / ${H}`, width: `min(100%, calc(62vh * ${W / H}))` }}
            onPointerMove={(e) => {
              if (drag === null) return
              const p = toImage(e)
              setQ((old) => old.map((v, k) => (k === drag ? p : v)) as Quad)
            }}
            onPointerUp={() => setDrag(null)}
            onPointerLeave={() => setDrag(null)}
          >
            <canvas ref={preview} className="absolute inset-0 size-full" />
            <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 size-full overflow-visible">
              <path d={`M0 0H${W}V${H}H0Z M${q.map((p) => p.join(' ')).join(' L')}Z`} fill="rgba(10,12,24,.45)" fillRule="evenodd" />
              <polygon points={q.map((p) => p.join(',')).join(' ')} fill="none" stroke="#fff" strokeWidth={handle * 0.18} />
              <polygon points={q.map((p) => p.join(',')).join(' ')} fill="none" stroke="#2f3ee8" strokeWidth={handle * 0.08} strokeDasharray={`${handle * 0.5} ${handle * 0.3}`} />
              {q.map(([x, y], k) => (
                <circle
                  key={k}
                  cx={x}
                  cy={y}
                  r={handle}
                  fill="#fff"
                  stroke="#2f3ee8"
                  strokeWidth={handle * 0.25}
                  className="cursor-grab"
                  role="slider"
                  aria-label={['Coin haut gauche', 'Coin haut droit', 'Coin bas droit', 'Coin bas gauche'][k]}
                  onPointerDown={(e) => {
                    e.preventDefault()
                    const r = box.current!.getBoundingClientRect()
                    setBoxSize({ w: r.width, h: r.height })
                    ;(e.target as Element).setPointerCapture?.(e.pointerId)
                    setDrag(k)
                  }}
                />
              ))}
            </svg>
            {drag !== null && loupeSrc && <Loupe src={loupeSrc} x={q[drag][0] / W} y={q[drag][1] / H} boxW={boxSize.w} boxH={boxSize.h} />}
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setQ(autoQuad(src))} className="h-10 rounded-full border border-border px-4 text-sm font-medium hover:bg-accent-soft hover:text-accent">Détection auto</button>
          <button type="button" onClick={() => setQ([[0, 0], [W, 0], [W, H], [0, H]])} className="h-10 rounded-full border border-border px-4 text-sm font-medium hover:bg-accent-soft hover:text-accent">Photo entière</button>
          <span className="flex-1" />
          <button type="button" onClick={onClose} className="h-10 rounded-full px-4 text-sm font-medium text-text-2 hover:bg-accent-soft hover:text-accent">Annuler</button>
          <button type="button" onClick={() => onDone(q)} className="btn-primary h-10 px-5 text-sm">Valider</button>
        </div>
      </div>
    </div>
  )
}
