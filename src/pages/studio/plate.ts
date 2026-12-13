/**
 * Mises en scène sur photo (« plaques ») : à partir des 4 coins d'un objet de taille connue
 * repérés sur une photo, on retrouve la position et l'angle de l'appareil photo, puis on
 * pose les items 3D exactement à la place des objets d'origine.
 */
import * as THREE from 'three'
import type { Pt, Quad } from './imaging'

export type SlotKind = 'slab' | 'card' | 'booster' | 'box'

export const SLOT_LABELS: Record<SlotKind, string> = {
  slab: 'Slab',
  card: 'Carte nue',
  booster: 'Booster',
  box: 'Boîte',
}

/** Taille réelle (cm) de la face visible et épaisseur, par type d'emplacement. */
export const SLOT_SIZES: Record<SlotKind, { w: number; h: number; d: number }> = {
  slab: { w: 8.4, h: 13.5, d: 0.65 },
  card: { w: 6.3, h: 8.8, d: 0.035 },
  booster: { w: 7.4, h: 13.4, d: 0.5 },
  box: { w: 16.5, h: 19, d: 9 },
}

export type PlateSlot = {
  kind: SlotKind
  /** coins de la face visible sur la photo, en fraction de la largeur / hauteur (haut-gauche, haut-droit, bas-droit, bas-gauche) */
  quad: Quad
}

export type PlateLook = {
  env: string
  envRotation: number
  envIntensity: number
  exposure: number
  saturation: number
  warmth: number
  grain: number
  blur: number
}

export const DEFAULT_LOOK: PlateLook = {
  env: 'softbox',
  envRotation: 0,
  envIntensity: 1,
  exposure: 1,
  saturation: 1,
  warmth: 0,
  grain: 0.35,
  blur: 0.3,
}

/**
 * Masque de premier plan (« calque ») : zone de la photo détourée point par point
 * (câble, main, objet posé devant…) remise par-dessus les items.
 */
export type PlateMask = {
  id: string
  label: string
  /** contour, en fraction de la largeur / hauteur de la photo */
  points: Pt[]
  /** adoucissement du bord, de 0 (net) à 1 */
  feather: number
  hidden?: boolean
}

/** Adoucissement du bord d'un masque, en pixels de la photo (écart type du flou). */
export const featherPx = (m: PlateMask, W: number, H: number) => m.feather * Math.max(W, H) * 0.008

export type Plate = {
  id: string
  label: string
  image: { url: string; path: string; width: number; height: number }
  slots: PlateSlot[]
  /** masques de premier plan, du dessous vers le dessus */
  masks?: PlateMask[]
  look: PlateLook
  createdAt?: unknown
}

type M3 = number[] // matrice 3×3, ligne par ligne

const mul = (a: M3, b: M3): M3 => {
  const r: M3 = []
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r.push(a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j])
  return r
}

/** Homographie du carré unité (u, v ∈ [0, 1]) vers le quadrilatère q. */
function unitHomography(q: Quad): M3 {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3
  const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3
  const den = dx1 * dy2 - dx2 * dy1
  const g = (dx3 * dy2 - dx2 * dy3) / den
  const h = (dx1 * dy3 - dx3 * dy1) / den
  return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h, 1]
}

export type SolvedCamera = {
  fov: number // champ vertical (degrés)
  aspect: number
  matrix: THREE.Matrix4 // position + orientation (repère three : y vers le haut, sol en y = 0)
  /** focale en pixels (image de référence) */
  f: number
}

/**
 * Retrouve l'appareil photo à partir d'un rectangle de taille connue (w × h cm) posé à plat,
 * dont la face visible est à `lift` cm au-dessus du sol. `q` en pixels, image W × H.
 */
