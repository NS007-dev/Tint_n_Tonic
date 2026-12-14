export function DemoBadge({ className = '' }: { className?: string }) {
  return (
    <span
      title="Sample shade bundled with Tint&Tonic — not part of your own collection"
      className={`inline-block -rotate-2 border border-dashed border-ink/60 bg-butter-soft px-1.5 py-px text-xs font-bold text-ink ${className}`}
    >
      Sample
    </span>
  )
}
