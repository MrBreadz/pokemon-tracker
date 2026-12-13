import { lazy, Suspense, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { useAuth } from '../../lib/auth'
import { useCollections } from '../../lib/data/collections'
import { deletePlate, deletePlateImage, newPlateId, savePlate, updatePlate, uploadPlateImage, usePlates } from '../../lib/data/plates'
import { imageSrc } from '../../lib/images'
import CropDialog from './CropDialog'
import { autoQuad, loadFile, loadImage, warp, type Quad, type Source } from './imaging'
import { blurPx, composite, svgMatrix } from './look'
import PlateEditor, { type PlateDraft } from './PlateEditor'
import { DEFAULT_LOOK, featherPx, SLOT_LABELS, SLOT_SIZES, type Plate, type PlateLook, type PlateMask, type SlotKind } from './plate'
import { ENVS, type EnvPreset } from './presets'
import type { RenderApi } from './Scene'
import { chip, Range, SceneBoundary, Section, smallBtn } from './ui'

const MockupScene = lazy(() => import('./MockupScene'))
const SAMPLES = 300

type Pick = { key: string; name: string; src: Source; quad: Quad }

const slug = (s: string) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

/**
 * Mises en scène prédéfinies : une photo de décor, des emplacements calés une fois pour
 * toutes, et on choisit seulement les items à y poser. L'appareil photo ne bouge pas.
 */
export default function MockupMode() {
  const { user } = useAuth()
  const uid = user?.uid
  const plates = usePlates(uid)
  const { sealed, graded } = useCollections()
  const [plateId, setPlateId] = useState<string | null>(null)
  const plate = plates?.find((p) => p.id === plateId) ?? plates?.[0] ?? null

  const [editing, setEditing] = useState<'new' | 'edit' | null>(null)
  const [picks, setPicks] = useState<Record<string, Record<number, Pick>>>({})
  const [crop, setCrop] = useState<number | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [look, setLookState] = useState<PlateLook>(DEFAULT_LOOK)

  const [finalRender, setFinal] = useState(false)
  const [progress, setProgress] = useState({ n: 0, ready: false })
  const [dpr, setDpr] = useState(() => Math.min(2, window.devicePixelRatio || 1))
  const [lost, setLost] = useState(false)
  const [canvasKey, setCanvasKey] = useState(0)
  const [exporting, setExporting] = useState(false)
  const apiRef = useRef<RenderApi | null>(null)
  const stage = useRef<HTMLDivElement>(null)
  const fileFor = useRef(0)
  const fileInput = useRef<HTMLInputElement>(null)
  const filterId = 'mk' + useId().replace(/:/g, '')
  const [stageW, setStageW] = useState(600)

  // réglages de rendu de la scène : affichés tout de suite, enregistrés peu après
  useEffect(() => {
    if (plate) setLookState({ ...DEFAULT_LOOK, ...plate.look })
    setFinal(false)
    setNotice(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plate?.id])
  const saveTimer = useRef<number | undefined>(undefined)
  const setLook = (patch: Partial<PlateLook>) => {
    const next = { ...look, ...patch }
    setLookState(next)
    if (!uid || !plate) return
    window.clearTimeout(saveTimer.current)
    const id = plate.id
    saveTimer.current = window.setTimeout(() => updatePlate(uid, id, { look: next }).catch(() => {}), 700)
  }

  useEffect(() => {
    const el = stage.current
    if (!el) return
    const ro = new ResizeObserver(() => setStageW(el.clientWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [plate?.id])

  const livePlate = useMemo(() => (plate ? { ...plate, look } : null), [plate, look])
  const current = useMemo(() => (plate && picks[plate.id]) || {}, [plate, picks])

  // seuls la forme des emplacements et les items choisis comptent : un réglage enregistré
  // (nouvel objet « plate » renvoyé par Firestore) ne recalcule pas les images
  const slotKinds = plate?.slots.map((s) => s.kind).join(',') ?? ''
  const textures = useMemo(() => {
    const out: Record<number, HTMLCanvasElement | undefined> = {}
    slotKinds.split(',').forEach((kind, i) => {
      const p = current[i]
      const size = SLOT_SIZES[kind as SlotKind]
      if (p && size) out[i] = warp(p.src, p.quad, size.w / size.h, 1600)
    })
    return out
  }, [slotKinds, current])

  /* ---------- Items ---------- */
  const options = useCallback((kind: SlotKind) => {
    if (kind === 'booster') return sealed.filter((x) => x.image && x.type === 'Booster').map((x) => ({ key: `sealed:${x.id}`, name: x.nom, image: x.image }))
    if (kind === 'box') return sealed.filter((x) => x.image && x.type !== 'Booster').map((x) => ({ key: `sealed:${x.id}`, name: x.nom, image: x.image }))
    return graded.filter((x) => x.image).map((x) => ({ key: `graded:${x.id}`, name: x.nom, image: x.image }))
  }, [sealed, graded])

  const setPick = (i: number, p: Pick | null) => {
    if (!plate) return
    setPicks((o) => {
      const cur = { ...(o[plate.id] ?? {}) }
      if (p) cur[i] = p
      else delete cur[i]
      return { ...o, [plate.id]: cur }
    })
  }

  async function chooseItem(i: number, key: string) {
    if (!plate) return
    setNotice(null)
    if (!key) return setPick(i, null)
    const opt = options(plate.slots[i].kind).find((o) => o.key === key)
    const url = imageSrc(opt?.image, 'full')
    if (!opt || !url) return
    try {
      const img = await loadImage(url)
      setPick(i, { key, name: opt.name, src: img, quad: autoQuad(img) })
      // une carte nue se découpe dans la photo du slab : on ouvre directement le recadrage
      if (plate.slots[i].kind === 'card') setCrop(i)
    } catch {
      setNotice('cors')
    }
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const i = fileFor.current
    try {
      const c = await loadFile(file)
      setPick(i, { key: 'fichier', name: file.name.replace(/\.[^.]+$/, ''), src: c, quad: autoQuad(c) })
      setNotice(null)
      setCrop(i)
    } catch {
      setNotice('file')
    }
  }

  /* ---------- Scènes ---------- */
  async function saveDraft(d: PlateDraft) {
    if (!uid) return
    if (editing === 'new' || !plate) {
      if (!d.file) return
      const id = newPlateId(uid)
      const image = await uploadPlateImage(uid, id, d.file)
      await savePlate(uid, { id, label: d.label, image, slots: d.slots, masks: d.masks, look: DEFAULT_LOOK })
      setPlateId(id)
    } else {
      const patch: Partial<Plate> = { label: d.label, slots: d.slots, masks: d.masks }
      if (d.file) patch.image = await uploadPlateImage(uid, plate.id, d.file)
      await updatePlate(uid, plate.id, patch)
      if (d.file) await deletePlateImage(plate.image.path)
      setPicks((o) => ({ ...o, [plate.id]: {} }))
    }
    setEditing(null)
  }

  async function removePlate() {
    if (!uid || !plate) return
    if (!window.confirm(`Supprimer la mise en scène « ${plate.label} » ? La photo de fond sera effacée.`)) return
    setEditing(null)
    try {
      await deletePlate(uid, plate)
      setPlateId(null)
    } catch (e) {
      console.error(e)
      window.alert('La suppression a échoué. Réessaie.')
    }
  }

  /* ---------- Rendu et export ---------- */
  const W = plate?.image.width ?? 1, H = plate?.image.height ?? 1
  function startFinal() {
    const r = stage.current?.getBoundingClientRect()
    if (!r) return
    const mobile = window.matchMedia('(max-width: 767px)').matches
    const testLong = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('long')) : 0
    const long = testLong || Math.min(Math.max(W, H), mobile ? 1600 : 3000)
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
  const onRenderError = useCallback(() => {
    setFinal(false)
    setDpr(Math.min(2, window.devicePixelRatio || 1))
    setNotice('render')
  }, [])

  async function exportPng() {
    if (!apiRef.current || !plate) return
    setExporting(true)
    setNotice(null)
    try {
      let bg: HTMLImageElement
      try {
        bg = await loadImage(plate.image.url)
      } catch {
        setNotice('cors-plate')
        return
      }
      const items = await apiRef.current.snapshot(Math.max(W, H))
      const blob = await composite(bg, items, look, W, H, plate.masks ?? [])
      const names = Object.values(current).map((p) => p.name)
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `mise-en-scene-${slug([plate.label, ...names].join(' ')).slice(0, 80) || 'image'}.png`
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 2000)
    } finally {
      setExporting(false)
    }
  }

  useEffect(() => () => setFinal(false), [])

  /* ---------- Affichage ---------- */
  if (plates === null) return <p className="glass p-6 text-sm text-text-2">Chargement des mises en scène…</p>

  const editor = editing && (
    <PlateEditor
      plate={editing === 'edit' ? plate : null}
      onSave={saveDraft}
      onDelete={editing === 'edit' ? removePlate : undefined}
      onClose={() => setEditing(null)}
    />
  )

  if (!plate || !livePlate) {
    return (
      <div className="glass mt-6 grid place-items-center gap-3 p-10 text-center">
        <p className="text-base font-semibold">Aucune mise en scène pour l’instant</p>
        <p className="max-w-md text-sm text-text-2">
          Une mise en scène, c’est une photo de décor (bureau, tissu…) où tu indiques une fois où se trouvent les objets. Ensuite, il suffit de choisir les items à y poser.
        </p>
        <button type="button" onClick={() => setEditing('new')} className="btn-primary mt-2 h-10 px-5 text-sm">Créer ma première mise en scène</button>
        {editor}
      </div>
    )
  }

  const ratio = W / H
  const locked = finalRender
  const filled = plate.slots.every((_, i) => current[i])
  const cssBlur = blurPx(look, stageW)

  return (
    <div className="mt-6 grid gap-5 [--sh:34svh] lg:grid-cols-[minmax(0,1fr)_360px] lg:[--sh:72vh]">
      <svg width="0" height="0" className="absolute" aria-hidden="true">
        <filter id={filterId} colorInterpolationFilters="sRGB" x="0" y="0" width="100%" height="100%">
          <feColorMatrix type="matrix" values={svgMatrix(look)} result="col" />
          <feGaussianBlur in="col" stdDeviation={cssBlur * 0.6} result="soft" />
          <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves={1} seed={3} result="noise" />
          <feColorMatrix in="noise" type="matrix" values={`0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0 0.5  0.33 0.33 0.33 0 -0.5`} result="mono" />
          <feComponentTransfer in="mono" result="grain">
            <feFuncA type="linear" slope={look.grain * 1.6} />
          </feComponentTransfer>
          <feComposite in="grain" in2="soft" operator="in" result="grainIn" />
          <feBlend in="grainIn" in2="soft" mode="overlay" />
        </filter>
      </svg>

      <div className="flex min-w-0 flex-col gap-3 max-lg:contents lg:sticky lg:top-4 lg:self-start">
        <div className="glass grid place-items-center overflow-hidden p-2 max-lg:sticky max-lg:top-2 max-lg:z-20 max-lg:bg-surface-solid md:p-3">
          <div
            ref={stage}
            className="relative overflow-hidden rounded-[16px] bg-[#111]"
            style={{ aspectRatio: String(ratio), width: `min(100%, calc(var(--sh) * ${ratio}))` }}
          >
            <img src={plate.image.url} alt="" className="absolute inset-0 size-full" draggable={false} />
            <div className="absolute inset-0" style={{ filter: finalRender ? undefined : `url(#${filterId})` }}>
              <SceneBoundary key={canvasKey + plate.id} onCrash={onLost}>
                <Suspense fallback={null}>
                  <MockupScene
                    plate={livePlate}
                    textures={textures}
                    finalRender={finalRender}
                    samples={SAMPLES}
                    dpr={dpr}
                    onProgress={onProgress}
                    onError={onRenderError}
                    onLost={onLost}
                    apiRef={apiRef}
                  />
                </Suspense>
              </SceneBoundary>
            </div>
            <ForegroundMasks url={plate.image.url} W={W} H={H} masks={plate.masks ?? []} />
            {lost && (
              <div className="absolute inset-0 grid place-items-center bg-[#0b0d18]/80 p-6 text-center text-white">
                <div>
                  <p className="text-sm font-semibold">L’aperçu 3D s’est interrompu</p>
                  <button type="button" onClick={() => { setLost(false); setDpr(Math.min(2, window.devicePixelRatio || 1)); setCanvasKey((k) => k + 1) }} className="btn-primary mt-4 h-10 px-5 text-[13px]">Relancer l’aperçu</button>
                </div>
              </div>
            )}
            {finalRender && (
              <div className="pointer-events-none absolute inset-x-3 top-3 flex items-center gap-2 rounded-full bg-[#0b0d18]/65 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur" role="status">
                {!progress.ready ? 'Préparation du rendu…' : progress.n >= SAMPLES ? 'Rendu terminé' : `Rendu en cours · ${progress.n} / ${SAMPLES}`}
                <span className="h-1 flex-1 overflow-hidden rounded-full bg-white/20">
                  <span className="block h-full bg-white transition-[width]" style={{ width: `${Math.min(100, (progress.n / SAMPLES) * 100)}%` }} />
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="glass flex flex-wrap items-center gap-2 p-3">
          {!finalRender ? (
            <>
              <button type="button" onClick={startFinal} disabled={!filled} className="btn-primary h-10 px-5 text-[13px] disabled:opacity-50">Rendu final</button>
              <span className="text-[11px] text-text-3">{W} × {H} px</span>
              <span className="flex-1" />
              <button type="button" onClick={exportPng} disabled={exporting} className={smallBtn + ' h-10 px-4'}>Exporter l’aperçu</button>
            </>
          ) : (
            <>
              <button type="button" onClick={exportPng} disabled={exporting || !progress.ready} className="btn-primary h-10 px-5 text-[13px] disabled:opacity-50">
                {progress.n >= SAMPLES ? 'Exporter en PNG' : 'Exporter maintenant'}
              </button>
              <button type="button" onClick={stopFinal} className={smallBtn + ' h-10 px-4'}>Retour à l’aperçu</button>
            </>
          )}
        </div>
        <p className="hidden px-1 text-[11px] text-text-3 lg:block">L’angle de vue est celui de la photo : seuls les items changent.</p>
      </div>

      <aside className={`glass h-fit overflow-hidden ${locked ? 'pointer-events-none opacity-60' : ''}`} aria-label="Réglages de la mise en scène">
        <Section
          title="Mise en scène"
          aside={
            <div className="flex gap-1.5">
              <button type="button" onClick={() => setEditing('edit')} className={smallBtn}>Modifier</button>
              <button
                type="button"
                onClick={removePlate}
                aria-label={`Supprimer la mise en scène « ${plate.label} »`}
                title="Supprimer cette mise en scène"
                className={smallBtn + ' hover:!border-negative/40 hover:!bg-negative/10 hover:!text-negative'}
              >
                Supprimer
              </button>
            </div>
          }
        >
          <div className="grid grid-cols-3 gap-2">
            {plates.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={p.id === plate.id}
                onClick={() => setPlateId(p.id)}
                className={`group flex flex-col gap-1 rounded-xl p-1 text-left transition ${p.id === plate.id ? 'bg-accent-soft ring-2 ring-accent' : 'hover:bg-accent-soft/60'}`}
              >
                <img src={p.image.url} alt="" className="aspect-[4/5] w-full rounded-lg object-cover" loading="lazy" />
                <span className="truncate px-0.5 text-[11px] font-medium">{p.label}</span>
              </button>
            ))}
            <button
              type="button"
              onClick={() => setEditing('new')}
              className="flex aspect-[4/5] flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-edge text-[11px] font-medium text-muted hover:border-accent/50 hover:text-accent"
            >
              <span className="text-lg leading-none">+</span>
              Nouvelle
            </button>
          </div>
        </Section>

        <Section title={plate.slots.length > 1 ? 'Items' : 'Item'}>
          {plate.slots.map((slot, i) => {
            const p = current[i]
            const opts = options(slot.kind)
            return (
              <div key={i} className="flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  {plate.slots.length > 1 && <span className="grid size-5 shrink-0 place-items-center rounded-full bg-accent text-[10px] font-bold text-white">{i + 1}</span>}
                  <span className="text-[12px] font-medium">{SLOT_LABELS[slot.kind]}</span>
                  <span className="flex-1" />
                  {p && <button type="button" onClick={() => setCrop(i)} className={smallBtn}>Recadrer</button>}
                </div>
                <select
                  aria-label={`Item de l’emplacement ${i + 1}`}
                  value={p && p.key !== 'fichier' ? p.key : ''}
                  onChange={(e) => chooseItem(i, e.target.value)}
                  className="h-9 rounded-xl border border-edge bg-tile px-2 text-[12px]"
                >
                  <option value="">{p?.key === 'fichier' ? `Photo importée : ${p.name}` : opts.length ? 'Choisir dans la collection…' : 'Aucun item avec photo'}</option>
                  {opts.map((o) => <option key={o.key} value={o.key}>{o.name}</option>)}
                </select>
                <button type="button" onClick={() => { fileFor.current = i; fileInput.current?.click() }} className={smallBtn + ' self-start'}>
                  Importer une photo
                </button>
              </div>
            )
          })}
          {notice === 'cors' && (
            <p className="rounded-xl bg-warn-soft px-3 py-2 text-[12px] text-warn-strong">
              Cette photo de la collection ne peut pas encore être lue par la 3D (réglage « CORS » du stockage pas encore fait). Importe la photo depuis ton appareil.
            </p>
          )}
          {notice === 'file' && <p className="rounded-xl bg-warn-soft px-3 py-2 text-[12px] text-warn-strong">Cette image n’a pas pu être ouverte.</p>}
        </Section>

        <Section title="Raccord avec la photo">
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Lumière">
            {(Object.keys(ENVS) as EnvPreset[]).map((e) => (
              <button key={e} type="button" role="radio" aria-checked={look.env === e} onClick={() => setLook({ env: e })} className={chip(look.env === e)}>{ENVS[e].label}</button>
            ))}
          </div>
          <Range label="Direction" value={look.envRotation} min={-180} max={180} step={1} onChange={(v) => setLook({ envRotation: v })} format={(v) => `${v}°`} />
          <Range label="Lumière" value={look.envIntensity} min={0.1} max={3} step={0.05} onChange={(v) => setLook({ envIntensity: v })} format={(v) => `${Math.round(v * 100)} %`} />
          <Range label="Exposition" value={look.exposure} min={0.3} max={2.5} step={0.05} onChange={(v) => setLook({ exposure: v })} format={(v) => v.toFixed(2)} />
          <Range label="Saturation" value={look.saturation} min={0} max={1.6} step={0.05} onChange={(v) => setLook({ saturation: v })} format={(v) => `${Math.round(v * 100)} %`} />
          <Range label="Chaleur" value={look.warmth} min={-1} max={1} step={0.05} onChange={(v) => setLook({ warmth: v })} format={(v) => (v > 0 ? `+${v.toFixed(2)}` : v.toFixed(2))} />
          <Range label="Grain" value={look.grain} min={0} max={1} step={0.05} onChange={(v) => setLook({ grain: v })} format={(v) => `${Math.round(v * 100)} %`} />
          <Range label="Flou" value={look.blur} min={0} max={3} step={0.05} onChange={(v) => setLook({ blur: v })} format={(v) => v.toFixed(2)} />
          <p className="text-[11px] text-text-3">Ces réglages ne touchent que les items, pour qu’ils se fondent dans la photo. Ils sont enregistrés avec la mise en scène.</p>
          {notice === 'render' && <p className="rounded-xl bg-warn-soft px-3 py-2 text-[12px] text-warn-strong">Le rendu final n’a pas pu démarrer sur cet appareil. L’export de l’aperçu reste disponible.</p>}
          {notice === 'cors-plate' && (
            <p className="rounded-xl bg-warn-soft px-3 py-2 text-[12px] text-warn-strong">
              L’export a besoin du réglage « CORS » du stockage (une seule fois, voir les instructions de Claude). L’aperçu fonctionne déjà.
            </p>
          )}
        </Section>
      </aside>

      <input ref={fileInput} type="file" accept="image/*" className="hidden" onChange={onFile} />
      {crop !== null && current[crop] && (
        <CropDialog
          src={current[crop].src}
          quad={current[crop].quad}
          title={`Recadrer : ${SLOT_LABELS[plate.slots[crop].kind]}`}
          onDone={(q) => {
            setPick(crop, { ...current[crop], quad: q })
            setCrop(null)
          }}
          onClose={() => setCrop(null)}
        />
      )}
      {editor}
    </div>
  )
}

/** Éléments de premier plan : les zones détourées de la photo, remises par-dessus les items. */
function ForegroundMasks({ url, W, H, masks }: { url: string; W: number; H: number; masks: PlateMask[] }) {
  const id = 'fg' + useId().replace(/:/g, '')
  const shown = masks.filter((m) => !m.hidden && m.points.length >= 3)
  if (!shown.length) return null
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="pointer-events-none absolute inset-0 size-full" aria-hidden="true">
      <defs>
        {shown.map((m, i) => (
          <filter key={m.id} id={`${id}-f${i}`} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation={featherPx(m, W, H)} />
          </filter>
        ))}
        <mask id={`${id}-m`} maskUnits="userSpaceOnUse" x={0} y={0} width={W} height={H}>
          {shown.map((m, i) => (
            <polygon
              key={m.id}
              points={m.points.map(([x, y]) => `${x * W},${y * H}`).join(' ')}
              fill="#fff"
              filter={m.feather > 0 ? `url(#${id}-f${i})` : undefined}
            />
          ))}
        </mask>
      </defs>
      <image href={url} x={0} y={0} width={W} height={H} preserveAspectRatio="none" mask={`url(#${id}-m)`} />
    </svg>
  )
}
