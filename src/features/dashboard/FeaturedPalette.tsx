import { useMemo } from 'react'
import { Link } from 'react-router'
import type { Polish } from '../../data/types'
import { matchPaletteToStash, paletteOfTheDay } from '../../data/palettes'
import { describeDistance, isDark } from '../../lib/color'
import { NailSwatch } from '../../components/NailSwatch'

/**
 * Palette of the day as a paint-chip strip: each colour is a chip with its hex,
 * and the closest shade from the stash sits beside it.
 */
export function FeaturedPalette({ pool }: { pool: Polish[] }) {
  const palette = paletteOfTheDay()
  const matches = useMemo(() => matchPaletteToStash(palette, pool), [palette, pool])

  return (
    <div className="h-full overflow-hidden rounded-2xl border border-line-strong bg-paper">
      <div className="border-b border-line-strong px-5 pt-4 pb-3">
        <p className="eyebrow">Palette of the day</p>
        <h2 className="mt-2 text-[2.1rem] leading-none text-ink">{palette.name}</h2>
        <p className="mt-1 text-sm text-ink-soft">{palette.mood}</p>
      </div>
      <ul>
        {matches.map(({ hex, match }) => (
          <li key={hex} className="grid grid-cols-[6.5rem_1fr] border-b border-line-strong last:border-b-0">
            <span className={`mono flex items-end px-2.5 pt-5 pb-1.5 text-[0.6rem] ${isDark(hex) ? 'text-white/85' : 'text-[#1F1A2E]/70'}`} style={{ background: hex }}>
              {hex}
            </span>
            {match ? (
              <Link
                to={`/stash/${match.polish.id}`}
                className="group flex min-w-0 items-center gap-2.5 px-3 py-1.5 transition-colors hover:bg-[var(--sec-soft)]"
                title={`${match.polish.name}: ${describeDistance(match.dE).toLowerCase()} to ${hex} (ΔE ${match.dE.toFixed(1)})`}
              >
                <span className="shrink-0 transition-transform group-hover:-rotate-6">
                  <NailSwatch hex={match.polish.hex} finish={match.polish.finish} opacity={match.polish.opacity} secondaryHex={match.polish.secondaryHex} size={20} />
                </span>
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">{match.polish.name}</span>
                <span className="mono shrink-0 text-[0.58rem] text-ink-faint">ΔE {match.dE.toFixed(0)}</span>
              </Link>
            ) : (
              <span className="px-3 py-2 text-xs text-ink-faint">Nothing in your stash yet</span>
            )}
          </li>
        ))}
      </ul>
      <p className="border-t border-line-strong bg-cream px-3 py-1.5 text-xs font-bold text-ink-faint">Closest shades in your stash (approximate)</p>
    </div>
  )
}
