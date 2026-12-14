/**
 * A flat, outlined hand with painted nails: original artwork for the Studio
 * cover and the Try-On invitation. `nails` are hex colours (thumb first);
 * missing ones repeat the last colour.
 */
const FINGERS = [
  // thumb is drawn separately
  { x: 44, y: 44, w: 27, h: 104 }, // index
  { x: 75, y: 24, w: 28, h: 118 }, // middle
  { x: 107, y: 34, w: 27, h: 108 }, // ring
  { x: 138, y: 62, w: 24, h: 84 }, // pinky
]

export function HandIllustration({
  nails,
  skin = '#F4C9AC',
  width = 200,
  className,
}: {
  nails: string[]
  skin?: string
  width?: number
  className?: string
}) {
  const colour = (i: number) => nails[Math.min(i, nails.length - 1)] ?? '#D81E3A'
  const stroke = { stroke: '#1F1A2E', strokeWidth: 2.2, strokeLinejoin: 'round' as const }
  return (
    <svg viewBox="0 0 200 236" width={width} height={(width * 236) / 200} className={className} aria-hidden>
      {/* thumb */}
      <g transform="rotate(-42 52 182)">
        <rect x="34" y="108" width="28" height="86" rx="14" fill={skin} {...stroke} />
        <rect x="39" y="113" width="18" height="24" rx="9" fill={colour(0)} {...stroke} strokeWidth={1.8} />
        <rect x="42" y="117" width="3.5" height="12" rx="1.75" fill="#fff" opacity="0.6" />
      </g>
      {FINGERS.map((f, i) => (
        <g key={i}>
          <rect x={f.x} y={f.y} width={f.w} height={f.h} rx={f.w / 2} fill={skin} {...stroke} />
          <path
            d={`M${f.x + 5} ${f.y + 30} V${f.y + 5 + (f.w - 10) / 2} a${(f.w - 10) / 2} ${(f.w - 10) / 2} 0 0 1 ${f.w - 10} 0 V${f.y + 30} Q${f.x + f.w / 2} ${f.y + 34} ${f.x + 5} ${f.y + 30} Z`}
            fill={colour(i + 1)}
            {...stroke}
            strokeWidth={1.8}
          />
          <rect x={f.x + 8} y={f.y + 10} width="3.5" height="13" rx="1.75" fill="#fff" opacity="0.6" />
          {/* knuckle creases */}
          <path d={`M${f.x + 8} ${f.y + 62} q${f.w / 2 - 8} 4 ${f.w - 16} 0`} fill="none" stroke="#1F1A2E" strokeOpacity="0.35" strokeWidth="1.5" strokeLinecap="round" />
        </g>
      ))}
      {/* palm, drawn over the finger bases */}
      <path d="M42 134 Q42 122 54 122 H150 Q164 122 164 136 V186 Q164 214 140 222 L136 236 H78 L74 222 Q44 212 42 186 Z" fill={skin} {...stroke} />
      <path d="M58 140 h28" stroke="#1F1A2E" strokeOpacity="0.25" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}