export function solveCamera(q: Quad, w: number, h: number, lift: number, W: number, H: number): SolvedCamera {
  const cx = W / 2, cy = H / 2
  // rectangle réel (X à droite, Y vers le haut de l'objet) → carré unité → photo → centré
  const S: M3 = [1 / w, 0, 0.5, 0, -1 / h, 0.5, 0, 0, 1]
  const T: M3 = [1, 0, -cx, 0, 1, -cy, 0, 0, 1]
  const Hc = mul(T, mul(unitHomography(q), S))
  const c = (k: number) => [Hc[k], Hc[3 + k], Hc[6 + k]]
  const h1 = c(0), h2 = c(1), h3 = c(2)

  // focale : colonnes orthogonales et de même longueur une fois « dé-projetées »
  const est: number[] = []
  const f1 = -(h1[0] * h2[0] + h1[1] * h2[1]) / (h1[2] * h2[2])
  if (Number.isFinite(f1) && f1 > 0) est.push(f1)
  const f2 = (h2[0] ** 2 + h2[1] ** 2 - h1[0] ** 2 - h1[1] ** 2) / (h1[2] ** 2 - h2[2] ** 2)
  if (Number.isFinite(f2) && f2 > 0) est.push(f2)
  const fb = 1.2 * Math.max(W, H) // repli (~40 mm) quand la vue est presque de face : la focale compte peu
  let f = est.length ? Math.sqrt(est.reduce((a, b) => a * b, 1) ** (1 / est.length)) : fb
  if (!(f > 0.4 * Math.max(W, H) && f < 8 * Math.max(W, H))) f = fb

  const kinv = (v: number[]) => new THREE.Vector3(v[0] / f, v[1] / f, v[2])
  let r1 = kinv(h1), r2 = kinv(h2)
  let t = kinv(h3)
  let lambda = 1 / ((r1.length() + r2.length()) / 2)
  if (t.z * lambda < 0) lambda = -lambda // l'objet doit être devant l'appareil
  r1 = r1.multiplyScalar(lambda).normalize()
  r2 = r2.multiplyScalar(lambda)
  t = t.multiplyScalar(lambda)
  const r3 = new THREE.Vector3().crossVectors(r1, r2).normalize()
  r2 = new THREE.Vector3().crossVectors(r3, r1).normalize()

  // R (monde → caméra), lignes = axes de la caméra exprimés dans le repère de l'objet
  const R = new THREE.Matrix3().set(r1.x, r2.x, r3.x, r1.y, r2.y, r3.y, r1.z, r2.z, r3.z)
  const Rt = R.clone().transpose()
  const C = t.clone().applyMatrix3(Rt).negate() // centre de l'appareil, repère de l'objet
  const camX = new THREE.Vector3(1, 0, 0).applyMatrix3(Rt)
  const camY = new THREE.Vector3(0, 1, 0).applyMatrix3(Rt) // vers le bas de l'image
  const camZ = new THREE.Vector3(0, 0, 1).applyMatrix3(Rt) // vers la scène

  // repère de l'objet (X, Y sur la table, Z vers le haut) → three (X, Z vers le haut, −Y)
  const toThree = (v: THREE.Vector3) => new THREE.Vector3(v.x, v.z, -v.y)
  // si l'appareil se retrouve « sous » la table, on retourne le repère
  const flip = C.z < 0 ? -1 : 1
  const fix = (v: THREE.Vector3) => toThree(new THREE.Vector3(v.x, v.y * flip, v.z * flip))
  const pos = fix(C).add(new THREE.Vector3(0, lift, 0))
  const m = new THREE.Matrix4().makeBasis(fix(camX), fix(camY).negate(), fix(camZ).negate())
  m.setPosition(pos)
  return { fov: (2 * Math.atan(H / 2 / f) * 180) / Math.PI, aspect: W / H, matrix: m, f }
}

/** Point de la photo (pixels) → point du plan horizontal y = height. */
export function backProject(p: Pt, cam: SolvedCamera, W: number, H: number, height: number) {
  const dir = new THREE.Vector3(p[0] - W / 2, -(p[1] - H / 2), -cam.f).normalize()
  const o = new THREE.Vector3().setFromMatrixPosition(cam.matrix)
  const rot = new THREE.Matrix4().extractRotation(cam.matrix)
  dir.applyMatrix4(rot)
  const k = (height - o.y) / dir.y
  return o.add(dir.multiplyScalar(k))
}

export type SlotPose = { x: number; z: number; angle: number; y: number }

/** Position et orientation d'un emplacement posé à plat (face visible à `height`). */
export function slotPose(q: Quad, cam: SolvedCamera, W: number, H: number, height: number): SlotPose {
  const P = q.map((p) => backProject(p, cam, W, H, height))
  const center = P.reduce((a, b) => a.add(b), new THREE.Vector3()).multiplyScalar(1 / 4)
  // direction « haut de l'objet » : du milieu du bord bas vers le milieu du bord haut
  const top = P[0].clone().add(P[1]).sub(P[2]).sub(P[3])
  // l'objet couché regarde vers −Z quand angle = 0
  const angle = Math.atan2(-top.x, -top.z)
  return { x: center.x, z: center.z, y: height, angle }
}

/** Convertit des coins en fraction de l'image en pixels. */
export const toPx = (q: Quad, W: number, H: number) => q.map(([x, y]) => [x * W, y * H]) as Quad
