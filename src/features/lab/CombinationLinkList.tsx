import { Link } from 'react-router'
import { Heart } from 'lucide-react'
import type { Combination } from '../../data/types'
import { TOP_COAT_LABELS } from '../../data/types'
import { topCoatOf } from '../../data/combinationRepo'
import { CombinationPreview } from './CombinationPreview'

/** Compact list of combinations linking into the Lab (dashboard, polish detail). */
export function CombinationLinkList({ combinations }: { combinations: Combination[] }) {
  return (
    <ul className="grid gap-2 sm:grid-cols-2">
      {combinations.map((c) => (
        <li key={c.id}>
          <Link to={`/lab/${c.id}`} className="flex items-center gap-3 rounded-2xl px-2 py-2 transition-colors hover:bg-cream">
            <CombinationPreview combination={c} size={30} />
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5 truncate font-serif text-[1.02rem] text-ink">
                {c.name}
                {c.favourite && <Heart size={12} className="shrink-0 text-cherry" fill="currentColor" aria-label="Favourite" />}
              </span>
              <span className="block truncate text-xs text-ink-faint">
                {c.layers.length} layer{c.layers.length === 1 ? '' : 's'} · {TOP_COAT_LABELS[topCoatOf(c)]}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
