/**
 * Loupe affichée pendant qu'on déplace un point : la photo agrandie autour du point,
 * avec une croix au centre, placée au-dessus du doigt (en dessous près du bord haut).
 */
export default function Loupe({ src, x, y, boxW, boxH, zoom = 3, size = 116, color = '#2f3ee8' }: {
  /** image affichée dans la loupe (même cadrage que la zone d'édition) */
  src: string
  /** position du point, en fraction de la largeur / hauteur */
  x: number
  y: number
  /** taille affichée de la zone d'édition, en pixels écran */
  boxW: number
  boxH: number
  zoom?: number
  size?: number
  color?: string
}) {
  const px = x * boxW, py = y * boxH
  const gap = 34
  const above = py - gap - size >= -24
  const top = above ? py - gap - size : py + gap
  const left = Math.min(boxW - size / 2 + 12, Math.max(size / 2 - 12, px)) - size / 2
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute z-10 overflow-hidden rounded-full border-[3px] border-white bg-[#111] shadow-[0_6px_22px_rgba(10,12,24,.45)]"
      style={{
        width: size,
        height: size,
        left,
        top,
        backgroundImage: `url("${src}")`,
        backgroundRepeat: 'no-repeat',
        backgroundSize: `${boxW * zoom}px ${boxH * zoom}px`,
        backgroundPosition: `${size / 2 - px * zoom}px ${size / 2 - py * zoom}px`,
      }}
    >
      <svg viewBox="0 0 100 100" className="absolute inset-0 size-full">
        <path d="M50 30V44M50 56V70M30 50H44M56 50H70" stroke="#fff" strokeWidth={3.4} strokeLinecap="round" />
        <path d="M50 30V44M50 56V70M30 50H44M56 50H70" stroke={color} strokeWidth={1.6} strokeLinecap="round" />
        <circle cx={50} cy={50} r={1.6} fill={color} stroke="#fff" strokeWidth={0.8} />
      </svg>
    </div>
  )
}
