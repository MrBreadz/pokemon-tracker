/**
 * Studio photo (3.8, WIP) : réglages par défaut.
 * Unité de la scène : le centimètre.
 */

export type Dims = { w: number; h: number; d: number }
export type Face = 'front' | 'back' | 'left' | 'right' | 'top'
export const FACE_LABELS: Record<Face, string> = { front: 'Avant', back: 'Arrière', left: 'Gauche', right: 'Droite', top: 'Dessus' }
/** Proportions (largeur / hauteur) de chaque face d'une boîte. */
export const faceAspect = (f: Face, d: Dims) => (f === 'front' || f === 'back' ? d.w / d.h : f === 'top' ? d.w / d.d : d.d / d.h)

/** Dimensions approximatives (cm) par type de scellé : ajustables dans le studio. */
export function boxPreset(type: string, langue: string): Dims {
  const jap = langue === 'JAP' || langue === 'CHI' || langue === 'KOR'
  switch (type) {
    case 'ETB': return jap ? { w: 19, h: 13, d: 7 } : { w: 22.5, h: 19, d: 10 }
    case 'Display': return jap ? { w: 15.5, h: 9, d: 5.5 } : { w: 21, h: 14.5, d: 15 }
    case 'Booster': return { w: 7.5, h: 13.5, d: 0.8 }
    case 'Coffret': return { w: 28, h: 20, d: 8 }
    case 'Coffret Ultra Premium': return { w: 33, h: 25, d: 10 }
    case 'Bundle': return { w: 9, h: 15.5, d: 7 }
    case 'Tinbox': return { w: 12, h: 15, d: 7.5 }
    case 'Pokebox': return { w: 19, h: 12, d: 9 }
    case 'Duo pack':
    case 'Tri pack': return { w: 16, h: 25, d: 2.5 }
    default: return { w: 15, h: 15, d: 15 }
  }
}

/** Slab : dimensions extérieures (cm). */
export const SLAB: Dims = { w: 8.4, h: 13.5, d: 0.65 }

export type LightPreset = 'lightbox' | 'studio' | 'contrejour' | 'dramatique' | 'neon'
export const LIGHT_LABELS: Record<LightPreset, string> = {
  lightbox: 'Boîte lumineuse',
  studio: 'Studio doux',
  contrejour: 'Contre-jour',
  dramatique: 'Dramatique',
  neon: 'Néon',
}

export type Softbox = {
  form: 'rect' | 'circle' | 'ring'
  /** direction (la distance ne compte pas : l'éclairage est à l'infini) */
  pos: [number, number, number]
  scale: [number, number]
  intensity: number
  /** null = blanc (teinté par la température) */
  color: string | null
}

/** Chaque préréglage = une série de boîtes à lumière placées autour du produit. */
export const RIGS: Record<LightPreset, Softbox[]> = {
  lightbox: [
    { form: 'rect', pos: [0, 9, 3], scale: [14, 1.2], intensity: 9, color: null },
    { form: 'rect', pos: [0, 3, 9], scale: [12, 6], intensity: 1.6, color: null },
    { form: 'rect', pos: [-9, 3, 1], scale: [6, 8], intensity: 1.4, color: null },
    { form: 'rect', pos: [9, 3, 1], scale: [6, 8], intensity: 1.4, color: null },
  ],
  studio: [
    { form: 'rect', pos: [-6, 5, 5], scale: [5, 5], intensity: 4.5, color: null },
    { form: 'rect', pos: [7, 3, 4], scale: [4, 4], intensity: 1.4, color: null },
    { form: 'rect', pos: [0, 9, 0], scale: [6, 6], intensity: 1.8, color: null },
    { form: 'rect', pos: [3, 4, -8], scale: [3, 6], intensity: 2.5, color: null },
  ],
  contrejour: [
    { form: 'rect', pos: [-6, 4, -6], scale: [2, 9], intensity: 8, color: null },
    { form: 'rect', pos: [6, 4, -6], scale: [2, 9], intensity: 8, color: null },
    { form: 'rect', pos: [0, 2, 9], scale: [8, 4], intensity: 0.5, color: null },
  ],
  dramatique: [
    { form: 'rect', pos: [-9, 4, 2], scale: [1.5, 7], intensity: 9, color: null },
    { form: 'rect', pos: [4, 6, -7], scale: [1.5, 5], intensity: 2.5, color: null },
  ],
  neon: [
    { form: 'rect', pos: [-7, 3, -2], scale: [1.2, 9], intensity: 7, color: '#ff3d9a' },
    { form: 'rect', pos: [7, 3, -2], scale: [1.2, 9], intensity: 7, color: '#3d7bff' },
    { form: 'rect', pos: [0, 3, 9], scale: [8, 4], intensity: 0.8, color: null },
  ],
}

export type Backdrop = { color: string; fabric: boolean }
export const BACKDROPS: { label: string; value: Backdrop }[] = [
  { label: 'Rose boîte lumineuse', value: { color: '#f0aa9c', fabric: false } },
  { label: 'Blanc', value: { color: '#f4f4f2', fabric: false } },
  { label: 'Gris', value: { color: '#9a9ca3', fabric: false } },
  { label: 'Velours noir', value: { color: '#151515', fabric: true } },
  { label: 'Bleu nuit', value: { color: '#1d2a4d', fabric: false } },
  { label: 'Lavande', value: { color: '#c9c2ee', fabric: false } },
]

export type Aspect = '3:4' | '4:5' | '1:1' | '16:9'
export const ASPECTS: Aspect[] = ['3:4', '4:5', '1:1', '16:9']
export const aspectRatio = (a: Aspect) => { const [x, y] = a.split(':').map(Number); return x / y }

/** Température de couleur (K) → teinte RVB approximative. */
export function kelvin(k: number) {
  const t = k / 100
  const r = t <= 66 ? 255 : 329.7 * Math.pow(t - 60, -0.1332)
  const g = t <= 66 ? 99.47 * Math.log(t) - 161.1 : 288.1 * Math.pow(t - 60, -0.0755)
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5 * Math.log(t - 10) - 305
  const c = (v: number) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')
  return `#${c(r)}${c(g)}${c(b)}`
}

export type StudioState = {
  shape: 'box' | 'slab'
  dims: Dims
  film: boolean
  acrylic: boolean
  pose: 'debout' | 'aplat'
  slabMode: 'photo' | 'carte'
  label: { gradeur: string; note: string; nom: string; numero: string }
  rotation: number
  backdrop: Backdrop
  light: { preset: LightPreset; intensity: number; rotation: number; kelvin: number; ambient: number }
  focal: number
  fStop: number
  exposure: number
  aspect: Aspect
}

export const DEFAULT_STATE: StudioState = {
  shape: 'box',
  dims: { w: 22.5, h: 19, d: 10 },
  film: true,
  acrylic: false,
  pose: 'debout',
  slabMode: 'photo',
  label: { gradeur: 'PSA', note: '10', nom: '', numero: '' },
  rotation: -18,
  backdrop: BACKDROPS[0].value,
  light: { preset: 'lightbox', intensity: 1, rotation: 0, kelvin: 5600, ambient: 0.25 },
  focal: 70,
  fStop: 4,
  exposure: 1,
  aspect: '3:4',
}
