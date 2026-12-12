import { Component, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useCollections } from '../../lib/data/collections'
import { imageSrc } from '../../lib/images'
import type { GradedItem, SealedItem } from '../../lib/types'
import CropDialog from './CropDialog'
import { autoQuad, edgeStrip, loadFile, loadImage, slabLabel, warp, type Quad, type Source } from './imaging'
import {
  ACCENT_LABELS, ASPECTS, BACKDROPS, DECOR_LABELS, DEFAULT_STATE, ENVS, FACE_LABELS, PALETTES, PODIUM_MATS, SLAB,
  aspectRatio, boxPreset, decorDefaults, faceAspect,
  type Accent, type Decor, type EnvPreset, type Face, type PodiumMat, type StudioState,
} from './presets'
import type { RenderApi, Textures } from './Scene'

const StudioScene = lazy(() => import('./Scene'))

type Photo = { src: Source; quad: Quad }
type Slot = Face | 'content'
const BOX_FACES: Face[] = ['front', 'left', 'right', 'top', 'back']
const QUALITY = {
  standard: { label: 'Standard', long: 1600, samples: 200 },
  haute: { label: 'Haute', long: 2400, samples: 500 },
} as const
type Quality = keyof typeof QUALITY

const chip = (active: boolean) =>
  `rounded-full px-3 py-1.5 text-[12px] transition-colors ${active ? 'bg-accent font-semibold text-white' : 'border border-edge bg-tile/80 font-medium text-muted hover:bg-accent-soft hover:text-accent'}`
const smallBtn = 'inline-flex h-8 items-center rounded-full border border-edge bg-tile/85 px-3 text-[12px] font-medium transition-colors hover:border-accent/40 hover:bg-accent-soft hover:text-accent disabled:opacity-40'

