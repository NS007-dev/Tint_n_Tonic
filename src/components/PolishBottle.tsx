import { useId, useMemo } from 'react'
import type { Finish, OpacityLevel } from '../data/types'
import { darken, lighten } from '../lib/color'
import { seededRandom } from '../lib/random'

/**
 * A polish bottle drawn in flat, outlined SVG: the Lacquer & Co. motif.
 * Illustration only (not a colour-accurate render); finish is suggested
 * with simple fills so it stays legible at small sizes.
 */

const W = 44
const H = 72
const BODY = 'M6 31 Q6 26.5 10.5 26.5 H33.5 Q38 26.5 38 31 V63.5 Q38 70 31.5 70 H12.5 Q6 70 6 63.5 Z'

const ALPHA: Record<OpacityLevel, number> = { sheer: 0.5, 'semi-sheer': 0.7, buildable: 0.88, opaque: 1 }

export interface PolishBottleProps {
  hex: string
  finish?: Finish
  opacity?: OpacityLevel
  secondaryHex?: string
  /** Rendered height in px (width is 0.61×). */
  height?: number
  /** Cap colour; defaults to ink. */
  cap?: string
  /** Fill level 0..1 (1 = full). An empty bottle is drawn with a dashed level line. */
  level?: number
  title?: string
  className?: string
  tilt?: number
}

export function PolishBottle({
  hex,
  finish = 'creme',
  opacity = 'opaque',
  secondaryHex,
  height = 72,
  cap = '#1F1A2E',
  level = 1,
  title,
  className,
  tilt = 0,
}: PolishBottleProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const id = (s: string) => `${s}-${uid}`
  const second = secondaryHex ?? lighten(hex, 0.55)
  const alpha = finish === 'sheer' ? Math.min(ALPHA[opacity], 0.5) : finish === 'jelly' ? Math.min(ALPHA[opacity], 0.78) : ALPHA[opacity]
  const top = 70 - 37 * Math.max(0, Math.min(1, level))

  const flecks = useMemo(() => {
    if (finish !== 'glitter' && finish !== 'shimmer') return []
    const rand = seededRandom('bottle' + hex + finish)
    return Array.from({ length: finish === 'glitter' ? 22 : 40 }, () => ({
      x: 8 + rand() * 28,
      y: 34 + rand() * 34,
      r: finish === 'glitter' ? 0.8 + rand() * 1.4 : 0.35 + rand() * 0.4,
      light: rand() > 0.45,
      rot: rand() * 90,
    }))
  }, [finish, hex])

  const fill =
    finish === 'metallic' || finish === 'chrome'
      ? `url(#${id('metal')})`
      : finish === 'thermal'
        ? `url(#${id('thermal')})`
        : hex

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      width={(height * W) / H}
      height={height}
      className={className}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      style={tilt ? { transform: `rotate(${tilt}deg)` } : undefined}
    >
      <defs>
        <clipPath id={id('body')}>
          <path d={BODY} />
        </clipPath>
        <linearGradient id={id('metal')} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={darken(hex, 0.35)} />
          <stop offset="0.3" stopColor={lighten(hex, finish === 'chrome' ? 0.75 : 0.45)} />
          <stop offset="0.55" stopColor={darken(hex, 0.2)} />
          <stop offset="0.8" stopColor={lighten(hex, 0.3)} />
          <stop offset="1" stopColor={darken(hex, 0.4)} />
        </linearGradient>
        <linearGradient id={id('thermal')} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0.3" stopColor={hex} />
          <stop offset="1" stopColor={second} />
        </linearGradient>
        <linearGradient id={id('holo')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff9ad5" />
          <stop offset="0.3" stopColor="#ffe27a" />
          <stop offset="0.55" stopColor="#8af5c8" />
          <stop offset="0.8" stopColor="#7ec8ff" />
          <stop offset="1" stopColor="#c99bff" />
        </linearGradient>
      </defs>

      {/* cap with grip ridges */}
      <rect x="13" y="1.5" width="18" height="21" rx="2.5" fill={cap} stroke="#1F1A2E" strokeWidth="1.5" />
      {[17, 20.5, 24, 27.5].map((x) => (
        <line key={x} x1={x} y1="5" x2={x} y2="19" stroke="#fff" strokeOpacity="0.18" strokeWidth="1" />
      ))}
      <rect x="15" y="22" width="14" height="5" fill="#F4F1F6" stroke="#1F1A2E" strokeWidth="1.5" />

      {/* glass + polish */}
      <path d={BODY} fill="#F4F1F6" />
      <g clipPath={`url(#${id('body')})`}>
        <rect x="0" y={top} width={W} height={H - top} fill={fill} opacity={alpha} />
        {finish === 'holographic' && <rect x="0" y={top} width={W} height={H - top} fill={`url(#${id('holo')})`} opacity="0.45" />}
        {finish === 'pearl' && <ellipse cx="17" cy={top + 14} rx="12" ry="16" fill="#fff" opacity="0.3" />}
        {finish === 'magnetic' && <rect x="0" y="0" width="7" height={H} fill={lighten(second, 0.3)} opacity="0.7" transform={`rotate(28 22 ${top + 18})`} />}
        {flecks.map((f, i) =>
          finish === 'glitter' ? (
            <rect
              key={i}
              x={f.x - f.r}
              y={f.y - f.r}
              width={f.r * 2}
              height={f.r * 2}
              fill={f.light ? '#fff' : second}
              opacity="0.85"
              transform={`rotate(${f.rot} ${f.x} ${f.y})`}
            />
          ) : (
            <circle key={i} cx={f.x} cy={f.y} r={f.r} fill={f.light ? '#fff' : second} opacity="0.7" />
          ),
        )}
        {level < 1 && <line x1="6" y1={top} x2="38" y2={top} stroke="#1F1A2E" strokeWidth="1" strokeDasharray="2 2" opacity="0.5" />}
        {/* glass highlight */}
        <rect x="10" y="32" width="3.2" height="27" rx="1.6" fill="#fff" opacity="0.7" />
        <rect x="10" y="61.5" width="3.2" height="3" rx="1.5" fill="#fff" opacity="0.55" />
      </g>
      <path d={BODY} fill="none" stroke="#1F1A2E" strokeWidth="1.6" />
    </svg>
  )
}
