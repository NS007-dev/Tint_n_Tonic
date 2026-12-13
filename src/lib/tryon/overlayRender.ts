import type { Combination, CombinationLayer, Finish, Polish, TopCoat } from '../../data/types'
import type { NailShape } from '../preferences'
import { resolveLayers, type ResolvedLayer } from '../layering/compose'
import { paintLayerStack } from '../layering/render'
import { NAIL_VIEW_H, NAIL_VIEW_W } from '../nailShapes'
import type { NailRegion } from './calibration'
import { nailOutline, nailOutlineLocal, regionTheta, type Point } from './nailOutline'
import { shadeNail } from './relight'

/**
 * Draws a camera frame (or a frozen photo) with polish painted into the ESTIMATED nail
 * regions. Colour, coverage, layering and finish effects come from the Phase 3 layering
 * engine (resolveLayers + paintLayerStack); this module handles placement, the natural
 * nail silhouette (nailOutline) and lighting/curvature/finish shading (shadeNail).
 */

export interface TryOnLook {
  layers: ResolvedLayer[]
  topCoat: TopCoat
}

/** A single polish as a one-layer stack (its own coats), optionally with a different finish. */
export function lookForPolish(polish: Polish, opts: { finish?: Finish; topCoat?: TopCoat } = {}): TryOnLook {
  const layer: CombinationLayer = { polishId: polish.id, opacity: 1, coats: polish.coats, finish: opts.finish ?? polish.finish, visible: true }
  return { layers: resolveLayers([layer], (id) => (id === polish.id ? polish : undefined)), topCoat: opts.topCoat ?? 'glossy' }
}

/** A saved Lab combination, resolved against the live stash (missing polishes are skipped). */
export function lookForCombination(c: Combination, getPolish: (id: string) => Polish | undefined, topCoat?: TopCoat): TryOnLook {
  return { layers: resolveLayers(c.layers, getPolish), topCoat: topCoat ?? c.topCoat ?? 'none' }
}

export interface FrameOptions {
  /** Draw mirrored (front camera "selfie" view) */
  mirror: boolean
  /** false = the "before" view: camera only */
  showPolish: boolean
  /** 0..1 overall polish strength */
  strength: number
  shape: NailShape
  /** Draw the estimated outlines (calibration aid) */
  outlines?: boolean
  /** Highlight one nail (manual editor) */
  selectedKey?: string | null
}

export type DrawableRegion = NailRegion & { alpha?: number; key?: string }

let scratch: HTMLCanvasElement | null = null
let maskCanvas: HTMLCanvasElement | null = null
const getCanvas = (c: HTMLCanvasElement | null) => c ?? document.createElement('canvas')

function tracePolygon(c: CanvasRenderingContext2D, pts: readonly Point[]) {
  c.beginPath()
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
  c.closePath()
}

