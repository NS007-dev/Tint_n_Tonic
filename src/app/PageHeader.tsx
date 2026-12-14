import type { ReactNode } from 'react'

interface PageHeaderProps {
  eyebrow?: string
  title: ReactNode
  subtitle?: ReactNode
  actions?: ReactNode
  /** Extra artwork placed to the right of the title on wide screens. */
  art?: ReactNode
}

/**
 * Page masthead: handwritten kicker, large soft title over a brush stroke of
 * the section's colour, and the actions aligned to the baseline.
 */
export function PageHeader({ eyebrow, title, subtitle, actions, art }: PageHeaderProps) {
  return (
    <header className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow mb-3">{eyebrow}</p>}
        <h1 className="display relative inline-block text-[2.9rem] text-ink sm:text-[3.8rem] lg:text-[4.4rem]">
          {/* a soft polish brush stroke behind the title */}
          <span
            className="absolute bottom-[0.02em] -left-3 h-[38%] w-[calc(100%+1.5rem)] -rotate-[1.5deg] rounded-[60%_40%_55%_45%/70%_60%_40%_30%] opacity-70 blur-[1px]"
            style={{ background: 'linear-gradient(90deg, transparent, var(--sec) 12%, var(--sec) 80%, transparent)' }}
            aria-hidden
          />
          <span className="relative">{title}</span>
        </h1>
        {subtitle && <p className="mt-4 max-w-2xl text-[1rem] leading-snug text-ink-soft">{subtitle}</p>}
      </div>
      {art && <div className="hidden shrink-0 md:block">{art}</div>}
      {actions && <div className="flex shrink-0 flex-wrap gap-2.5">{actions}</div>}
    </header>
  )
}
