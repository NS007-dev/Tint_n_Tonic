import { PolishBottle } from '../components/PolishBottle'

/** Wordmark: condensed "Tint&Tonic" with the ampersand as the cherry accent and a tiny bottle. */
export function Logo({ compact = false, stacked = false }: { compact?: boolean; stacked?: boolean }) {
  if (stacked) {
    return (
      <span className="flex items-end gap-2.5">
        <span className="display block text-[2.2rem] text-ink">
          Tint<span className="accent px-0.5 text-[1.05em] text-cherry">&amp;</span>
          <br />
          Tonic
        </span>
        <PolishBottle hex="#C8264F" finish="jelly" opacity="buildable" height={46} tilt={8} className="mb-1" />
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1.5">
      <PolishBottle hex="#C8264F" finish="jelly" opacity="buildable" height={compact ? 24 : 28} tilt={-8} />
      <span className={`display leading-none text-ink ${compact ? 'text-[1.6rem]' : 'text-[1.9rem]'}`}>
        Tint<span className="accent px-0.5 text-[1.05em] text-cherry">&amp;</span>Tonic
      </span>
    </span>
  )
}
