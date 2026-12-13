import { useId, useMemo } from 'react'
import type { Finish, OpacityLevel } from '../data/types'
import type { NailShape } from '../lib/preferences'
import { darken, lighten, mixHex } from '../lib/color'
import { usePreferences } from '../lib/preferences'

/**
 * Glossy nail-shaped swatch drawn in SVG. It's an illustration of the bottle
 * colour and finish, not a physically accurate render.
 */

const VIEW_W = 60
const VIEW_H = 90

export const NAIL_PATHS: Record<NailShape, string> = {
  almond: 'M30 3 C44 3 52 22 52 42 L52 75 Q52 87 40 87 L20 87 Q8 87 8 75 L8 42 C8 22 16 3 30 3 Z',
  oval: 'M30 5 C46 5 52 17 52 32 L52 75 Q52 87 40 87 L20 87 Q8 87 8 75 L8 32 C8 17 14 5 30 5 Z',
  squoval: 'M16 5 L44 5 Q52 5 52 14 L52 75 Q52 87 40 87 L20 87 Q8 87 8 75 L8 14 Q8 5 16 5 Z',
  square: 'M10 5 L50 5 Q52 5 52 7 L52 75 Q52 87 40 87 L20 87 Q8 87 8 75 L8 7 Q8 5 10 5 Z',
  coffin: 'M19 3 L41 3 L52 38 L52 75 Q52 87 40 87 L20 87 Q8 87 8 75 L8 38 Z',
  stiletto: 'M30 1 C38 12 52 28 52 50 L52 75 Q52 87 40 87 L20 87 Q8 87 8 75 L8 50 C8 28 22 12 30 1 Z',
}

const NAIL_BED = '#F0D2C8'

const OPACITY_ALPHA: Record<OpacityLevel, number> = {
  sheer: 0.45,
  'semi-sheer': 0.66,
  buildable: 0.84,
  opaque: 1,
}

/** Small deterministic PRNG so sparkle positions don't jump between renders. */
function rng(seedStr: string) {
  let h = 2166136261
  for (let i = 0; i < seedStr.length; i++) h = Math.imul(h ^ seedStr.charCodeAt(i), 16777619)
  return () => {
    h ^= h << 13
    h ^= h >>> 17
    h ^= h << 5
    return ((h >>> 0) % 10000) / 10000
  }
}

export interface NailSwatchProps {
  hex: string
  finish?: Finish
  opacity?: OpacityLevel
  secondaryHex?: string
  shape?: NailShape
  /** Rendered width in px; height is 1.5× */
  size?: number
  className?: string
  title?: string
  tilt?: number
}

