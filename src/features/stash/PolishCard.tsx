import { Link } from 'react-router'
import { Heart } from 'lucide-react'
import type { Polish } from '../../data/types'
import { FINISH_LABELS } from '../../data/types'
import { isDark } from '../../lib/color'
import { NailSwatch } from '../../components/NailSwatch'
import { DemoBadge } from './DemoBadge'

interface PolishCardProps {
  polish: Polish
  onToggleFavourite: (id: string) => void
}

/**
 * One cell of the swatch library: a flat chip of the bottle colour with its
 * hex printed on it, the nail swatch stuck on the corner (finish + your nail
 * shape), and the label underneath.
 */
export function PolishCard({ polish, onToggleFavourite }: PolishCardProps) {
  const onChip = isDark(polish.hex) ? 'text-white/85' : 'text-[#1F1A2E]/75'
  return (
    <article className="group relative h-full">
      <Link
        to={`/stash/${polish.id}`}
        className="flex h-full flex-col bg-paper transition-colors duration-200 hover:bg-[var(--sec-soft)] focus-visible:z-10"
      >
        <div className="relative h-24 border-b border-line-strong sm:h-28" style={{ background: polish.hex }}>
          {polish.secondaryHex && (
            <span className="absolute inset-y-0 right-0 w-1/4" style={{ background: polish.secondaryHex }} aria-hidden />
          )}
          <span className={`mono absolute bottom-2 left-2.5 text-[0.6rem] ${onChip}`} aria-hidden>
            {polish.hex}
          </span>
        </div>
        <div
          className="absolute top-[4.1rem] right-3 rotate-[7deg] transition-transform duration-300 ease-[var(--ease-pop)] group-hover:-translate-y-1.5 group-hover:rotate-[-4deg] sm:top-[5.1rem]"
          aria-hidden
        >
          <NailSwatch hex={polish.hex} finish={polish.finish} opacity={polish.opacity} secondaryHex={polish.secondaryHex} size={34} />
        </div>
        <div className="flex flex-1 flex-col px-3 pt-2.5 pb-3">
          <h3 className="line-clamp-2 pr-9 text-[1.2rem] leading-[1.02] text-ink">{polish.name}</h3>
          <p className="mt-1 line-clamp-1 pr-9 text-xs text-ink-soft">{polish.brand || 'Unknown brand'}</p>
          <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-3">
            <span className="text-xs font-semibold text-ink-soft">{FINISH_LABELS[polish.finish]}</span>
            {polish.isDemo && <DemoBadge />}
          </div>
        </div>
      </Link>
      <button
        type="button"
        onClick={() => onToggleFavourite(polish.id)}
        aria-pressed={polish.favourite}
        aria-label={polish.favourite ? `Remove ${polish.name} from favourites` : `Add ${polish.name} to favourites`}
        className={`absolute top-2 right-2 inline-flex size-8 items-center justify-center rounded-lg border border-line-strong bg-white text-[#D81E3A] transition-[opacity,transform] hover:scale-110 ${
          polish.favourite ? '' : 'opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100'
        }`}
      >
        <Heart size={15} fill={polish.favourite ? 'currentColor' : 'none'} />
      </button>
    </article>
  )
}
