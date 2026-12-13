/**
 * Raccord de l'item avec la photo de fond : saturation, chaleur, flou et grain appliqués
 * à l'item seul (la photo garde son rendu d'origine). Le même calcul sert à l'aperçu
 * (filtre SVG) et à l'export (pixels), pour que l'export ressemble à l'aperçu.
 */
import { featherPx, type PlateLook, type PlateMask } from './plate'

/** Matrice couleur 3×3 (sRGB) : saturation puis chaleur (plus de rouge, moins de bleu). */
export function lookMatrix(l: PlateLook) {
  const s = l.saturation
  const sat = [
    0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s,
    0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s,
    0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s,
  ]
  const warm = [1 + 0.12 * l.warmth, 1 + 0.02 * l.warmth, 1 - 0.12 * l.warmth]
  return sat.map((v, i) => v * warm[Math.floor(i / 3)])
}

/** Valeurs pour <feColorMatrix type="matrix"> (4 lignes × 5 colonnes). */
export function svgMatrix(l: PlateLook) {
  const m = lookMatrix(l)
  return [m[0], m[1], m[2], 0, 0, m[3], m[4], m[5], 0, 0, m[6], m[7], m[8], 0, 0, 0, 0, 0, 1, 0].map((v) => +v.toFixed(4)).join(' ')
}

/** Flou en pixels pour une image de `width` pixels de large. */
export const blurPx = (l: PlateLook, width: number) => (l.blur * width) / 1000

/** Flou par boîtes (3 passages ≈ flou gaussien), sur les pixels prémultipliés. */
function boxBlur(d: Uint8ClampedArray, w: number, h: number, r: number) {
  if (r < 1) return
  const tmp = new Float32Array(d.length)
  const pass = (src: ArrayLike<number>, dst: Float32Array | Uint8ClampedArray, horizontal: boolean) => {
    const n = horizontal ? w : h, lines = horizontal ? h : w
    const step = horizontal ? 4 : w * 4
    for (let line = 0; line < lines; line++) {
      const base = horizontal ? line * w * 4 : line * 4
      for (let c = 0; c < 4; c++) {
        let acc = 0
        for (let k = -r; k <= r; k++) acc += src[base + Math.min(n - 1, Math.max(0, k)) * step + c]
        for (let i = 0; i < n; i++) {
          dst[base + i * step + c] = acc / (2 * r + 1)
          acc += src[base + Math.min(n - 1, i + r + 1) * step + c] - src[base + Math.max(0, i - r) * step + c]
        }
      }
    }
  }
  for (let k = 0; k < 3; k++) {
    pass(d, tmp, true)
    pass(tmp, d, false)
  }
}

/** Assemble la photo de fond et le calque des items (PNG transparent) en une image. */
export async function composite(plate: CanvasImageSource, items: Blob, look: PlateLook, W: number, H: number, masks: PlateMask[] = []) {
  const out = document.createElement('canvas')
  out.width = W
  out.height = H
  const ctx = out.getContext('2d')!
  ctx.drawImage(plate, 0, 0, W, H)

  const layer = document.createElement('canvas')
  layer.width = W
  layer.height = H
  const lctx = layer.getContext('2d', { willReadFrequently: true })!
  const bmp = await createImageBitmap(items)
  lctx.drawImage(bmp, 0, 0, W, H)
  bmp.close()

  // on ne traite que la zone occupée par les items
  const all = lctx.getImageData(0, 0, W, H).data
  let x0 = W, y0 = H, x1 = -1, y1 = -1
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (all[(y * W + x) * 4 + 3] > 0) {
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
    }
  }
  if (x1 >= 0) {
    const r = Math.round(blurPx(look, W) * 1.2)
    x0 = Math.max(0, x0 - r - 2); y0 = Math.max(0, y0 - r - 2)
    x1 = Math.min(W - 1, x1 + r + 2); y1 = Math.min(H - 1, y1 + r + 2)
    const w = x1 - x0 + 1, h = y1 - y0 + 1
    const img = lctx.getImageData(x0, y0, w, h)
    const d = img.data
    // prémultiplication (pour que le flou ne fasse pas de halo sombre au bord)
    for (let i = 0; i < d.length; i += 4) {
      const a = d[i + 3] / 255
      d[i] *= a; d[i + 1] *= a; d[i + 2] *= a
    }
    boxBlur(d, w, h, Math.round(blurPx(look, W) * 0.6))
    const m = lookMatrix(look)
    const g = look.grain * 38
    for (let i = 0; i < d.length; i += 4) {
      const a = d[i + 3]
      if (!a) continue
      const k = 255 / a
      const r0 = d[i] * k, g0 = d[i + 1] * k, b0 = d[i + 2] * k
      const n = (Math.random() - 0.5) * g
      const nr = m[0] * r0 + m[1] * g0 + m[2] * b0 + n
      const ng = m[3] * r0 + m[4] * g0 + m[5] * b0 + n
      const nb = m[6] * r0 + m[7] * g0 + m[8] * b0 + n
      d[i] = nr; d[i + 1] = ng; d[i + 2] = nb
    }
    lctx.putImageData(img, x0, y0)
    ctx.drawImage(layer, 0, 0)
  }
  drawForeground(ctx, plate, masks, W, H)
  const blob = await new Promise<Blob | null>((res) => out.toBlob(res, 'image/png'))
  if (!blob) throw new Error('export')
  return blob
}

/** Remet par-dessus les items les zones de la photo détourées comme premier plan. */
function drawForeground(ctx: CanvasRenderingContext2D, plate: CanvasImageSource, masks: PlateMask[], W: number, H: number) {
  const shown = masks.filter((m) => !m.hidden && m.points.length >= 3)
  if (!shown.length) return
  // masque (alpha) : chaque contour rempli, puis adouci
  const mask = document.createElement('canvas')
  mask.width = W
  mask.height = H
  const mctx = mask.getContext('2d', { willReadFrequently: true })!
  for (const m of shown) {
    const one = document.createElement('canvas')
    one.width = W
    one.height = H
    const octx = one.getContext('2d', { willReadFrequently: true })!
    octx.fillStyle = '#fff'
    octx.beginPath()
    m.points.forEach(([x, y], k) => (k ? octx.lineTo(x * W, y * H) : octx.moveTo(x * W, y * H)))
    octx.closePath()
    octx.fill()
    const r = Math.round(featherPx(m, W, H))
    if (r >= 1) {
      // zone du contour seulement, élargie de la marge du flou
      const xs = m.points.map((p) => p[0] * W), ys = m.points.map((p) => p[1] * H)
      const x0 = Math.max(0, Math.floor(Math.min(...xs)) - 3 * r), y0 = Math.max(0, Math.floor(Math.min(...ys)) - 3 * r)
      const x1 = Math.min(W, Math.ceil(Math.max(...xs)) + 3 * r), y1 = Math.min(H, Math.ceil(Math.max(...ys)) + 3 * r)
      if (x1 > x0 && y1 > y0) {
        const img = octx.getImageData(x0, y0, x1 - x0, y1 - y0)
        boxBlur(img.data, x1 - x0, y1 - y0, r)
        octx.putImageData(img, x0, y0)
      }
    }
    mctx.drawImage(one, 0, 0)
  }
  // photo d'origine découpée par le masque, posée par-dessus
  const fg = document.createElement('canvas')
  fg.width = W
  fg.height = H
  const fctx = fg.getContext('2d')!
  fctx.drawImage(plate, 0, 0, W, H)
  fctx.globalCompositeOperation = 'destination-in'
  fctx.drawImage(mask, 0, 0)
  ctx.drawImage(fg, 0, 0)
}
