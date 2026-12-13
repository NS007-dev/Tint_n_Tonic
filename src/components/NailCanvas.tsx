import { useEffect, useRef, useState } from 'react'
import type { TopCoat } from '../data/types'
import type { ResolvedLayer } from '../lib/layering/compose'
import { drawLayeredNail } from '../lib/layering/render'
import { usePreferences, type NailShape } from '../lib/preferences'

interface NailCanvasProps {
  layers: ResolvedLayer[]
  topCoat: TopCoat
  shape?: NailShape
  /** CSS width in px. Omit for a fluid canvas that fills its container (2:3 aspect). */
  size?: number
  /** Accessible description of what is drawn */
  label: string
  className?: string
}

/**
 * Canvas rendering of a layered nail. Redraws whenever the stack changes (one frame,
 * so dragging a slider stays smooth). Falls back to a plain message where Canvas is unavailable.
 */
export function NailCanvas({ layers, topCoat, shape, size, label, className = '' }: NailCanvasProps) {
  const [prefs] = usePreferences()
  const ref = useRef<HTMLCanvasElement>(null)
  const [unsupported, setUnsupported] = useState(false)
  const nailShape = shape ?? prefs.nailShape
  const [measured, setMeasured] = useState(0)

  // fluid canvases redraw at the new resolution when their container resizes
  useEffect(() => {
    if (size || !ref.current || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([entry]) => setMeasured(Math.round(entry.contentRect.width)))
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [size])

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const frame = requestAnimationFrame(() => {
      const ctx = typeof Path2D !== 'undefined' ? canvas.getContext('2d') : null
      if (!ctx) {
        setUnsupported(true)
        return
      }
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5)
      const cssW = size ?? (measured || canvas.clientWidth || 200)
      const w = Math.max(30, Math.round(cssW * dpr))
      const h = Math.round(w * 1.5)
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      drawLayeredNail(ctx, layers, { topCoat, shape: nailShape, width: w, height: h })
    })
    return () => cancelAnimationFrame(frame)
  }, [layers, topCoat, nailShape, size, measured])

  return (
    <div className={`relative ${className}`} style={size ? { width: size } : undefined}>
      <canvas
        ref={ref}
        role="img"
        aria-label={label}
        data-testid="nail-canvas"
        className="block aspect-[2/3] w-full"
        style={size ? { width: size, height: size * 1.5 } : undefined}
      />
      {unsupported && (
        <p className="absolute inset-0 flex items-center justify-center text-center text-xs text-ink-faint">Preview needs Canvas support</p>
      )}
    </div>
  )
}
