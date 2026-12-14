import { Link } from 'react-router'
import { ArrowRight } from 'lucide-react'
import type { NavItem } from '../../app/navigation'
import { PageHeader } from '../../app/PageHeader'
import { NailSwatch } from '../../components/NailSwatch'

interface Props {
  item: NavItem
  intro: string
  planned: string[]
}

/**
 * Honest holding page for a destination that hasn't been built yet.
 * No pretend controls: it only describes what's planned.
 */
export function ComingSoonPage({ item, intro, planned }: Props) {
  const Icon = item.icon
  return (
    <div className="space-y-8">
      <PageHeader eyebrow={`Arrives in phase ${item.phase}`} title={item.label} subtitle={intro} />
      <div className="card grid gap-8 overflow-hidden p-6 sm:p-8 md:grid-cols-[auto_1fr]">
        <div className="flex items-center justify-center md:px-6" aria-hidden>
          <div className="relative">
            <span className="absolute -top-3 -left-4 inline-flex size-12 items-center justify-center rounded-2xl border border-line-strong bg-cherry text-white shadow-[var(--shadow-soft)]">
              <Icon size={22} />
            </span>
            <div className="flex items-end gap-1">
              <NailSwatch hex="#FFB3CB" finish="sheer" opacity="sheer" size={44} tilt={-10} />
              <NailSwatch hex="#C9B6F2" finish="pearl" size={52} />
              <NailSwatch hex="#FFE27A" finish="shimmer" size={44} tilt={10} />
            </div>
          </div>
        </div>
        <div>
          <p className="eyebrow">Being built</p>
          <h2 className="mt-1 text-2xl">This part of the studio isn't open yet</h2>
          <p className="mt-2 text-sm text-ink-soft">Nothing on this page works yet. It's here so you can see what's planned. Here's what it will do:</p>
          <ul className="mt-4 space-y-2">
            {planned.map((p) => (
              <li key={p} className="flex gap-2.5 text-[0.95rem] text-ink">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-cherry" />
                {p}
              </li>
            ))}
          </ul>
          <Link to="/stash" className="mt-6 inline-flex items-center gap-1.5 text-sm text-cherry hover:underline hover:underline-offset-4">
            Meanwhile, keep building your stash <ArrowRight size={14} />
          </Link>
        </div>
      </div>
    </div>
  )
}