function Section({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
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

function Range({ label, value, min, max, step, onChange, format }: {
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
class SceneBoundary extends Component<{ onCrash: () => void; children: ReactNode }, { crashed: boolean }> {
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

function webglOk() {
  try {
    return !!document.createElement('canvas').getContext('webgl2')
  } catch {
    return false
  }
}

export default function StudioPage() {
  const { sealed, graded, loading } = useCollections()
  const [s, setS] = useState<StudioState>(DEFAULT_STATE)
  const set = <K extends keyof StudioState>(k: K, v: StudioState[K]) => setS((o) => ({ ...o, [k]: v }))
  const setLight = (p: Partial<StudioState['light']>) => setS((o) => ({ ...o, light: { ...o.light, ...p } }))
  const chooseDecor = (d: Decor) => setS((o) => (o.decor === d ? o : { ...o, decor: d, ...decorDefaults(d) }))

  const [sourceKey, setSourceKey] = useState('')
  const [photos, setPhotos] = useState<Partial<Record<Slot, Photo>>>({})
  const [notice, setNotice] = useState<string | null>(null)
  const [crop, setCrop] = useState<Slot | null>(null)
  const [resetKey, setResetKey] = useState('init')

  const [finalRender, setFinal] = useState(false)
  const [lost, setLost] = useState(false)
  const [canvasKey, setCanvasKey] = useState(0)
  const [quality, setQuality] = useState<Quality>('standard')
  const [progress, setProgress] = useState({ n: 0, ready: false })
  const [dpr, setDpr] = useState(() => Math.min(2, window.devicePixelRatio || 1))
  const apiRef = useRef<RenderApi | null>(null)
  const stage = useRef<HTMLDivElement>(null)
  const fileFor = useRef<Slot>('front')
  const fileInput = useRef<HTMLInputElement>(null)

  const withImage = useMemo(() => ({
    sealed: sealed.filter((x) => x.image).sort((a, b) => a.nom.localeCompare(b.nom)),
    graded: graded.filter((x) => x.image).sort((a, b) => a.nom.localeCompare(b.nom)),
  }), [sealed, graded])

  /* ---------- Choix du produit ---------- */
  const pick = useCallback(async (key: string) => {
    setSourceKey(key)
    setNotice(null)
    setPhotos({})
    setFinal(false)
    if (!key || key === 'libre-box' || key === 'libre-slab') {
      setS((o) => ({ ...o, shape: key === 'libre-slab' ? 'slab' : 'box', dims: key === 'libre-slab' ? SLAB : o.shape === 'box' ? o.dims : boxPreset('ETB', 'FR') }))
      setResetKey(key + Date.now())
      return
    }
    const [kind, id] = key.split(':')
    const item = (kind === 'sealed' ? sealed : graded).find((x) => x.id === id) as SealedItem | GradedItem | undefined
    if (!item) return
    if (kind === 'sealed') {
      const it = item as SealedItem
      setS((o) => ({ ...o, shape: 'box', dims: boxPreset(it.type, it.langue) }))
    } else {
      const it = item as GradedItem
      setS((o) => ({ ...o, shape: 'slab', dims: SLAB, label: { gradeur: it.gradeur, note: it.note ?? '', nom: it.nom, numero: it.numero } }))
    }
    setResetKey(key)
    const url = imageSrc(item.image, 'full')
    if (!url) return
    try {
      const img = await loadImage(url)
      const slot: Slot = kind === 'sealed' ? 'front' : 'content'
      setPhotos({ [slot]: { src: img, quad: autoQuad(img) } })
    } catch {
      setNotice('cors')
    }
  }, [sealed, graded])

  /* ---------- Textures ---------- */
  const slotAspect = useCallback((slot: Slot) => {
    if (slot === 'content') return s.slabMode === 'carte' ? 6.3 / 8.8 : (s.dims.w * 0.9) / (s.dims.h * 0.93)
    return faceAspect(slot, s.dims)
  }, [s.dims, s.slabMode])

  const aspectKey = (slot: Slot) => slotAspect(slot).toFixed(2)
  const warped = useMemo(() => {
    const out: Partial<Record<Slot, HTMLCanvasElement>> = {}
    for (const [slot, p] of Object.entries(photos) as [Slot, Photo][]) out[slot] = warp(p.src, p.quad, slotAspect(slot))
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photos, ...(['front', 'back', 'left', 'right', 'top', 'content'] as Slot[]).map(aspectKey)])

  const labelCanvas = useMemo(() => (s.shape === 'slab' && s.slabMode === 'carte' ? slabLabel(s.label) : undefined), [s.shape, s.slabMode, s.label])

  const tex: Textures = useMemo(() => {
    if (s.shape === 'slab') return { content: warped.content, label: labelCanvas }
    const front = warped.front
    const t: Textures = { front }
    for (const f of ['left', 'right', 'top', 'back'] as const) {
      t[f] = warped[f] ?? (front ? edgeStrip(front, f, faceAspect(f, s.dims)) : undefined)
    }
    return t
  }, [warped, labelCanvas, s.shape, s.dims])

  /* ---------- Import d'une photo ---------- */
  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const slot = fileFor.current
    try {
      const c = await loadFile(file)
      setPhotos((o) => ({ ...o, [slot]: { src: c, quad: autoQuad(c) } }))
      setNotice(null)
      setCrop(slot)
    } catch {
      setNotice('file')
    }
  }
  const askFile = (slot: Slot) => {
    fileFor.current = slot
    fileInput.current?.click()
  }

  /* ---------- Rendu final ---------- */
  function startFinal() {
    const r = stage.current?.getBoundingClientRect()
    if (!r) return
    const mobile = window.matchMedia('(max-width: 767px)').matches
    // En développement, ?long=300 permet de tester le rendu final sur une machine sans carte graphique
    const testLong = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('long')) : 0
    const long = testLong || Math.min(QUALITY[quality].long, mobile ? 1600 : 4000)
    setDpr(long / Math.max(r.width, r.height))
    setProgress({ n: 0, ready: false })
    setFinal(true)
  }
  function stopFinal() {
    setFinal(false)
    setDpr(Math.min(2, window.devicePixelRatio || 1))
  }
  const onProgress = useCallback((n: number, ready: boolean) => setProgress({ n, ready }), [])
  const onLost = useCallback(() => {
    setLost(true)
    setFinal(false)
  }, [])
  function relaunch() {
    setDpr(Math.min(2, window.devicePixelRatio || 1))
    setCanvasKey((k) => k + 1)
    setLost(false)
    setResetKey(String(Date.now()))
  }
  const onRenderError = useCallback(() => {
    setFinal(false)
    setDpr(Math.min(2, window.devicePixelRatio || 1))
    setNotice('render')
  }, [])

  const [exporting, setExporting] = useState(false)
  async function exportPng() {
    if (!apiRef.current) return
    setExporting(true)
    try {
      const blob = await apiRef.current.snapshot(QUALITY[quality].long)
      const name = (sourceKey && (sealed.find((x) => `sealed:${x.id}` === sourceKey)?.nom ?? graded.find((x) => `graded:${x.id}` === sourceKey)?.nom)) || 'produit'
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `studio-${name.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.png`
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 2000)
    } finally {
      setExporting(false)
    }
  }

  // Quitter la page pendant un rendu final : rien à nettoyer côté données
  useEffect(() => () => setFinal(false), [])

  if (!webglOk()) {
    return <p className="glass p-6 text-sm text-text-2">Ton navigateur ne permet pas l’affichage 3D (WebGL 2). Essaie avec Chrome, Safari ou Firefox à jour.</p>
  }

  const ratio = aspectRatio(s.aspect)
  const target = QUALITY[quality].samples
  const locked = finalRender
  const slots: Slot[] = s.shape === 'box' ? BOX_FACES : ['content']
  const slotLabel = (slot: Slot) => (slot === 'content' ? (s.slabMode === 'carte' ? 'Carte' : 'Slab') : FACE_LABELS[slot])

  return (
    <div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex-1">
          <h1 className="flex items-center gap-2.5 text-[28px] font-semibold tracking-tight md:text-[30px]">
            Studio photo
            <span className="rounded-full bg-warn-soft px-2.5 py-1 text-[11px] font-semibold tracking-normal text-warn-strong">WIP</span>
          </h1>
          <p className="mt-1.5 text-sm text-text-2">Mets un produit en scène en 3D : fond, lumière, angle, puis exporte une photo.</p>
        </div>
      </div>

      <div className="mt-6 grid gap-5 [--sh:34svh] lg:grid-cols-[minmax(0,1fr)_360px] lg:[--sh:72vh]">
        {/* Scène : reste visible pendant qu'on fait défiler les réglages
            (ordinateur : toute la colonne ; mobile : l'aperçu seul, en haut de l'écran) */}
        <div className="flex min-w-0 flex-col gap-3 max-lg:contents lg:sticky lg:top-4 lg:self-start">
          <div className="glass grid place-items-center overflow-hidden p-2 max-lg:sticky max-lg:top-2 max-lg:z-20 max-lg:bg-surface-solid md:p-3">
            <div
              ref={stage}
              className="relative overflow-hidden rounded-[16px] bg-[#111]"
              style={{ aspectRatio: String(ratio), width: `min(100%, calc(var(--sh) * ${ratio}))` }}
            >
              <SceneBoundary key={canvasKey} onCrash={onLost}>
              <Suspense fallback={<p className="grid size-full place-items-center text-xs text-[#aaa]">Chargement du studio 3D…</p>}>
                <StudioScene
                  state={s}
                  tex={tex}
                  finalRender={finalRender}
                  samples={target}
                  dpr={dpr}
                  onProgress={onProgress}
                  onError={onRenderError}
                  onLost={onLost}
                  apiRef={apiRef}
                  resetKey={resetKey}
                />
              </Suspense>
              </SceneBoundary>
              {lost && (
                <div className="absolute inset-0 grid place-items-center bg-[#0b0d18]/80 p-6 text-center text-white">
                  <div>
                    <p className="text-sm font-semibold">L’aperçu 3D s’est interrompu</p>
                    <p className="mt-1 text-xs text-white/70">La carte graphique a été saturée. Tes réglages sont conservés.</p>
                    <button type="button" onClick={relaunch} className="btn-primary mt-4 h-10 px-5 text-[13px]">Relancer l’aperçu</button>
                  </div>
                </div>
              )}
              {finalRender && (
                <div className="pointer-events-none absolute inset-x-3 top-3 flex items-center gap-2 rounded-full bg-[#0b0d18]/65 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur" role="status">
                  {!progress.ready ? 'Préparation du rendu…' : progress.n >= target ? 'Rendu terminé' : `Rendu en cours · ${progress.n} / ${target}`}
                  <span className="h-1 flex-1 overflow-hidden rounded-full bg-white/20">
                    <span className="block h-full bg-white transition-[width]" style={{ width: `${Math.min(100, (progress.n / target) * 100)}%` }} />
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="glass flex flex-wrap items-center gap-2 p-3">
            {!finalRender ? (
              <>
                <button type="button" onClick={startFinal} className="btn-primary h-10 px-5 text-[13px]">Rendu final</button>
                <div role="radiogroup" aria-label="Qualité" className="inline-flex gap-1">
                  {(Object.keys(QUALITY) as Quality[]).map((q) => (
                    <button key={q} type="button" role="radio" aria-checked={quality === q} onClick={() => setQuality(q)} className={chip(quality === q)}>
                      {QUALITY[q].label} · {QUALITY[q].long}px
                    </button>
                  ))}
                </div>
                <span className="flex-1" />
                <button type="button" onClick={exportPng} disabled={exporting} className={smallBtn + ' h-10 px-4'}>Exporter l’aperçu</button>
              </>
            ) : (
              <>
                <button type="button" onClick={exportPng} disabled={exporting || !progress.ready} className="btn-primary h-10 px-5 text-[13px] disabled:opacity-50">
                  {progress.n >= target ? 'Exporter en PNG' : 'Exporter maintenant'}
                </button>
                <button type="button" onClick={stopFinal} className={smallBtn + ' h-10 px-4'}>Retour à l’aperçu</button>
                <p className="w-full text-[11px] text-text-3 sm:w-auto sm:flex-1 sm:text-right">L’image s’affine à chaque passe : plus tu attends, plus elle est propre.</p>
              </>
            )}
          </div>
          <p className="hidden px-1 text-[11px] text-text-3 lg:block">Fais tourner la caméra en glissant sur l’image, zoome avec la molette ou en pinçant.</p>
        </div>

        {/* Réglages */}
        <aside className={`glass h-fit overflow-hidden ${locked ? 'pointer-events-none opacity-60' : ''}`} aria-label="Réglages du studio">
          <Section title="Produit">
            <select
              aria-label="Produit"
              value={sourceKey}
              onChange={(e) => pick(e.target.value)}
              disabled={loading}
              className="h-10 w-full rounded-xl border border-edge bg-tile/85 px-3 text-sm"
            >
              <option value="">Choisir un produit…</option>
              <optgroup label="Sans photo de la collection">
                <option value="libre-box">Boîte (mes propres photos)</option>
                <option value="libre-slab">Carte gradée (mes propres photos)</option>
              </optgroup>
              <optgroup label="Scellés">
                {withImage.sealed.map((x) => <option key={x.id} value={`sealed:${x.id}`}>{x.nom}</option>)}
              </optgroup>
              <optgroup label="Cartes gradées">
                {withImage.graded.map((x) => <option key={x.id} value={`graded:${x.id}`}>{x.nom}</option>)}
              </optgroup>
            </select>
            {notice === 'cors' && (
              <p className="rounded-xl bg-warn-soft px-3 py-2 text-[12px] text-warn-strong">
                La photo enregistrée ne peut pas être lue par la 3D (réglage « CORS » du stockage pas encore fait). Importe la photo depuis ton appareil ci-dessous.
              </p>
            )}
            {notice === 'render' && <p className="rounded-xl bg-warn-soft px-3 py-2 text-[12px] text-warn-strong">Le rendu final n’a pas pu démarrer sur cet appareil. L’aperçu et son export restent disponibles.</p>}
            {notice === 'file' && <p className="rounded-xl bg-warn-soft px-3 py-2 text-[12px] text-warn-strong">Cette image n’a pas pu être ouverte.</p>}
          </Section>

          <Section title={s.shape === 'box' ? 'Photos des faces' : 'Photo'}>
            {s.shape === 'slab' && (
              <div role="radiogroup" aria-label="Contenu du slab" className="flex flex-wrap gap-1.5">
                <button type="button" role="radio" aria-checked={s.slabMode === 'photo'} onClick={() => set('slabMode', 'photo')} className={chip(s.slabMode === 'photo')}>Photo du slab</button>
                <button type="button" role="radio" aria-checked={s.slabMode === 'carte'} onClick={() => set('slabMode', 'carte')} className={chip(s.slabMode === 'carte')}>Carte + étiquette</button>
              </div>
            )}
            <ul className="flex flex-col gap-2">
              {slots.map((slot) => {
                const own = photos[slot]
                const shown = slot === 'content' ? tex.content : tex[slot as Face]
                return (
                  <li key={slot} className="flex items-center gap-2.5">
                    <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-lg border border-edge bg-[#ffffff]">
                      {shown ? <img src={shown.toDataURL('image/jpeg', 0.6)} alt="" className="size-full object-cover" /> : <span className="text-[10px] text-text-3">—</span>}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[12px] font-semibold">{slotLabel(slot)}</span>
                      <span className="block text-[11px] text-text-3">{own ? 'Photo' : shown ? 'Déduite de l’avant' : 'Aucune photo'}</span>
                    </span>
                    {own && <button type="button" onClick={() => setCrop(slot)} className={smallBtn}>Recadrer</button>}
                    <button type="button" onClick={() => askFile(slot)} className={smallBtn}>{own ? 'Changer' : 'Importer'}</button>
                    {own && slot !== 'front' && slot !== 'content' && (
                      <button type="button" onClick={() => setPhotos((o) => { const n = { ...o }; delete n[slot]; return n })} className={smallBtn} aria-label={`Retirer la photo ${slotLabel(slot)}`}>✕</button>
                    )}
                  </li>
                )
              })}
            </ul>
            {s.shape === 'box' && <p className="text-[11px] text-text-3">Sans photo, les côtés et le dessus reprennent les couleurs des bords de la face avant.</p>}
            {s.shape === 'slab' && s.slabMode === 'carte' && (
              <div className="grid grid-cols-2 gap-2">
                {([['nom', 'Nom'], ['numero', 'N° de certification'], ['gradeur', 'Gradeur'], ['note', 'Note']] as const).map(([k, label]) => (
                  <label key={k} className={`text-[11px] text-text-2 ${k === 'nom' ? 'col-span-2' : ''}`}>
                    {label}
                    <input value={s.label[k]} onChange={(e) => set('label', { ...s.label, [k]: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-edge bg-tile/85 px-2.5 text-[13px] text-text" />
                  </label>
                ))}
              </div>
            )}
          </Section>

          <Section title="Format">
            {s.shape === 'box' ? (
              <>
                <Range label="Largeur" value={s.dims.w} min={3} max={45} step={0.5} onChange={(v) => set('dims', { ...s.dims, w: v })} format={(v) => `${v} cm`} />
                <Range label="Hauteur" value={s.dims.h} min={3} max={45} step={0.5} onChange={(v) => set('dims', { ...s.dims, h: v })} format={(v) => `${v} cm`} />
                <Range label="Profondeur" value={s.dims.d} min={0.5} max={30} step={0.5} onChange={(v) => set('dims', { ...s.dims, d: v })} format={(v) => `${v} cm`} />
                <label className="flex items-center gap-2 text-[12px]">
                  <input type="checkbox" checked={s.film} onChange={(e) => set('film', e.target.checked)} className="size-4 accent-[var(--accent)]" />
                  Film plastique (reflets brillants)
                </label>
                <label className="flex items-center gap-2 text-[12px]">
                  <input type="checkbox" checked={s.acrylic} onChange={(e) => set('acrylic', e.target.checked)} className="size-4 accent-[var(--accent)]" />
                  Boîtier acrylique aimanté
                </label>
              </>
            ) : (
              <div role="radiogroup" aria-label="Pose" className="flex gap-1.5">
                <button type="button" role="radio" aria-checked={s.pose === 'debout'} onClick={() => set('pose', 'debout')} className={chip(s.pose === 'debout')}>Debout</button>
                <button type="button" role="radio" aria-checked={s.pose === 'aplat'} onClick={() => set('pose', 'aplat')} className={chip(s.pose === 'aplat')}>À plat</button>
              </div>
            )}
            <Range label="Rotation" value={s.rotation} min={-180} max={180} step={1} onChange={(v) => set('rotation', v)} format={(v) => `${v}°`} />
          </Section>

          <Section title="Décor">
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Décor">
              {(Object.keys(DECOR_LABELS) as Decor[]).map((d) => (
                <button key={d} type="button" role="radio" aria-checked={s.decor === d} onClick={() => chooseDecor(d)} className={chip(s.decor === d)}>{DECOR_LABELS[d]}</button>
              ))}
            </div>
            {s.decor === 'studio' && (
            <div className="flex flex-wrap items-center gap-2">
              {BACKDROPS.map((b) => {
                const active = b.value.color === s.backdrop.color && b.value.fabric === s.backdrop.fabric
                return (
                  <button
                    key={b.label}
                    type="button"
                    title={b.label}
                    aria-label={b.label}
                    aria-pressed={active}
                    onClick={() => set('backdrop', b.value)}
                    className={`size-8 rounded-full border-2 transition ${active ? 'border-accent ring-2 ring-accent/30' : 'border-edge hover:scale-110'}`}
                    style={{ background: b.value.fabric ? `repeating-linear-gradient(45deg, ${b.value.color} 0 2px, #262626 2px 3px)` : b.value.color }}
                  />
                )
              })}
              <label className="relative size-8 cursor-pointer overflow-hidden rounded-full border-2 border-edge bg-[conic-gradient(red,yellow,lime,cyan,blue,magenta,red)]" title="Couleur libre">
                <input type="color" value={s.backdrop.color} onChange={(e) => set('backdrop', { color: e.target.value, fabric: false })} className="absolute inset-0 cursor-pointer opacity-0" aria-label="Couleur libre" />
              </label>
            </div>
            )}
            {s.decor === 'podiums' && (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  {PALETTES.map((p, i) => (
                    <button
                      key={p.label}
                      type="button"
                      title={p.label}
                      aria-label={`Couleurs ${p.label}`}
                      aria-pressed={s.palette === i}
                      onClick={() => set('palette', i)}
                      className={`size-8 rounded-full border-2 transition ${s.palette === i ? 'border-accent ring-2 ring-accent/30' : 'border-edge hover:scale-110'}`}
                      style={{ background: `linear-gradient(135deg, ${p.main} 0 50%, ${p.second} 50% 100%)` }}
                    />
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Matière du socle">
                  <span className="mr-1 text-[12px] text-muted">Socle</span>
                  {(Object.keys(PODIUM_MATS) as PodiumMat[]).map((m) => (
                    <button key={m} type="button" role="radio" aria-checked={s.podiumMat === m} onClick={() => set('podiumMat', m)} className={chip(s.podiumMat === m)}>{PODIUM_MATS[m]}</button>
                  ))}
                </div>
              </>
            )}
            {s.decor === 'cosy' && (
              <label className="flex items-center gap-2 text-[12px]">
                <input type="checkbox" checked={s.props} onChange={(e) => set('props', e.target.checked)} className="size-4 accent-[var(--color-accent)]" />
                Objets de décoration (plante, livres, vase, bougeoir)
              </label>
            )}
          </Section>

          <Section title="Lumière">
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Ambiance lumineuse">
              {(Object.keys(ENVS) as EnvPreset[]).map((e) => (
                <button key={e} type="button" role="radio" aria-checked={s.light.env === e} onClick={() => setLight({ env: e })} className={chip(s.light.env === e)}>{ENVS[e].label}</button>
              ))}
            </div>
            <Range label="Ambiance" value={s.light.envIntensity} min={0} max={2.5} step={0.05} onChange={(v) => setLight({ envIntensity: v })} format={(v) => `${Math.round(v * 100)} %`} />
            <Range label="Direction" value={s.light.rotation} min={-180} max={180} step={1} onChange={(v) => setLight({ rotation: v })} format={(v) => `${v}°`} />
            <Range label="Lumière principale" value={s.light.key} min={0} max={3} step={0.05} onChange={(v) => setLight({ key: v })} format={(v) => `${Math.round(v * 100)} %`} />
            <Range label="Température" value={s.light.kelvin} min={2700} max={9000} step={100} onChange={(v) => setLight({ kelvin: v })} format={(v) => `${v} K`} />
            <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Lumière d’appoint">
              <span className="mr-1 text-[12px] text-muted">Appoint</span>
              {(Object.keys(ACCENT_LABELS) as Accent[]).map((a) => (
                <button key={a} type="button" role="radio" aria-checked={s.light.accent === a} onClick={() => setLight({ accent: a })} className={chip(s.light.accent === a)}>{ACCENT_LABELS[a]}</button>
              ))}
            </div>
            {s.light.accent !== 'aucun' && (
              <Range label="Intensité d’appoint" value={s.light.accentIntensity} min={0} max={3} step={0.05} onChange={(v) => setLight({ accentIntensity: v })} format={(v) => `${Math.round(v * 100)} %`} />
            )}
          </Section>

          <Section title="Appareil photo">
            <Range label="Focale" value={s.focal} min={24} max={135} step={1} onChange={(v) => set('focal', v)} format={(v) => `${v} mm`} />
            <Range label="Ouverture" value={s.fStop} min={1.4} max={16} step={0.1} onChange={(v) => set('fStop', v)} format={(v) => `f/${v}`} />
            <p className="-mt-1 text-[11px] text-text-3">Petite ouverture (f/1.4–2.8) : arrière-plan flou. Grande (f/8–16) : tout est net.</p>
            <Range label="Exposition" value={s.exposure} min={0.4} max={2} step={0.05} onChange={(v) => set('exposure', v)} format={(v) => v.toFixed(2)} />
            <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Format de l’image">
              {ASPECTS.map((a) => (
                <button key={a} type="button" role="radio" aria-checked={s.aspect === a} onClick={() => set('aspect', a)} className={chip(s.aspect === a)}>{a}</button>
              ))}
            </div>
            <button type="button" onClick={() => setResetKey(String(Date.now()))} className={smallBtn + ' self-start'}>Recentrer la caméra</button>
          </Section>
        </aside>
      </div>

      <input ref={fileInput} type="file" accept="image/*" className="hidden" onChange={onFile} />
      {crop && photos[crop] && (
        <CropDialog
          src={photos[crop]!.src}
          quad={photos[crop]!.quad}
          title={`Recadrer : ${slotLabel(crop)}`}
          onClose={() => setCrop(null)}
          onDone={(quad) => {
            setPhotos((o) => ({ ...o, [crop]: { ...o[crop]!, quad } }))
            setCrop(null)
          }}
        />
      )}
    </div>
  )
}
