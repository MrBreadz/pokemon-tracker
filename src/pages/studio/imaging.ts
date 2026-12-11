/**
 * Traitement des photos pour le studio : chargement, détection du produit,
 * redressement en perspective (4 coins → rectangle), bandes de côté, étiquette de slab.
 */
export type Pt = [number, number]
export type Quad = [Pt, Pt, Pt, Pt] // haut-gauche, haut-droit, bas-droit, bas-gauche

/** Charge une image distante en autorisant sa lecture par WebGL (CORS). */
export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.decoding = 'async'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('cors'))
    img.src = src
  })
}

export async function loadFile(file: Blob) {
  const url = URL.createObjectURL(file)
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
    // Réduit les photos de téléphone (12 Mpx) pour garder le studio fluide
    const s = Math.min(1, 2400 / Math.max(bmp.width, bmp.height))
    const c = document.createElement('canvas')
    c.width = Math.round(bmp.width * s)
    c.height = Math.round(bmp.height * s)
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
    bmp.close()
    return c
  } finally {
    URL.revokeObjectURL(url)
  }
}

export type Source = HTMLImageElement | HTMLCanvasElement
const sizeOf = (s: Source) => (s instanceof HTMLImageElement ? [s.naturalWidth, s.naturalHeight] : [s.width, s.height])

function pixels(src: Source, max = 400) {
  const [w0, h0] = sizeOf(src)
  const s = Math.min(1, max / Math.max(w0, h0))
  const w = Math.max(1, Math.round(w0 * s)), h = Math.max(1, Math.round(h0 * s))
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(src, 0, 0, w, h)
  return { data: ctx.getImageData(0, 0, w, h).data, w, h, s }
}

/** Repère le produit : tout ce qui diffère nettement de la couleur du fond (coins de la photo). */
export function autoQuad(src: Source): Quad {
  const [W, H] = sizeOf(src)
  // Petite image (le flou de la réduction efface le grain d'un fond en tissu)
  const { data, w, h, s } = pixels(src, 140)
  const at = (x: number, y: number) => { const i = (y * w + x) * 4; return [data[i], data[i + 1], data[i + 2]] }
  // Fond = médiane des pixels du pourtour ; seuil adapté à sa variation
  const border: number[][] = []
  for (let x = 0; x < w; x++) border.push(at(x, 0), at(x, h - 1))
  for (let y = 0; y < h; y++) border.push(at(0, y), at(w - 1, y))
  const bg = [0, 1, 2].map((k) => border.map((c) => c[k]).sort((a, b) => a - b)[border.length >> 1])
  const dist = (p: number[]) => Math.abs(p[0] - bg[0]) + Math.abs(p[1] - bg[1]) + Math.abs(p[2] - bg[2])
  const spread = border.map(dist).sort((a, b) => a - b)[Math.floor(border.length * 0.9)]
  const thr = Math.max(45, spread * 1.8)
  // Une ligne / colonne appartient au produit si assez de ses pixels sortent du fond
  const cols = new Array(w).fill(0), rows = new Array(h).fill(0)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (dist(at(x, y)) > thr) { cols[x]++; rows[y]++ }
  let x0 = w, y0 = h, x1 = -1, y1 = -1
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (cols[x] > h * 0.04 && rows[y] > w * 0.04) {
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
    }
  }
  // Rien trouvé, ou le produit remplit déjà la photo : on prend toute l'image
  if (x1 < 0 || (x1 - x0) * (y1 - y0) < w * h * 0.05) { x0 = 0; y0 = 0; x1 = w - 1; y1 = h - 1 }
  const X0 = Math.max(0, x0 / s), Y0 = Math.max(0, y0 / s), X1 = Math.min(W, (x1 + 1) / s), Y1 = Math.min(H, (y1 + 1) / s)
  return [[X0, Y0], [X1, Y0], [X1, Y1], [X0, Y1]]
}

/** Homographie qui envoie le carré unité (u, v) sur le quadrilatère q. */
function homography(q: Quad) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3
  const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3
  const den = dx1 * dy2 - dx2 * dy1
  const g = (dx3 * dy2 - dx2 * dy3) / den
  const h = (dx1 * dy3 - dx3 * dy1) / den
  const a = x1 - x0 + g * x1, b = x3 - x0 + h * x3, c = x0
  const d = y1 - y0 + g * y1, e = y3 - y0 + h * y3, f = y0
  return (u: number, v: number): Pt => {
    const z = g * u + h * v + 1
    return [(a * u + b * v + c) / z, (d * u + e * v + f) / z]
  }
}

