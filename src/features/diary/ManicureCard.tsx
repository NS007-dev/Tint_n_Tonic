import { Link } from 'react-router'
import { Images } from 'lucide-react'
import { NailSwatch } from '../../components/NailSwatch'
import { useStudioData } from '../../data/StudioDataProvider'
import type { Manicure } from '../../data/types'
import { useStoredImageUrl } from '../../hooks/useStoredImageUrl'
import { formatDiaryDate, manicureTitle, wearLabel } from './diaryModel'

/** The entry's cover: its first photo, or a fan of its polishes when it has no photo. */
export function ManicureCover({ manicure, className = '' }: { manicure: Manicure; className?: string }) {
  const { getPolish } = useStudioData()
  const { url, loading } = useStoredImageUrl(manicure.imageIds[0])
  if (manicure.imageIds.length && (url || loading)) {
    return url ? <img src={url} alt="" className={`size-full object-cover ${className}`} /> : <div className={`skeleton size-full ${className}`} />
  }
  const shades = manicure.polishIds.map(getPolish).filter((p) => !!p).slice(0, 4)
  return (
    <div className={`flex size-full items-center justify-center bg-gradient-to-br from-ballet-soft via-cream to-lilac-soft ${className}`}>
      {shades.length ? (
        <div className="flex items-end">
          {shades.map((p, i) => (
            <div key={p.id} className={i ? '-ml-2' : ''} style={{ transform: `translateY(${Math.abs(i - (shades.length - 1) / 2) * 4}px)` }}>
              <NailSwatch hex={p.hex} finish={p.finish} opacity={p.opacity} secondaryHex={p.secondaryHex} size={34} tilt={(i - (shades.length - 1) / 2) * 12} />
            </div>
          ))}
        </div>
      ) : (
        <span className="font-serif text-sm italic text-ink-faint">No photo</span>
      )}
    </div>
  )
}

/** Scrapbook-style card for the diary gallery and the dashboard. */
export function ManicureCard({ manicure, tilt = 0 }: { manicure: Manicure; tilt?: number }) {
  const { getPolish } = useStudioData()
  const wear = wearLabel(manicure.wearDays)
  const shades = manicure.polishIds.map(getPolish).filter((p) => !!p)
  return (
    <Link
      to={`/diary/${manicure.id}`}
      className="group block rounded-[1.1rem] bg-paper p-2 shadow-[var(--shadow-soft)] ring-1 ring-line transition-transform duration-300 [transition-timing-function:var(--ease-soft)] hover:-translate-y-0.5 hover:rotate-0 focus-visible:rotate-0"
      style={{ transform: tilt ? `rotate(${tilt}deg)` : undefined }}
      data-testid="manicure-card"
    >
      <div className="relative aspect-[4/5] overflow-hidden rounded-xl">
        <ManicureCover manicure={manicure} />
        {manicure.imageIds.length > 1 && (
          <span className="absolute right-2 top-2 flex items-center gap-1 rounded-full bg-ink/65 px-2 py-0.5 text-[0.7rem] text-cream">
            <Images size={12} aria-hidden /> {manicure.imageIds.length}
          </span>
        )}
      </div>
      <div className="px-1 pb-1 pt-2.5">
        <p className="eyebrow">{formatDiaryDate(manicure.date, 'short')}</p>
        <h3 className="mt-0.5 line-clamp-2 font-serif text-base leading-snug text-ink group-hover:text-cherry">{manicureTitle(manicure)}</h3>
        <div className="mt-1.5 flex min-h-5 items-center gap-2">
          {shades.length > 0 && (
            <div className="flex shrink-0 -space-x-1" aria-label={`${shades.length} polish${shades.length > 1 ? 'es' : ''}`}>
              {shades.slice(0, 5).map((p) => (
                <NailSwatch key={p.id} hex={p.hex} finish={p.finish} opacity={p.opacity} size={14} />
              ))}
            </div>
          )}
          {wear && <span className="truncate text-xs text-ink-soft">{wear}</span>}
        </div>
      </div>
    </Link>
  )
}