export function NailSwatch({
  hex,
  finish = 'creme',
  opacity = 'opaque',
  secondaryHex,
  shape,
  size = 56,
  className,
  title,
  tilt = 0,
}: NailSwatchProps) {
  const [prefs] = usePreferences()
  const nailShape = shape ?? prefs.nailShape
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const id = (s: string) => `${s}-${uid}`

  // Jelly/sheer finishes always let the nail bed through, regardless of the opacity field.
  const alpha =
    finish === 'sheer' ? Math.min(OPACITY_ALPHA[opacity], 0.5) : finish === 'jelly' ? Math.min(OPACITY_ALPHA[opacity], 0.8) : OPACITY_ALPHA[opacity]
  const second = secondaryHex ?? lighten(hex, 0.55)

  const sparkles = useMemo(() => {
    if (finish !== 'glitter' && finish !== 'shimmer') return []
    const rand = rng(hex + finish + (secondaryHex ?? ''))
    const count = finish === 'glitter' ? 26 : 70
    return Array.from({ length: count }, () => ({
      x: 6 + rand() * 48,
      y: 2 + rand() * 86,
      r: finish === 'glitter' ? 0.9 + rand() * 2.1 : 0.35 + rand() * 0.55,
      o: 0.45 + rand() * 0.55,
      white: rand() > (finish === 'glitter' ? 0.55 : 0.4),
      rot: rand() * 60,
    }))
  }, [finish, hex, secondaryHex])

  const path = NAIL_PATHS[nailShape]
  const edge = darken(hex, finish === 'jelly' ? 0.35 : 0.22)

  return (
    <svg
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      width={size}
      height={size * 1.5}
      className={className}
      role="img"
      aria-label={title ?? `${finish} swatch ${hex}`}
      style={tilt ? { transform: `rotate(${tilt}deg)` } : undefined}
    >
      {title && <title>{title}</title>}
      <defs>
        <clipPath id={id('clip')}>
          <path d={path} />
        </clipPath>
        {/* soft edge darkening gives the nail curvature */}
        <radialGradient id={id('curve')} cx="50%" cy="45%" r="62%">
          <stop offset="55%" stopColor={edge} stopOpacity="0" />
          <stop offset="100%" stopColor={edge} stopOpacity={finish === 'jelly' ? 0.75 : 0.45} />
        </radialGradient>
        <linearGradient id={id('gloss')} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.35" stopColor="#fff" stopOpacity="0.85" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={id('metal')} x1="0" y1="0" x2="1" y2="0.25">
          <stop offset="0" stopColor={darken(hex, 0.35)} />
          <stop offset="0.28" stopColor={lighten(hex, 0.5)} />
          <stop offset="0.5" stopColor={darken(hex, 0.2)} />
          <stop offset="0.72" stopColor={lighten(hex, 0.35)} />
          <stop offset="1" stopColor={darken(hex, 0.4)} />
        </linearGradient>
        <linearGradient id={id('chrome')} x1="0" y1="0" x2="1" y2="0.1">
          <stop offset="0" stopColor={darken(hex, 0.55)} />
          <stop offset="0.2" stopColor="#ffffff" />
          <stop offset="0.38" stopColor={darken(hex, 0.3)} />
          <stop offset="0.6" stopColor={lighten(hex, 0.7)} />
          <stop offset="0.8" stopColor={darken(hex, 0.45)} />
          <stop offset="1" stopColor={lighten(hex, 0.2)} />
        </linearGradient>
        <linearGradient id={id('holo')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff9ad5" />
          <stop offset="0.2" stopColor="#ffe27a" />
          <stop offset="0.4" stopColor="#8af5c8" />
          <stop offset="0.6" stopColor="#7ec8ff" />
          <stop offset="0.8" stopColor="#c99bff" />
          <stop offset="1" stopColor="#ff9ad5" />
        </linearGradient>
        <radialGradient id={id('pearl')} cx="38%" cy="35%" r="70%">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.75" />
          <stop offset="0.45" stopColor={mixHex(second, '#D9CBE9', 0.4)} stopOpacity="0.35" />
          <stop offset="1" stopColor={hex} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id('magnet')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0.25" stopColor={second} stopOpacity="0" />
          <stop offset="0.48" stopColor={lighten(second, 0.25)} stopOpacity="0.95" />
          <stop offset="0.52" stopColor={lighten(second, 0.4)} stopOpacity="1" />
          <stop offset="0.75" stopColor={second} stopOpacity="0" />
        </linearGradient>
        <linearGradient id={id('thermal')} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0.35" stopColor={hex} />
          <stop offset="1" stopColor={second} />
        </linearGradient>
        <filter id={id('blur')} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="2.2" />
        </filter>
      </defs>

      {/* soft drop shadow */}
      <path d={path} transform="translate(0 2.2)" fill="#873D52" opacity="0.13" filter={`url(#${id('blur')})`} />

      <g clipPath={`url(#${id('clip')})`}>
        <rect width={VIEW_W} height={VIEW_H} fill={NAIL_BED} />
        {/* faint free edge visible through sheer polish */}
        {alpha < 0.9 && <rect width={VIEW_W} height="16" fill="#FBF1EC" />}

        {finish === 'metallic' ? (
          <rect width={VIEW_W} height={VIEW_H} fill={`url(#${id('metal')})`} />
        ) : finish === 'chrome' ? (
          <rect width={VIEW_W} height={VIEW_H} fill={`url(#${id('chrome')})`} />
        ) : finish === 'thermal' ? (
          <rect width={VIEW_W} height={VIEW_H} fill={`url(#${id('thermal')})`} opacity={alpha} />
        ) : (
          <rect width={VIEW_W} height={VIEW_H} fill={hex} opacity={alpha} />
        )}

        {finish === 'holographic' && (
          <rect width={VIEW_W} height={VIEW_H} fill={`url(#${id('holo')})`} opacity="0.5" style={{ mixBlendMode: 'soft-light' }} />
        )}
        {finish === 'holographic' && (
          <path d="M-5 60 L65 20 L65 32 L-5 72 Z" fill={`url(#${id('holo')})`} opacity="0.45" filter={`url(#${id('blur')})`} />
        )}
        {finish === 'pearl' && <rect width={VIEW_W} height={VIEW_H} fill={`url(#${id('pearl')})`} />}
        {finish === 'magnetic' && (
          <rect width={VIEW_W} height={VIEW_H} fill={`url(#${id('magnet')})`} filter={`url(#${id('blur')})`} />
        )}

        {sparkles.map((s, i) =>
          finish === 'glitter' ? (
            <rect
              key={i}
              x={s.x - s.r}
              y={s.y - s.r}
              width={s.r * 2}
              height={s.r * 2}
              rx={s.r * 0.3}
              fill={s.white ? '#ffffff' : second}
              opacity={s.o}
              transform={`rotate(${s.rot} ${s.x} ${s.y})`}
            />
          ) : (
            <circle key={i} cx={s.x} cy={s.y} r={s.r} fill={s.white ? '#ffffff' : second} opacity={s.o * 0.8} />
          ),
        )}

        <rect width={VIEW_W} height={VIEW_H} fill={`url(#${id('curve')})`} />

        {/* glossy top coat highlight */}
        <path d="M15 20 C15 13 19 9 23 9 C21 22 20 44 21 70 C17 66 15 56 15 44 Z" fill={`url(#${id('gloss')})`} opacity="0.85" />
        <ellipse cx="40" cy="15" rx="3.5" ry="2" fill="#fff" opacity="0.55" />
      </g>

      {/* cuticle line + rim */}
      <path d={path} fill="none" stroke={darken(hex, 0.3)} strokeOpacity="0.25" strokeWidth="0.8" />
    </svg>
  )
}
