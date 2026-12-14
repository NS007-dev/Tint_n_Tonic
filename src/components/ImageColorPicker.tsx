import { useEffect, useRef, useState } from 'react'
import { Pipette } from 'lucide-react'
import { rgbToHex } from '../lib/color'
import { sampleCanvasColor } from '../lib/image'

interface Props {
  src: string
  onPick: (hex: string) => void
  alt: string
}

/**
 * Shows an image on a canvas. Clicking (or tapping) samples the averaged colour
 * under the pointer. Photos rarely show a polish's "true" colour — lighting and
 * white balance shift it — so the UI calls this a starting point.
 */
export function ImageColorPicker({ src, onPick, alt }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [ready, setReady] = useState(false)
  const [marker, setMarker] = useState<{ x: number; y: number; hex: string } | null>(null)

  useEffect(() => {
    setReady(false)
    setMarker(null)
    const img = new Image()
    img.onload = () => {
      const c = canvasRef.current
      if (!c) return
      const scale = Math.min(1, 720 / Math.max(img.naturalWidth, img.naturalHeight))
      c.width = Math.round(img.naturalWidth * scale)
      c.height = Math.round(img.naturalHeight * scale)
      c.getContext('2d', { willReadFrequently: true })?.drawImage(img, 0, 0, c.width, c.height)
      setReady(true)
    }
    img.src = src
  }, [src])

  const handlePointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current
    const ctx = c?.getContext('2d', { willReadFrequently: true })
    if (!c || !ctx || !ready) return
    const rect = c.getBoundingClientRect()
    const fx = (e.clientX - rect.left) / rect.width
    const fy = (e.clientY - rect.top) / rect.height
    const hex = rgbToHex(sampleCanvasColor(ctx, fx * c.width, fy * c.height, 4))
    setMarker({ x: fx * 100, y: fy * 100, hex })
    onPick(hex)
  }

  return (
    <div className="relative overflow-hidden rounded-2xl bg-cream ring-1 ring-ink/20">
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointer}
        role="img"
        aria-label={`${alt}. Click to sample a colour.`}
        className="block max-h-72 w-full cursor-crosshair object-contain"
      />
      {!ready && <div className="skeleton absolute inset-0" />}
      {marker && (
        <span
          className="pointer-events-none absolute size-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white shadow-[0_0_0_1px_rgb(0_0_0/0.25),0_4px_10px_rgb(0_0_0/0.25)]"
          style={{ left: `${marker.x}%`, top: `${marker.y}%`, background: marker.hex }}
        />
      )}
      <p className="absolute bottom-2 left-2 inline-flex items-center gap-1.5  rounded-lg border border-line-strong bg-paper px-2 py-1 text-xs font-semibold text-ink">
        <Pipette size={13} /> Tap the polish to sample its colour
      </p>
    </div>
  )
}
