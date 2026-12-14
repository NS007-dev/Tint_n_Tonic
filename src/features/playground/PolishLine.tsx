import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { NailSwatch } from '../../components/NailSwatch'
import type { Polish } from '../../data/types'
import { DemoBadge } from '../stash/DemoBadge'

/** A polish as a compact linked row: swatch, name, brand and (for samples) the Sample badge. */
export function PolishLine({ polish, size = 26, extra, linked = true }: { polish: Polish; size?: number; extra?: ReactNode; linked?: boolean }) {
  const body = (
    <>
      <NailSwatch hex={polish.hex} finish={polish.finish} opacity={polish.opacity} secondaryHex={polish.secondaryHex} size={size} />
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-sm font-medium text-ink">{polish.name}</span>
          {polish.isDemo && <DemoBadge className="shrink-0" />}
        </span>
        <span className="block truncate text-xs text-ink-faint">{polish.brand || 'No brand'}</span>
      </span>
      {extra}
    </>
  )
  return linked ? (
    <Link to={`/stash/${polish.id}`} className="flex min-w-0 items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-[var(--sec-soft)]">
      {body}
    </Link>
  ) : (
    <div className="flex min-w-0 items-center gap-3 px-2 py-1.5">{body}</div>
  )
}
