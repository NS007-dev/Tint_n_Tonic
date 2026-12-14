import type { ReactNode } from 'react'
import { PolishBottle } from './PolishBottle'

interface EmptyStateProps {
  title: string
  children?: ReactNode
  action?: ReactNode
  tones?: string[]
  compact?: boolean
}

/**
 * Wherever a list is empty: a little row of bottles with an empty one in the
 * middle (the gap waiting to be filled), a big condensed title and the copy.
 */
export function EmptyState({ title, children, action, tones = ['#FFB3CB', '#FFE27A', '#C9B6F2'], compact }: EmptyStateProps) {
  const h = compact ? 40 : 58
  return (
    <div className={`flex flex-col items-center text-center ${compact ? 'py-6' : 'py-14'}`}>
      <div className="mb-4 flex items-end gap-1.5" aria-hidden>
        <PolishBottle hex={tones[0]} height={h * 0.86} tilt={-9} />
        <span className="relative">
          <PolishBottle hex={tones[1] ?? tones[0]} height={h} level={0} cap="#FFFFFF" />
          <span className="absolute -top-2 -right-5 rotate-12 text-xs font-bold text-ink-faint">empty</span>
        </span>
        <PolishBottle hex={tones[2] ?? tones[0]} height={h * 0.86} tilt={8} />
      </div>
      <h3 className={`${compact ? 'text-xl' : 'text-3xl'} leading-none text-ink`}>{title}</h3>
      {children && <div className="mt-2 max-w-sm text-sm leading-relaxed text-ink-soft">{children}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