/** Redresse la zone q de la photo en un rectangle aux proportions `aspect` (largeur / hauteur). */
export function warp(src: Source, q: Quad, aspect: number, maxSide = 1400): HTMLCanvasElement {
  const [W, H] = sizeOf(src)
  const inC = document.createElement('canvas')
  inC.width = W
  inC.height = H
  const ictx = inC.getContext('2d', { willReadFrequently: true })!
  ictx.drawImage(src, 0, 0)
  const sd = ictx.getImageData(0, 0, W, H).data
  const ow = aspect >= 1 ? maxSide : Math.round(maxSide * aspect)
  const oh = aspect >= 1 ? Math.round(maxSide / aspect) : maxSide
  const out = document.createElement('canvas')
  out.width = Math.max(2, ow)
  out.height = Math.max(2, oh)
  const octx = out.getContext('2d')!
  const img = octx.createImageData(out.width, out.height)
  const od = img.data
  const map = homography(q)
  for (let y = 0; y < out.height; y++) {
    for (let x = 0; x < out.width; x++) {
      let [sx, sy] = map((x + 0.5) / out.width, (y + 0.5) / out.height)
      sx = Math.min(W - 1.001, Math.max(0, sx - 0.5))
      sy = Math.min(H - 1.001, Math.max(0, sy - 0.5))
      const ix = sx | 0, iy = sy | 0, fx = sx - ix, fy = sy - iy
      const i00 = (iy * W + ix) * 4, i10 = i00 + 4, i01 = i00 + W * 4, i11 = i01 + 4
      const o = (y * out.width + x) * 4
      for (let k = 0; k < 3; k++) {
        od[o + k] = (sd[i00 + k] * (1 - fx) + sd[i10 + k] * fx) * (1 - fy) + (sd[i01 + k] * (1 - fx) + sd[i11 + k] * fx) * fy
      }
      od[o + 3] = 255
    }
  }
  octx.putImageData(img, 0, 0)
  return out
}

/** Face devinée à partir d'un bord de la face avant (la bande du bord est étirée). */
export function edgeStrip(front: HTMLCanvasElement, edge: 'left' | 'right' | 'top' | 'back', aspect: number) {
  const c = document.createElement('canvas')
  const size = 512
  c.width = aspect >= 1 ? size : Math.max(8, Math.round(size * aspect))
  c.height = aspect >= 1 ? Math.max(8, Math.round(size / aspect)) : size
  const ctx = c.getContext('2d')!
  const fw = front.width, fh = front.height
  const inset = Math.max(2, Math.round(Math.min(fw, fh) * 0.012))
  if (edge === 'left') ctx.drawImage(front, inset, 0, 1, fh, 0, 0, c.width, c.height)
  else if (edge === 'right') ctx.drawImage(front, fw - inset - 1, 0, 1, fh, 0, 0, c.width, c.height)
  else if (edge === 'top') ctx.drawImage(front, 0, inset, fw, 1, 0, 0, c.width, c.height)
  else {
    // Arrière : couleur moyenne de la face avant
    const t = document.createElement('canvas')
    t.width = t.height = 1
    const tctx = t.getContext('2d', { willReadFrequently: true })!
    tctx.drawImage(front, 0, 0, 1, 1)
    const [r, g, b] = tctx.getImageData(0, 0, 1, 1).data
    ctx.fillStyle = `rgb(${r},${g},${b})`
    ctx.fillRect(0, 0, c.width, c.height)
  }
  return c
}

/** Étiquette de slab générée (texte seulement, sans logo). */
export function slabLabel(l: { gradeur: string; note: string; nom: string; numero: string }, w = 1024, h = 300) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  const accent = l.gradeur === 'PSA' ? '#c8102e' : l.gradeur === 'CGC' ? '#1f4fa3' : l.gradeur === 'BGS' ? '#9a7b2f' : '#2f3ee8'
  ctx.fillStyle = '#fbfbf8'
  ctx.fillRect(0, 0, w, h)
  ctx.strokeStyle = accent
  ctx.lineWidth = 14
  ctx.strokeRect(7, 7, w - 14, h - 14)
  ctx.fillStyle = '#111'
  ctx.font = '600 50px Inter Variable, system-ui, sans-serif'
  ctx.textBaseline = 'top'
  const name = l.nom.length > 34 ? l.nom.slice(0, 33) + '…' : l.nom
  ctx.fillText(name, 40, 46)
  ctx.font = '500 38px Inter Variable, system-ui, sans-serif'
  ctx.fillStyle = '#444'
  if (l.numero) ctx.fillText(`#${l.numero}`, 40, 120)
  ctx.fillStyle = accent
  ctx.font = '800 64px Inter Variable, system-ui, sans-serif'
  ctx.fillText(l.gradeur.toUpperCase(), 40, 190)
  ctx.textAlign = 'right'
  ctx.fillStyle = '#111'
  ctx.font = '800 150px Inter Variable, system-ui, sans-serif'
  ctx.fillText(l.note || '—', w - 44, 60)
  return c
}

/** Texture de tissu (bruit fin) pour le fond velours. */
export function fabricNoise(size = 512) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const ctx = c.getContext('2d')!
  const img = ctx.createImageData(size, size)
  let seed = 7
  for (let i = 0; i < size * size; i++) {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    const v = 150 + ((seed / 4294967296) * 105) | 0
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v
    img.data[i * 4 + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  return c
}
