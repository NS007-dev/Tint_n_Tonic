import type { ReactNode } from 'react'
import { NailSwatch } from './NailSwatch'

interface EmptyStateProps {
  title: string
  children?: ReactNode
  action?: ReactNode
  tones?: string[]
  compact?: boolean
}

/** A small arrangement of tilted nails + copy. Used wherever a list is empty. */
export function EmptyState({
  title,
  children,
  action,
  tones = ['#EBC4D2', '#F5E4A9', '#D9CBE9'],
  compact,
}: EmptyStateProps) {
  return (
    <div className={`flex flex-col items-center text-center ${compact ? 'py-6' : 'py-14'}`}>
      <div className="mb-4 flex items-end" aria-hidden>
        {tones.map((t, i) => (
          <div key={t + i} className={i === 1 ? '-mx-1.5 -translate-y-1.5' : ''}>
            <NailSwatch hex={t} size={compact ? 22 : 30} tilt={(i - 1) * 14} finish={i === 1 ? 'pearl' : 'creme'} />
          </div>
        ))}
      </div>
      <h3 className={`${compact ? 'text-lg' : 'text-2xl'} text-ink`}>{title}</h3>
      {children && <div className="mt-1.5 max-w-sm text-sm leading-relaxed text-ink-soft">{children}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