function paintNail(ctx: CanvasRenderingContext2D, source: CanvasImageSource, r: DrawableRegion, look: TryOnLook, opts: FrameOptions) {
  const frameW = ctx.canvas.width
  const frameH = ctx.canvas.height
  const margin = Math.ceil(Math.max(2, Math.max(r.width, r.length) * 0.08))
  const sw = Math.min(640, Math.ceil(r.width) + margin * 2)
  const sh = Math.min(640, Math.ceil(r.length) + margin * 2)
  if (sw < 3 || sh < 3 || r.width < 1 || r.length < 1) return
  scratch = getCanvas(scratch)
  maskCanvas = getCanvas(maskCanvas)
  scratch.width = sw
  scratch.height = sh
  maskCanvas.width = sw
  maskCanvas.height = sh
  const s = scratch.getContext('2d', { willReadFrequently: true })
  const m = maskCanvas.getContext('2d', { willReadFrequently: true })
  if (!s || !m) return
  const t = regionTheta(r)

  // 1. the real nail, rotated upright (free edge at the top)
  s.setTransform(1, 0, 0, 1, 0, 0)
  s.translate(sw / 2, sh / 2)
  s.rotate(-t)
  s.translate(-r.cx, -r.cy)
  // only the patch's own neighbourhood of the frame (drawing the whole frame per nail is the main cost)
  const reach = Math.hypot(sw, sh) / 2 + 2
  const bx = Math.max(0, Math.floor(r.cx - reach))
  const by = Math.max(0, Math.floor(r.cy - reach))
  const bw = Math.min(frameW, Math.ceil(r.cx + reach)) - bx
  const bh = Math.min(frameH, Math.ceil(r.cy + reach)) - by
  if (bw > 0 && bh > 0) s.drawImage(source, bx, by, bw, bh, bx, by, bw, bh)
  const original = s.getImageData(0, 0, sw, sh)

  // 2. polish layers from the Phase 3 engine, in 60×90 nail space stretched over the region box
  s.setTransform(1, 0, 0, 1, 0, 0)
  s.translate(sw / 2 - r.width / 2, sh / 2 - r.length / 2)
  s.scale(r.width / NAIL_VIEW_W, r.length / NAIL_VIEW_H)
  paintLayerStack(s, look.layers)
  s.setTransform(1, 0, 0, 1, 0, 0)
  const polished = s.getImageData(0, 0, sw, sh)

  // 3. hard, anti-aliased natural nail outline (feathering happens inward in shadeNail)
  m.setTransform(1, 0, 0, 1, 0, 0)
  m.clearRect(0, 0, sw, sh)
  m.translate(sw / 2, sh / 2)
  m.fillStyle = '#000'
  tracePolygon(m, nailOutlineLocal(r.width, r.length, opts.shape, r.finger))
  m.fill()
  const mask = m.getImageData(0, 0, sw, sh)

  // 4. lighting, curvature and finish
  shadeNail(original.data, polished.data, mask.data, polished.data, {
    topCoat: look.topCoat,
    strength: opts.strength,
    width: sw,
    height: sh,
    nail: { cx: sw / 2, cy: sh / 2, halfWidth: r.width / 2, halfLength: r.length / 2 },
  })
  s.putImageData(polished, 0, 0)

  // 5. back into place on the frame
  ctx.save()
  ctx.translate(r.cx, r.cy)
  ctx.rotate(t)
  ctx.globalAlpha = Math.max(0, Math.min(1, r.alpha ?? 1))
  ctx.drawImage(scratch, -sw / 2, -sh / 2)
  ctx.restore()
}

function strokeOutline(ctx: CanvasRenderingContext2D, r: DrawableRegion, shape: NailShape, selected: boolean) {
  ctx.save()
  const lw = Math.max(1.2, r.width * 0.045)
  ctx.lineWidth = selected ? lw * 1.8 : lw
  ctx.setLineDash(selected ? [] : [lw * 3.5, lw * 2.8])
  ctx.strokeStyle = selected ? '#FFF8EE' : 'rgba(255,248,238,0.85)'
  tracePolygon(ctx, nailOutline(r, shape))
  ctx.stroke()
  ctx.restore()
}

/**
 * Draws one frame. The canvas must have the source's pixel size; regions are in source pixels.
 * Returns how many nails were painted.
 */
export function drawTryOnFrame(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  regions: DrawableRegion[],
  look: TryOnLook | null,
  opts: FrameOptions,
): number {
  const { width, height } = ctx.canvas
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  if (opts.mirror) ctx.setTransform(-1, 0, 0, 1, width, 0)
  ctx.drawImage(source, 0, 0, width, height)
  let painted = 0
  if (opts.showPolish && look && look.layers.some((l) => l.drawn)) {
    for (const r of regions) {
      if ((r.alpha ?? 1) <= 0.01) continue
      paintNail(ctx, source, r, look, opts)
      painted++
    }
  }
  if (opts.outlines) for (const r of regions) strokeOutline(ctx, r, opts.shape, r.key === opts.selectedKey)
  ctx.restore()
  return painted
}

/** PNG of the canvas as currently shown — only ever called from an explicit user action. */
export function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not create the image.'))), 'image/png'))
}
