import { useState } from 'react'
import { imageSrc } from '../../lib/images'
import type { ImageRef } from '../../lib/types'

/** Image d'un item avec repli propre si absente ou cassée. */
export default function ItemImage({ image, size = 'thumb', className = '', alt = '' }: {
  image: ImageRef | null | undefined
  size?: 'thumb' | 'full'
  className?: string
  alt?: string
}) {
  const [broken, setBroken] = useState(false)
  const src = imageSrc(image, size)
  if (!src || broken) {
    return (
      <div className={`grid place-items-center bg-text/5 text-text-3 ${className}`} aria-label="Pas d’image">
        <svg width="40%" height="40%" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <circle cx="9" cy="9" r="2" />
          <path d="m21 15-5-5L5 21" />
        </svg>
      </div>
    )
  }
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setBroken(true)}
      className={`bg-[#ffffff] object-contain ${className}`}
    />
  )
}
