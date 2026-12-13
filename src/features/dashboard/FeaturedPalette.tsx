import { useMemo } from 'react'
import { Link } from 'react-router'
import type { Polish } from '../../data/types'
import { matchPaletteToStash, paletteOfTheDay } from '../../data/palettes'
import { describeDistance } from '../../lib/color'
import { NailSwatch } from '../../components/NailSwatch'

/** Palette of the day, with the closest shade from the stash for each colour. */
export function FeaturedPalette({ pool }: { pool: Polish[] }) {
  const palette = paletteOfTheDay()
  const matches = useMemo(() => matchPaletteToStash(palette, pool), [palette, pool])

  return (
    <div className="card h-full overflow-hidden">
      {/* colour band */}
      <div className="flex h-20" aria-hidden>
        {palette.colors.map((c) => (
          <span key={c} className="flex-1" style={{ background: c }} />
        ))}
      </div>
      <div className="p-5 sm:p-6">
        <p className="eyebrow">Palette of the day</p>
        <h2 className="mt-1 text-2xl text-ink">{palette.name}</h2>
        <p className="mt-1 font-serif text-ink-soft italic">{palette.mood}</p>

        <p className="mt-5 mb-2 text-xs text-ink-faint">Closest shades in your stash (approximate)</p>
        <ul className="grid grid-cols-5 gap-1.5">
          {matches.map(({ hex, match }) => (
            <li key={hex} className="flex flex-col items-center text-center">
              <span className="mb-1.5 h-1.5 w-8 rounded-full" style={{ background: hex }} aria-hidden />
              {match ? (
                <Link
                  to={`/stash/${match.polish.id}`}
                  className="group flex flex-col items-center"
                  title={`${match.polish.name}: ${describeDistance(match.dE).toLowerCase()} to ${hex} (ΔE ${match.dE.toFixed(1)})`}
                >
                  <span className="transition-transform group-hover:-translate-y-0.5">
                    <NailSwatch hex={match.polish.hex} finish={match.polish.finish} opacity={match.polish.opacity} secondaryHex={match.polish.secondaryHex} size={28} />
                  </span>
                  <span className="mt-1 line-clamp-2 text-[0.68rem] leading-tight text-ink-soft">{match.polish.name}</span>
                </Link>
              ) : (
                <span className="text-[0.68rem] text-ink-faint">—</span>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
