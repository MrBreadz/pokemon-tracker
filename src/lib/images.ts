import { deleteObject, getDownloadURL, ref, uploadBytes } from 'firebase/storage'
import { storage } from './firebase'
import type { ImageRef } from './types'

/** Redimensionne une image dans le navigateur et la convertit en WebP. */
async function toWebp(blob: Blob, maxSide: number, quality: number) {
  const bmp = await createImageBitmap(blob, { imageOrientation: 'from-image' })
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height))
  const w = Math.round(bmp.width * scale)
  const h = Math.round(bmp.height * scale)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, w, h)
  bmp.close()
  const out = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/webp', quality))
  if (!out) throw new Error('Conversion de l’image impossible')
  return { blob: out, width: w, height: h }
}

/**
 * Envoie une image dans Firebase Storage (pleine taille + miniature).
 * Un suffixe horodaté évite qu'un ancien cache affiche l'image précédente.
 */
export async function uploadItemImage(uid: string, kind: 'sealed' | 'graded', id: string, file: Blob): Promise<ImageRef> {
  if (!navigator.onLine) throw new Error('offline')
  const [full, thumb] = await Promise.all([toWebp(file, 1200, 0.82), toWebp(file, 400, 0.75)])
  const stamp = Date.now()
  const fullRef = ref(storage, `users/${uid}/${kind}/${id}/full-${stamp}.webp`)
  const thumbRef = ref(storage, `users/${uid}/${kind}/${id}/thumb-${stamp}.webp`)
  const meta = { contentType: 'image/webp', cacheControl: 'public, max-age=31536000' }
  await Promise.all([uploadBytes(fullRef, full.blob, meta), uploadBytes(thumbRef, thumb.blob, meta)])
  const [url, thumbUrl] = await Promise.all([getDownloadURL(fullRef), getDownloadURL(thumbRef)])
  return { url, thumbUrl, path: fullRef.fullPath, thumbPath: thumbRef.fullPath, width: full.width, height: full.height }
}

/**
 * Image depuis une URL : on essaie de la copier dans le stockage en ligne.
 * Beaucoup de sites l'interdisent (CORS) : on garde alors le lien externe.
 */
export async function imageFromUrl(uid: string, kind: 'sealed' | 'graded', id: string, url: string): Promise<ImageRef> {
  try {
    const res = await fetch(url, { mode: 'cors' })
    if (!res.ok) throw new Error(String(res.status))
    const blob = await res.blob()
    if (!blob.type.startsWith('image/')) throw new Error('pas une image')
    return await uploadItemImage(uid, kind, id, blob)
  } catch {
    return { externalUrl: url }
  }
}

export async function deleteItemImages(image: ImageRef | null | undefined) {
  if (!image || !('path' in image)) return
  await Promise.allSettled([deleteObject(ref(storage, image.path)), deleteObject(ref(storage, image.thumbPath))])
}

export const imageSrc = (image: ImageRef | null | undefined, size: 'thumb' | 'full' = 'thumb') =>
  !image ? null : 'externalUrl' in image ? image.externalUrl : size === 'thumb' ? image.thumbUrl : image.url
