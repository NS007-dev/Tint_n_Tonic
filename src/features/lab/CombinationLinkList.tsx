import { Link } from 'react-router'
import { Heart } from 'lucide-react'
import type { Combination } from '../../data/types'
import { TOP_COAT_LABELS } from '../../data/types'
import { topCoatOf } from '../../data/combinationRepo'
import { CombinationPreview } from './CombinationPreview'

/** Combinations as little recipe tickets, linking into the Lab (dashboard, polish detail). */
export function CombinationLinkList({ combinations }: { combinations: Combination[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {combinations.map((c, i) => (
        <li key={c.id}>
          <Link
            to={`/lab/${c.id}`}
            className="ticket group flex items-center gap-3 border border-line-strong bg-pistachio-soft py-2.5 pr-5 pl-5 transition-colors hover:bg-pistachio"
          >
            <span className="shrink-0 transition-transform group-hover:-rotate-6">
              <CombinationPreview combination={c} size={30} />
            </span>
            <span className="min-w-0 flex-1 border-l border-dashed border-ink/40 pl-3">
              <span className="block text-xs font-bold text-ink-soft">Recipe {String(i + 1).padStart(2, '0')}</span>
              <span className="flex items-center gap-1.5 truncate text-[1.15rem] leading-tight font-bold text-ink [font-stretch:85%]">
                {c.name}
                {c.favourite && <Heart size={12} className="shrink-0 text-cherry" fill="currentColor" aria-label="Favourite" />}
              </span>
              <span className="block truncate text-xs font-semibold text-ink-soft">
                {c.layers.length} layer{c.layers.length === 1 ? '' : 's'} · {TOP_COAT_LABELS[topCoatOf(c)]}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
