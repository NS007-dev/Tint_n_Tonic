import { Link } from 'react-router'
import type { Manicure } from '../../data/types'
import { ManicureCover } from './ManicureCard'
import { formatDiaryDate, manicureTitle, wearLabel } from './diaryModel'

const TILTS = [-3, 2.5, -1.5, 3]
const TAPES = ['rgb(255 179 203 / 0.8)', 'rgb(191 227 165 / 0.85)', 'rgb(169 203 240 / 0.85)', 'rgb(255 226 122 / 0.85)']

/** Diary entries as taped instant photos (dashboard, polish detail). */
export function ManicureLinkList({ manicures }: { manicures: Manicure[] }) {
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-6 pt-2 sm:grid-cols-3">
      {manicures.map((m, i) => {
        const wear = wearLabel(m.wearDays)
        return (
          <li key={m.id} className="relative" style={{ transform: `rotate(${TILTS[i % TILTS.length]}deg)` }}>
            <span className="tape -top-2.5 left-1/2 z-10 -translate-x-1/2 -rotate-3" style={{ ['--tape' as string]: TAPES[i % TAPES.length] }} aria-hidden />
            <Link
              to={`/diary/${m.id}`}
              className="block bg-white p-2 pb-3 shadow-[0_1px_0_rgb(31_26_46/0.15),0_6px_14px_-6px_rgb(31_26_46/0.35)] ring-1 ring-ink/10 transition-transform hover:-translate-y-1 hover:rotate-1"
            >
              <span className="block aspect-square overflow-hidden bg-cream">
                <ManicureCover manicure={m} />
              </span>
              <span className="accent mt-2 block truncate text-[1.05rem] text-[#1F1A2E]">{manicureTitle(m)}</span>
              <span className="block truncate text-xs font-semibold text-[#4E4760]">
                {formatDiaryDate(m.date, 'short')}
                {wear ? ` · ${wear}` : ''}
              </span>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
