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

/** Éclairage d'ambiance : vraies lumières photographiées à 360° (HDRI, Poly Haven, CC0). */
export type EnvPreset = 'softbox' | 'loft' | 'chaud' | 'neon' | 'cafe'
/** gain : compense les écarts de puissance entre les photos 360°. */
export const ENVS: Record<EnvPreset, { label: string; file: string; gain?: number }> = {
  softbox: { label: 'Studio softbox', file: 'studio_small_09' },
  loft: { label: 'Loft lumière du jour', file: 'photo_studio_loft_hall' },
  chaud: { label: 'Studio chaud', file: 'brown_photostudio_02' },
  neon: { label: 'Studio néon', file: 'neon_photostudio', gain: 0.45 },
  cafe: { label: 'Intérieur cosy', file: 'comfy_cafe' },
}

/** Lumières d'appoint ajoutées à l'ambiance. */
export type Accent = 'aucun' | 'bandeau' | 'contrejour' | 'lateral' | 'neon'
export const ACCENT_LABELS: Record<Accent, string> = {
  aucun: 'Aucune',
  bandeau: 'Bandeau LED',
  contrejour: 'Contre-jour',
  lateral: 'Latérale',
  neon: 'Néons',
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

export const RIGS: Record<Accent, Softbox[]> = {
  aucun: [],
  bandeau: [{ form: 'rect', pos: [0, 9, 3], scale: [14, 1.2], intensity: 7, color: null }],
  contrejour: [
    { form: 'rect', pos: [-6, 4, -6], scale: [2, 9], intensity: 6, color: null },
    { form: 'rect', pos: [6, 4, -6], scale: [2, 9], intensity: 6, color: null },
  ],
  lateral: [{ form: 'rect', pos: [-9, 4, 2], scale: [1.5, 7], intensity: 7, color: null }],
  neon: [
    { form: 'rect', pos: [-7, 3, -2], scale: [1.2, 9], intensity: 6, color: '#ff3d9a' },
    { form: 'rect', pos: [7, 3, -2], scale: [1.2, 9], intensity: 6, color: '#3d7bff' },
  ],
}

/** Décors prédéfinis. */
export type Decor = 'studio' | 'podiums' | 'cosy'
export const DECOR_LABELS: Record<Decor, string> = { studio: 'Studio', podiums: 'Podiums', cosy: 'Coin cosy' }

export type Palette = { label: string; bg: string; main: string; second: string }
export const PALETTES: Palette[] = [
  { label: 'Pêche', bg: '#efc7b3', main: '#f7dccd', second: '#e6a98f' },
  { label: 'Sauge', bg: '#c6d3bf', main: '#e3eadf', second: '#a3b79b' },
  { label: 'Lavande', bg: '#d3cdef', main: '#ebe8fa', second: '#b3a9e3' },
  { label: 'Sable', bg: '#e6d8c3', main: '#f3ebdf', second: '#cfba99' },
  { label: 'Nuit', bg: '#2a3150', main: '#3b4468', second: '#1f2540' },
]
export type PodiumMat = 'platre' | 'terrazzo' | 'marbre'
export const PODIUM_MATS: Record<PodiumMat, string> = { platre: 'Plâtre', terrazzo: 'Terrazzo', marbre: 'Marbre' }

export type Backdrop = { color: string; fabric: boolean }
export const BACKDROPS: { label: string; value: Backdrop }[] = [
  { label: 'Rose boîte lumineuse', value: { color: '#f0aa9c', fabric: false } },
  { label: 'Blanc', value: { color: '#f4f4f2', fabric: false } },
  { label: 'Gris', value: { color: '#9a9ca3', fabric: false } },
  { label: 'Velours noir', value: { color: '#151515', fabric: true } },
  { label: 'Bleu nuit', value: { color: '#1d2a4d', fabric: false } },
  { label: 'Lavande', value: { color: '#c9c2ee', fabric: false } },
]

/** Réglages conseillés à l'arrivée sur un décor. */
export function decorDefaults(d: Decor): Partial<StudioState> & { light: StudioState['light'] } {
  if (d === 'podiums') return { light: { env: 'loft', envIntensity: 1, rotation: 0, accent: 'aucun', accentIntensity: 1, key: 1.2, kelvin: 5200 }, fStop: 5.6 }
  if (d === 'cosy') return { light: { env: 'cafe', envIntensity: 0.9, rotation: 0, accent: 'aucun', accentIntensity: 1, key: 1.1, kelvin: 3600 }, fStop: 2.8 }
  return { light: { env: 'softbox', envIntensity: 1, rotation: 0, accent: 'bandeau', accentIntensity: 1, key: 0.8, kelvin: 5600 }, fStop: 4 }
}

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
  decor: Decor
  palette: number
  podiumMat: PodiumMat
  props: boolean
  light: { env: EnvPreset; envIntensity: number; rotation: number; accent: Accent; accentIntensity: number; key: number; kelvin: number }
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
  decor: 'studio',
  palette: 0,
  podiumMat: 'platre',
  props: true,
  light: { env: 'softbox', envIntensity: 1, rotation: 0, accent: 'bandeau', accentIntensity: 1, key: 1, kelvin: 5600 },
  focal: 70,
  fStop: 4,
  exposure: 1,
  aspect: '3:4',
}
