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
    <div className={`flex size-full items-center justify-center bg-butter-soft ${className}`}>
      {shades.length ? (
        <div className="flex items-end">
          {shades.map((p, i) => (
            <div key={p.id} className={i ? '-ml-2' : ''} style={{ transform: `translateY(${Math.abs(i - (shades.length - 1) / 2) * 4}px)` }}>
              <NailSwatch hex={p.hex} finish={p.finish} opacity={p.opacity} secondaryHex={p.secondaryHex} size={34} tilt={(i - (shades.length - 1) / 2) * 12} />
            </div>
          ))}
        </div>
      ) : (
        <span className="text-xs font-bold text-ink-soft">no photo</span>
      )}
    </div>
  )
}

const TAPES = ['rgb(255 179 203 / 0.8)', 'rgb(191 227 165 / 0.85)', 'rgb(169 203 240 / 0.85)', 'rgb(255 226 122 / 0.85)', 'rgb(201 182 242 / 0.8)']

/** Taped instant photo for the diary gallery. */
export function ManicureCard({ manicure, tilt = 0 }: { manicure: Manicure; tilt?: number }) {
  const { getPolish } = useStudioData()
  const wear = wearLabel(manicure.wearDays)
  const shades = manicure.polishIds.map(getPolish).filter((p) => !!p)
  return (
    <Link
      to={`/diary/${manicure.id}`}
      className="group relative block bg-white p-2.5 pb-3 shadow-[0_1px_0_rgb(31_26_46/0.12),0_10px_22px_-12px_rgb(31_26_46/0.45)] ring-1 ring-[#1F1A2E]/10 transition-transform duration-300 [transition-timing-function:var(--ease-pop)] hover:-translate-y-1 hover:rotate-0 focus-visible:rotate-0"
      style={{ transform: tilt ? `rotate(${tilt}deg)` : undefined }}
      data-testid="manicure-card"
    >
      <span
        className="tape -top-3 left-1/2 z-10 -translate-x-1/2"
        style={{ ['--tape' as string]: TAPES[Math.abs(Math.round(tilt * 10)) % TAPES.length], rotate: `${-tilt * 2}deg` }}
        aria-hidden
      />
      <div className="relative aspect-[4/5] overflow-hidden bg-cream">
        <ManicureCover manicure={manicure} />
        {manicure.imageIds.length > 1 && (
          <span className="absolute right-2 bottom-2 flex items-center gap-1 bg-white px-1.5 py-0.5 text-xs font-semibold text-[#1F1A2E] ring-1 ring-[#1F1A2E]">
            <Images size={12} aria-hidden /> {manicure.imageIds.length}
          </span>
        )}
      </div>
      <div className="px-1 pt-2.5">
        <p className="text-xs font-semibold text-[#4E4760]">{formatDiaryDate(manicure.date, 'short')}</p>
        <h3 className="accent mt-1 line-clamp-2 text-[1.2rem] leading-[0.95] text-[#1F1A2E]">{manicureTitle(manicure)}</h3>
        <div className="mt-1.5 flex min-h-5 items-center gap-2">
          {shades.length > 0 && (
            <div className="flex shrink-0 -space-x-1" aria-label={`${shades.length} polish${shades.length > 1 ? 'es' : ''}`}>
              {shades.slice(0, 5).map((p) => (
                <NailSwatch key={p.id} hex={p.hex} finish={p.finish} opacity={p.opacity} size={14} />
              ))}
            </div>
          )}
          {wear && <span className="truncate text-xs font-bold text-[#D81E3A]">{wear}</span>}
        </div>
      </div>
    </Link>
  )
}
