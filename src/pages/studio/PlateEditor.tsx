import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Pt, Quad } from './imaging'
import Loupe from './Loupe'
import { SLOT_LABELS, SLOT_SIZES, type Plate, type PlateMask, type PlateSlot, type SlotKind } from './plate'
import { Range } from './ui'

const COLORS = ['#2f3ee8', '#e8542f', '#16a37a']
const KINDS: SlotKind[] = ['slab', 'card', 'booster']
const CORNERS = ['haut gauche', 'haut droit', 'bas droit', 'bas gauche']
const MASK = '#c026d3'

type Target = { t: 'slot'; i: number } | { t: 'mask'; i: number }
type Drag = { t: 'corner'; k: number } | { t: 'point'; k: number }
const maskId = () => Math.random().toString(36).slice(2, 10)

/** Rectangle par défaut aux proportions de l'item, décalé selon le numéro d'emplacement. */
function defaultQuad(kind: SlotKind, i: number, aspect: number): Quad {
  const s = SLOT_SIZES[kind]
  const h = 0.32
  const w = (h * (s.w / s.h)) / aspect
  const cx = 0.35 + i * 0.15, cy = 0.5
  return [[cx - w / 2, cy - h / 2], [cx + w / 2, cy - h / 2], [cx + w / 2, cy + h / 2], [cx - w / 2, cy + h / 2]]
}

export type PlateDraft = { label: string; slots: PlateSlot[]; masks: PlateMask[]; file?: File }

/**
 * Création / modification d'une mise en scène : photo de fond, nom, et pour chaque
 * emplacement les 4 coins d'un objet de la photo qui a la taille de l'item.
 * Les masques de premier plan détourent ce qui passe devant les items (autant de points que voulu).
 */
