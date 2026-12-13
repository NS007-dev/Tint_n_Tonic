import { NailSwatch } from '../components/NailSwatch'

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <span className="relative inline-flex" aria-hidden>
        <NailSwatch hex="#873D52" finish="jelly" opacity="buildable" size={compact ? 18 : 22} shape="almond" tilt={-12} />
        <span className="-ml-2 translate-y-0.5">
          <NailSwatch hex="#EBC4D2" finish="pearl" size={compact ? 18 : 22} shape="almond" tilt={10} />
        </span>
      </span>
      <span className={`font-serif leading-none text-ink ${compact ? 'text-xl' : 'text-[1.6rem]'}`} style={{ fontVariationSettings: "'opsz' 144, 'wght' 520" }}>
        Tint<span className="text-cherry italic">&amp;</span>Tonic
      </span>
    </span>
  )
}
