import { Link } from 'react-router'
import type { Manicure } from '../../data/types'
import { ManicureCover } from './ManicureCard'
import { formatDiaryDate, manicureTitle, wearLabel } from './diaryModel'

/** Compact linked list of diary entries (dashboard, polish detail). */
export function ManicureLinkList({ manicures }: { manicures: Manicure[] }) {
  return (
    <ul className="divide-y divide-line">
      {manicures.map((m) => {
        const wear = wearLabel(m.wearDays)
        return (
          <li key={m.id}>
            <Link to={`/diary/${m.id}`} className="flex items-center gap-3 rounded-xl py-2.5 pr-2 hover:bg-ballet-soft/50">
              <span className="block size-12 shrink-0 overflow-hidden rounded-xl ring-1 ring-line">
                <ManicureCover manicure={m} />
              </span>
              <span className="min-w-0">
                <span className="block truncate font-medium text-ink">{manicureTitle(m)}</span>
                <span className="block truncate text-xs text-ink-faint">
                  {formatDiaryDate(m.date, 'short')}
                  {wear ? ` · ${wear}` : ''}
                </span>
              </span>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