export default function PlateEditor({ plate, onSave, onDelete, onClose }: {
  plate: Plate | null
  onSave: (d: PlateDraft) => Promise<void>
  onDelete?: () => void
  onClose: () => void
}) {
  const [label, setLabel] = useState(plate?.label ?? '')
  const [slots, setSlots] = useState<PlateSlot[]>(plate?.slots ?? [])
  const [file, setFile] = useState<File | undefined>()
  const [url, setUrl] = useState<string | null>(plate?.image.url ?? null)
  const [size, setSize] = useState<{ w: number; h: number } | null>(plate ? { w: plate.image.width, h: plate.image.height } : null)
  const [masks, setMasks] = useState<PlateMask[]>(plate?.masks ?? [])
  const [target, setTarget] = useState<Target>({ t: 'slot', i: 0 })
  const [drag, setDrag] = useState<Drag | null>(null)
  const [selPoint, setSelPoint] = useState<number | null>(null)
  const [boxSize, setBoxSize] = useState({ w: 1, h: 1 })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose, busy])
  useEffect(() => () => { if (file && url) URL.revokeObjectURL(url) }, [file, url])

  function pickFile(f: File | undefined) {
    if (!f) return
    const u = URL.createObjectURL(f)
    const img = new Image()
    img.onload = () => {
      setSize({ w: img.naturalWidth, h: img.naturalHeight })
      setFile(f)
      setUrl(u)
      if (!slots.length) setSlots([{ kind: 'slab', quad: defaultQuad('slab', 0, img.naturalWidth / img.naturalHeight) }])
      if (!label) setLabel(f.name.replace(/\.[^.]+$/, '').slice(0, 40))
    }
    img.src = u
  }

  function toFrac(e: React.PointerEvent): Pt {
    const r = box.current!.getBoundingClientRect()
    return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))]
  }

  const aspect = size ? size.w / size.h : 1
  const setSlot = (i: number, patch: Partial<PlateSlot>) => setSlots((o) => o.map((s, k) => (k === i ? { ...s, ...patch } : s)))
  const setMask = (i: number, patch: Partial<PlateMask>) => setMasks((o) => o.map((m, k) => (k === i ? { ...m, ...patch } : m)))
  const active = target.t === 'slot' ? target.i : -1
  const activeMask = target.t === 'mask' ? target.i : -1
  const mask = masks[activeMask] as PlateMask | undefined

  function startDrag(e: React.PointerEvent, d: Drag) {
    e.preventDefault()
    e.stopPropagation()
    const r = box.current!.getBoundingClientRect()
    setBoxSize({ w: r.width, h: r.height })
    box.current!.setPointerCapture?.(e.pointerId)
    setDrag(d)
  }
  function movePoint(p: Pt) {
    if (!drag) return
    if (drag.t === 'corner' && active >= 0) setSlot(active, { quad: slots[active].quad.map((v, k) => (k === drag.k ? p : v)) as Quad })
    if (drag.t === 'point' && mask) setMask(activeMask, { points: mask.points.map((v, k) => (k === drag.k ? p : v)) })
  }
  function insertPoint(e: React.PointerEvent, at: number, p: Pt) {
    if (!mask) return
    const points = [...mask.points]
    points.splice(at, 0, p)
    setMask(activeMask, { points })
    setSelPoint(at)
    startDrag(e, { t: 'point', k: at })
  }
  function removePoint(k: number) {
    if (!mask) return
    setMask(activeMask, { points: mask.points.filter((_, j) => j !== k) })
    setSelPoint(null)
  }
  function addMask() {
    setMasks((o) => [...o, { id: maskId(), label: `Premier plan ${o.length + 1}`, points: [], feather: 0.15 }])
    setTarget({ t: 'mask', i: masks.length })
    setSelPoint(null)
  }
  const dragPt: Pt | null = !drag
    ? null
    : drag.t === 'corner'
      ? (slots[active]?.quad[drag.k] ?? null)
      : (mask?.points[drag.k] ?? null)

  async function save() {
    if (!slots.length || !size) return
    setBusy(true)
    setError(null)
    try {
      await onSave({ label: label.trim() || 'Mise en scène', slots, masks: masks.filter((m) => m.points.length >= 3), file })
    } catch (e) {
      console.error('Mise en scène non enregistrée', e)
      setError((e as Error).message === 'offline' ? 'Pas de connexion : la photo ne peut pas être envoyée.' : 'L’enregistrement a échoué. Réessaie.')
      setBusy(false)
    }
  }

  const handle = 0.016
  // rendu au niveau de la page : un parent « verre » (flou d'arrière-plan) piégerait la fenêtre
  return createPortal(
    <div className="fixed inset-0 z-50 grid place-items-center bg-[#0b0d18]/70 p-3 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={plate ? 'Modifier la mise en scène' : 'Nouvelle mise en scène'}>
      <div className="flex max-h-full w-full max-w-5xl flex-col overflow-hidden rounded-[22px] bg-surface-solid shadow-2xl">
        <div className="flex items-start gap-3 border-b border-border/70 p-4 md:px-5">
          <div className="flex-1">
            <h2 className="text-base font-semibold">{plate ? 'Modifier la mise en scène' : 'Nouvelle mise en scène'}</h2>
            <p className="mt-1 text-xs text-text-2">
              Choisis une photo de décor, puis place les 4 coins de chaque emplacement sur un objet de la photo qui a la taille de l’item (une carte, un slab…).
              Commence par le coin <strong>en haut à gauche de l’objet</strong> (le haut de la carte), même si elle est tournée.
            </p>
          </div>
          <button type="button" onClick={onClose} disabled={busy} className="rounded-md px-2 py-1 text-sm text-text-2 hover:bg-accent-soft hover:text-accent" aria-label="Fermer">✕</button>
        </div>

        <div className="grid min-h-0 flex-1 gap-4 overflow-auto p-4 md:grid-cols-[minmax(0,1fr)_280px] md:px-5">
          <div className="grid min-h-[240px] place-items-center rounded-2xl bg-[#e9e9ee] p-4">
            {url && size ? (
              <div
                ref={box}
                className="relative touch-none select-none"
                onPointerDown={(e) => {
                  // masque sélectionné : chaque clic sur la photo ajoute un point au contour
                  if (!mask || e.button > 0) return
                  insertPoint(e, mask.points.length, toFrac(e))
                }}
                onPointerMove={(e) => drag && movePoint(toFrac(e))}
                onPointerUp={() => setDrag(null)}
                onPointerCancel={() => setDrag(null)}
                style={{ aspectRatio: `${size.w} / ${size.h}`, width: `min(100%, calc(64vh * ${aspect}))`, cursor: mask ? 'crosshair' : undefined }}
              >
                <img src={url} alt="" className="absolute inset-0 size-full" draggable={false} />
                <svg viewBox={`0 0 ${aspect} 1`} preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
                  {slots.map((s, i) => {
                    const pts = s.quad.map(([x, y]) => `${x * aspect},${y}`).join(' ')
                    const on = i === active
                    return (
                      <g
                        key={i}
                        opacity={on ? 1 : mask ? 0.35 : 0.55}
                        pointerEvents={mask ? 'none' : undefined}
                        onPointerDown={() => {
                          setTarget({ t: 'slot', i })
                          setSelPoint(null)
                        }}
                      >
                        <polygon points={pts} fill={`${COLORS[i]}22`} stroke="#fff" strokeWidth={0.006} />
                        <polygon points={pts} fill="none" stroke={COLORS[i]} strokeWidth={0.003} strokeDasharray="0.012 0.008" />
                        {on && s.quad.map(([x, y], k) => (
                          <g key={k}>
                            <circle
                              cx={x * aspect}
                              cy={y}
                              r={handle}
                              fill={k === 0 ? COLORS[i] : '#fff'}
                              stroke={COLORS[i]}
                              strokeWidth={0.004}
                              className="cursor-grab"
                              role="slider"
                              aria-label={`Emplacement ${i + 1}, coin ${CORNERS[k]}`}
                              onPointerDown={(e) => startDrag(e, { t: 'corner', k })}
                            />
                            <text x={x * aspect} y={y + 0.0055} textAnchor="middle" fontSize={0.016} fontWeight={700} fill={k === 0 ? '#fff' : COLORS[i]} pointerEvents="none">{k + 1}</text>
                          </g>
                        ))}
                      </g>
                    )
                  })}
                  {masks.map((m, i) => {
                    if (m.hidden && i !== activeMask) return null
                    const on = i === activeMask
                    const pts = m.points.map(([x, y]) => `${x * aspect},${y}`).join(' ')
                    return (
                      <g key={m.id} opacity={on ? 1 : 0.6} pointerEvents={on ? undefined : 'none'}>
                        {m.points.length >= 3 && <polygon points={pts} fill={`${MASK}${on ? '40' : '2a'}`} stroke="#fff" strokeWidth={0.005} strokeLinejoin="round" />}
                        {m.points.length >= 2 && (
                          <polygon points={pts} fill="none" stroke={MASK} strokeWidth={0.0025} strokeDasharray={m.points.length >= 3 ? undefined : '0.01 0.006'} strokeLinejoin="round" />
                        )}
                        {on && m.points.length >= 3 && m.points.map(([x, y], k) => {
                          const [x2, y2] = m.points[(k + 1) % m.points.length]
                          const mid: Pt = [(x + x2) / 2, (y + y2) / 2]
                          return (
                            <circle
                              key={'m' + k}
                              cx={mid[0] * aspect}
                              cy={mid[1]}
                              r={0.0065}
                              fill="#fff"
                              fillOpacity={0.85}
                              stroke={MASK}
                              strokeWidth={0.002}
                              className="cursor-copy"
                              aria-label={`Ajouter un point entre ${k + 1} et ${((k + 1) % m.points.length) + 1}`}
                              onPointerDown={(e) => insertPoint(e, k + 1, mid)}
                            />
                          )
                        })}
                        {on && m.points.map(([x, y], k) => (
                          <circle
                            key={k}
                            cx={x * aspect}
                            cy={y}
                            r={k === selPoint ? 0.012 : 0.0095}
                            fill={k === selPoint ? MASK : '#fff'}
                            stroke={MASK}
                            strokeWidth={0.003}
                            className="cursor-grab"
                            role="slider"
                            aria-label={`Masque ${i + 1}, point ${k + 1}`}
                            onPointerDown={(e) => {
                              setSelPoint(k)
                              startDrag(e, { t: 'point', k })
                            }}
                            onDoubleClick={() => removePoint(k)}
                          />
                        ))}
                      </g>
                    )
                  })}
                </svg>
                {dragPt && url && (
                  <Loupe src={url} x={dragPt[0]} y={dragPt[1]} boxW={boxSize.w} boxH={boxSize.h} color={drag?.t === 'point' ? MASK : COLORS[Math.max(0, active)]} />
                )}
              </div>
            ) : (
              <label className="btn-primary h-10 cursor-pointer px-5 text-sm leading-10">
                Choisir une photo de décor
                <input type="file" accept="image/*" className="sr-only" onChange={(e) => pickFile(e.target.files?.[0])} />
              </label>
            )}
          </div>

          <div className="flex flex-col gap-4">
            <label className="flex flex-col gap-1.5 text-[12px] font-medium">
              Nom
              <input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={40} className="h-10 rounded-xl border border-edge bg-tile px-3 text-sm font-normal" placeholder="Ex. Bureau sombre" />
            </label>
            {url && (
              <label className="self-start text-[12px] font-medium text-accent underline-offset-2 hover:underline">
                <input type="file" accept="image/*" className="sr-only" onChange={(e) => pickFile(e.target.files?.[0])} />
                <span className="cursor-pointer">Changer de photo</span>
              </label>
            )}
            <div className="flex flex-col gap-2">
              <p className="text-[12px] font-medium">Emplacements</p>
              {slots.map((s, i) => (
                <div
                  key={i}
                  className={`flex items-center gap-2 rounded-xl border p-2 ${i === active ? 'border-accent/50 bg-accent-soft/60' : 'border-edge'}`}
                  onClick={() => {
                    setTarget({ t: 'slot', i })
                    setSelPoint(null)
                  }}
                >
                  <span className="grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-bold text-white" style={{ background: COLORS[i] }}>{i + 1}</span>
                  <select
                    aria-label={`Type de l’emplacement ${i + 1}`}
                    value={s.kind}
                    onChange={(e) => setSlot(i, { kind: e.target.value as SlotKind })}
                    className="h-8 min-w-0 flex-1 rounded-lg border border-edge bg-tile px-2 text-[12px]"
                  >
                    {KINDS.map((k) => <option key={k} value={k}>{SLOT_LABELS[k]}</option>)}
                  </select>
                  <button
                    type="button"
                    aria-label={`Supprimer l’emplacement ${i + 1}`}
                    disabled={slots.length === 1}
                    onClick={(e) => {
                      e.stopPropagation()
                      setSlots((o) => o.filter((_, k) => k !== i))
                      setTarget({ t: 'slot', i: 0 })
                    }}
                    className="rounded-md px-1.5 text-text-3 hover:text-negative disabled:opacity-30"
                  >✕</button>
                </div>
              ))}
              {url && slots.length < 3 && (
                <button
                  type="button"
                  onClick={() => {
                    const kind = slots[slots.length - 1]?.kind ?? 'card'
                    setSlots((o) => [...o, { kind, quad: defaultQuad(kind, o.length, aspect) }])
                    setTarget({ t: 'slot', i: slots.length })
                  }}
                  className="h-9 rounded-full border border-dashed border-edge text-[12px] font-medium text-muted hover:border-accent/50 hover:text-accent"
                >+ Ajouter un emplacement</button>
              )}
              <p className="text-[11px] text-text-3">
                Le 1er emplacement sert à caler l’appareil photo : choisis l’objet le plus net et le plus grand. Quand deux objets se chevauchent, celui du dessus doit venir en dernier.
              </p>
            </div>
            {url && (
              <div className="flex flex-col gap-2">
                <p className="text-[12px] font-medium">Premier plan</p>
                {masks.map((m, i) => (
                  <div key={m.id} className={`flex flex-col gap-2 rounded-xl border p-2 ${i === activeMask ? 'border-[#c026d3]/50 bg-[#c026d3]/[0.06]' : 'border-edge'}`}>
                    <div
                      className="flex items-center gap-2"
                      onClick={() => {
                        setTarget({ t: 'mask', i })
                        setSelPoint(null)
                      }}
                    >
                      <button
                        type="button"
                        aria-label={m.hidden ? `Afficher le masque ${i + 1}` : `Masquer le masque ${i + 1}`}
                        aria-pressed={!m.hidden}
                        title={m.hidden ? 'Masque désactivé' : 'Masque actif'}
                        onClick={(e) => {
                          e.stopPropagation()
                          setMask(i, { hidden: !m.hidden })
                        }}
                        className={`grid size-6 shrink-0 place-items-center rounded-full ${m.hidden ? 'border border-edge text-text-3' : 'text-white'}`}
                        style={m.hidden ? undefined : { background: MASK }}
                      >
                        <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round">
                          {m.hidden ? <path d="M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c5 0 9 6 9 6a16 16 0 0 1-2.6 3.2M6.4 7.6C4.3 9.2 3 12 3 12s4 6 9 6c1.4 0 2.7-.4 3.8-1" /> : <><path d="M3 12s4-6 9-6 9 6 9 6-4 6-9 6-9-6-9-6z" /><circle cx="12" cy="12" r="2.5" /></>}
                        </svg>
                      </button>
                      <input
                        aria-label={`Nom du masque ${i + 1}`}
                        value={m.label}
                        maxLength={30}
                        onChange={(e) => setMask(i, { label: e.target.value })}
                        className="h-8 min-w-0 flex-1 rounded-lg border border-edge bg-tile px-2 text-[12px]"
                      />
                      <button
                        type="button"
                        aria-label={`Supprimer le masque ${i + 1}`}
                        onClick={(e) => {
                          e.stopPropagation()
                          setMasks((o) => o.filter((_, k) => k !== i))
                          setTarget({ t: 'slot', i: 0 })
                          setSelPoint(null)
                        }}
                        className="rounded-md px-1.5 text-text-3 hover:text-negative"
                      >✕</button>
                    </div>
                    {i === activeMask && (
                      <>
                        <Range label="Adoucir" value={m.feather} min={0} max={1} step={0.05} onChange={(v) => setMask(i, { feather: v })} format={(v) => `${Math.round(v * 100)} %`} />
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-text-2">
                          <span className="flex-1">{m.points.length} point{m.points.length > 1 ? 's' : ''}{m.points.length < 3 ? ' · 3 minimum' : ''}</span>
                          <button
                            type="button"
                            disabled={!m.points.length}
                            onClick={() => removePoint(selPoint ?? m.points.length - 1)}
                            className="h-7 rounded-full border border-edge px-2.5 font-medium hover:border-accent/40 hover:text-accent disabled:opacity-40"
                          >{selPoint !== null ? `Retirer le point ${selPoint + 1}` : 'Retirer le dernier point'}</button>
                        </div>
                      </>
                    )}
                  </div>
                ))}
                <button
                  type="button"
                  onClick={addMask}
                  className="h-9 rounded-full border border-dashed border-edge text-[12px] font-medium text-muted hover:border-[#c026d3]/50 hover:text-[#c026d3]"
                >+ Détourer un élément de premier plan</button>
                <p className="text-[11px] text-text-3">
                  Pour ce qui passe devant les items (câble, main, objet…) : clique tout autour de l’élément pour poser les points, autant que tu veux. Les petits ronds entre deux points en ajoutent un ; double-clic sur un point pour le retirer. Ces zones de la photo sont remises par-dessus les items.
                </p>
              </div>
            )}
            {error && <p className="rounded-xl bg-negative/10 px-3 py-2 text-[12px] text-negative">{error}</p>}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-border/70 p-4 md:px-5">
          {plate && onDelete && (
            <button type="button" onClick={onDelete} disabled={busy} className="h-10 rounded-full px-4 text-sm font-medium text-negative hover:bg-negative/10">Supprimer la mise en scène</button>
          )}
          <span className="flex-1" />
          <button type="button" onClick={onClose} disabled={busy} className="h-10 rounded-full px-4 text-sm font-medium text-text-2 hover:bg-accent-soft hover:text-accent">Annuler</button>
          <button type="button" onClick={save} disabled={busy || !url || !slots.length} className="btn-primary h-10 px-5 text-sm disabled:opacity-50">
            {busy ? 'Enregistrement…' : 'Enregistrer'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}


