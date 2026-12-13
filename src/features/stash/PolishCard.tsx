import { Link } from 'react-router'
import { Heart } from 'lucide-react'
import type { Polish } from '../../data/types'
import { FINISH_LABELS } from '../../data/types'
import { NailSwatch } from '../../components/NailSwatch'
import { DemoBadge } from './DemoBadge'

interface PolishCardProps {
  polish: Polish
  onToggleFavourite: (id: string) => void
}

export function PolishCard({ polish, onToggleFavourite }: PolishCardProps) {
  return (
    <article className="group relative h-full">
      <Link
        to={`/stash/${polish.id}`}
        className="card flex h-full flex-col items-center px-3 pt-5 pb-4 text-center transition-[transform,box-shadow] duration-300 ease-[var(--ease-soft)] hover:-translate-y-1 hover:shadow-[var(--shadow-lift)]"
      >
        <div className="transition-transform duration-500 ease-[var(--ease-soft)] group-hover:-rotate-3">
          <NailSwatch
            hex={polish.hex}
            finish={polish.finish}
            opacity={polish.opacity}
            secondaryHex={polish.secondaryHex}
            size={52}
            title={`${polish.brand} ${polish.name}`}
          />
        </div>
        <h3 className="mt-3 line-clamp-2 font-serif text-[1.05rem] leading-snug text-ink">{polish.name}</h3>
        <p className="mt-0.5 line-clamp-1 text-xs text-ink-soft">{polish.brand || 'Unknown brand'}</p>
        <div className="mt-2 flex flex-wrap items-center justify-center gap-1">
          <span className="rounded-full bg-cream px-2 py-0.5 text-[0.7rem] text-ink-soft ring-1 ring-line">
            {FINISH_LABELS[polish.finish]}
          </span>
          {polish.isDemo && <DemoBadge />}
        </div>
      </Link>
      <button
        type="button"
        onClick={() => onToggleFavourite(polish.id)}
        aria-pressed={polish.favourite}
        aria-label={polish.favourite ? `Remove ${polish.name} from favourites` : `Add ${polish.name} to favourites`}
        className={`absolute top-2.5 right-2.5 inline-flex size-8 items-center justify-center rounded-full transition-all ${
          polish.favourite
            ? 'text-cherry'
            : 'text-ink-faint opacity-100 hover:text-cherry sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100'
        }`}
      >
        <Heart size={17} fill={polish.favourite ? 'currentColor' : 'none'} />
      </button>
    </article>
  )
}
