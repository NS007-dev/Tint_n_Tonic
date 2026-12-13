export function DemoBadge({ className = '' }: { className?: string }) {
  return (
    <span
      title="Sample shade bundled with Tint&Tonic — not part of your own collection"
      className={`rounded-full border border-dashed border-cherry-soft/70 px-2 py-0.5 text-[0.65rem] font-semibold tracking-wider text-cherry uppercase ${className}`}
    >
      Sample
    </span>
  )
}
