import { forwardRef, type ButtonHTMLAttributes } from 'react'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
type Size = 'sm' | 'md' | 'lg'

const VARIANTS: Record<Variant, string> = {
  // glossy cherry: soft glow, a lift on hover
  primary:
    'bg-cherry text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.25),0_8px_18px_-8px_rgb(200_38_79/0.7)] hover:-translate-y-px hover:bg-cherry-deep active:translate-y-0',
  secondary:
    'border border-line-strong bg-paper text-ink shadow-[var(--shadow-soft)] hover:-translate-y-px hover:border-cherry-soft hover:bg-ballet-soft active:translate-y-0',
  ghost: 'text-ink-soft hover:bg-ballet-soft hover:text-ink',
  danger: 'bg-danger text-white shadow-[0_8px_18px_-8px_rgb(176_16_44/0.6)] hover:bg-danger-deep',
}

const SIZES: Record<Size, string> = {
  sm: 'h-8 px-3 text-sm gap-1.5',
  md: 'h-10 px-4 text-[0.95rem] gap-2',
  lg: 'h-12 px-6 text-[1.05rem] gap-2',
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  loading?: boolean
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading, className = '', disabled, children, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`inline-flex shrink-0 items-center justify-center rounded-xl font-bold whitespace-nowrap transition-[background,color,border,transform,box-shadow] duration-150 disabled:pointer-events-none disabled:opacity-45 ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      {...rest}
    >
      {loading && (
        <span className="size-3.5 animate-spin rounded-lg border-2 border-current border-r-transparent" aria-hidden />
      )}
      {children}
    </button>
  )
})

export function IconButton({
  label,
  className = '',
  children,
  type = 'button',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={`inline-flex size-9 shrink-0 items-center justify-center rounded-xl text-ink-soft transition-colors hover:bg-ballet-soft hover:text-ink disabled:opacity-40 ${className}`}
      {...rest}
    >
      {children}
    </button>
  )
}
