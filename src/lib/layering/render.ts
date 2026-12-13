import type { TopCoat } from '../../data/types'
import type { NailShape } from '../preferences'
import { darken, hexToRgb, lighten, mixHex } from '../color'
import { FREE_EDGE, NAIL_BED, NAIL_PATHS, NAIL_VIEW_H, NAIL_VIEW_W } from '../nailShapes'
import { seededRandom } from '../random'
import { JELLY_MULTIPLY, glitterFlakeCount, type ResolvedLayer } from './compose'

/**
 * Canvas renderer for a layered nail. Paints bottom → top so real alpha compositing
 * does the blending: a sheer over a dark base stays dark, glitter under a jelly gets
 * tinted, etc. Returns a short log of what was drawn (used by tests and debugging).
 */

export interface RenderOptions {
  topCoat: TopCoat
  shape: NailShape
  /** Canvas pixel size; drawing is scaled from the 60×90 nail space */
  width: number
  height: number
}

const rgba = (hex: string, a: number) => {
  const { r, g, b } = hexToRgb(hex)
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, a))})`
}

function nailPath(shape: NailShape): Path2D {
  return new Path2D(NAIL_PATHS[shape])
}

function fillAll(ctx: CanvasRenderingContext2D, style: string | CanvasGradient, alpha: number, op: GlobalCompositeOperation = 'source-over') {
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha))
  ctx.globalCompositeOperation = op
  ctx.fillStyle = style
  ctx.fillRect(0, 0, NAIL_VIEW_W, NAIL_VIEW_H)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
}

function drawLayer(ctx: CanvasRenderingContext2D, l: ResolvedLayer, log: string[]) {
  const { hex, secondaryHex, alpha, finish } = l
  const rand = seededRandom(l.seed)

  // ---- body colour ----
  if (finish === 'metallic' || finish === 'chrome') {
    const g = ctx.createLinearGradient(0, 0, NAIL_VIEW_W, NAIL_VIEW_H * 0.3)
    const strong = finish === 'chrome'
    g.addColorStop(0, darken(hex, strong ? 0.5 : 0.32))
    g.addColorStop(0.22, strong ? '#FFFFFF' : lighten(hex, 0.45))
    g.addColorStop(0.45, darken(hex, strong ? 0.3 : 0.18))
    g.addColorStop(0.68, lighten(hex, strong ? 0.65 : 0.32))
    g.addColorStop(1, darken(hex, strong ? 0.45 : 0.35))
    fillAll(ctx, g, alpha)
  } else if (finish === 'thermal') {
    const g = ctx.createLinearGradient(0, NAIL_VIEW_H, 0, 0)
    g.addColorStop(0.3, hex)
    g.addColorStop(1, secondaryHex)
    fillAll(ctx, g, alpha)
  } else if (finish === 'jelly') {
    fillAll(ctx, hex, alpha * (1 - JELLY_MULTIPLY))
    fillAll(ctx, hex, alpha * JELLY_MULTIPLY, 'multiply')
  } else {
    fillAll(ctx, hex, alpha)
  }
  log.push(`layer:${finish}`)

  // ---- finish effects ----
  if (finish === 'shimmer') {
    const n = 110
    for (let i = 0; i < n; i++) {
      const x = 4 + rand() * 52
      const y = 2 + rand() * 86
      const r = 0.25 + rand() * 0.5
      ctx.globalAlpha = Math.min(1, (0.35 + rand() * 0.55) * Math.max(alpha, 0.35) * l.layer.opacity)
      ctx.fillStyle = rand() > 0.45 ? '#FFFFFF' : secondaryHex
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
    log.push(`particles:${n}`)
  } else if (finish === 'glitter') {
    const n = glitterFlakeCount(l.layer.coats, l.layer.opacity)
    for (let i = 0; i < n; i++) {
      const x = 4 + rand() * 52
      const y = 2 + rand() * 86
      const s = 0.9 + rand() * 1.6
      const pick = rand()
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(rand() * Math.PI)
      // flakes are solid pieces: their opacity follows the layer slider, not the clear base
      ctx.globalAlpha = Math.min(1, (0.65 + rand() * 0.35) * l.layer.opacity)
      ctx.fillStyle = pick > 0.6 ? '#FFFFFF' : pick > 0.25 ? secondaryHex : lighten(hex, 0.25)
      ctx.fillRect(-s / 2, -s / 2, s, s)
      ctx.globalAlpha *= 0.8
      ctx.fillStyle = '#FFFFFF'
      ctx.fillRect(-s / 2, -s / 2, s * 0.45, s * 0.3) // tiny facet highlight
      ctx.restore()
    }
    log.push(`flakes:${n}`)
  } else if (finish === 'pearl') {
    const g = ctx.createRadialGradient(22, 30, 2, 26, 36, 46)
    g.addColorStop(0, 'rgba(255,255,255,0.85)')
    g.addColorStop(0.45, rgba(mixHex(secondaryHex, '#D9CBE9', 0.5), 0.4))
    g.addColorStop(1, 'rgba(255,255,255,0)')
    fillAll(ctx, g, alpha * 0.9)
    log.push('sheen:pearl')
  } else if (finish === 'holographic') {
    const g = ctx.createLinearGradient(0, 0, NAIL_VIEW_W, NAIL_VIEW_H)
    ;['#FF9AD5', '#FFE27A', '#8AF5C8', '#7EC8FF', '#C99BFF', '#FF9AD5'].forEach((c, i, a) => g.addColorStop(i / (a.length - 1), c))
    fillAll(ctx, g, alpha * 0.45, 'soft-light')
    fillAll(ctx, g, alpha * 0.18)
    log.push('sheen:holo')
  } else if (finish === 'magnetic') {
    const g = ctx.createLinearGradient(0, 0, NAIL_VIEW_W, NAIL_VIEW_H)
    g.addColorStop(0.3, rgba(secondaryHex, 0))
    g.addColorStop(0.5, rgba(lighten(secondaryHex, 0.35), 0.95))
    g.addColorStop(0.7, rgba(secondaryHex, 0))
    fillAll(ctx, g, alpha)
    log.push('sheen:magnetic')
  }
}

function drawTopCoat(ctx: CanvasRenderingContext2D, topCoat: TopCoat, log: string[]) {
  if (topCoat === 'matte') {
    // flat, slightly hazy surface with a broad diffuse sheen and no sharp highlight
    fillAll(ctx, '#FFFFFF', 0.1)
    const g = ctx.createLinearGradient(0, 0, NAIL_VIEW_W, 0)
    g.addColorStop(0, 'rgba(255,255,255,0)')
    g.addColorStop(0.35, 'rgba(255,255,255,0.12)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    fillAll(ctx, g, 1)
    log.push('topcoat:matte')
    return
  }
  const strength = topCoat === 'glossy' ? 0.95 : 0.5
  const g = ctx.createLinearGradient(14, 0, 24, 0)
  g.addColorStop(0, 'rgba(255,255,255,0)')
  g.addColorStop(0.4, `rgba(255,255,255,${strength})`)
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.moveTo(15, 20)
  ctx.bezierCurveTo(15, 13, 19, 9, 23, 9)
  ctx.bezierCurveTo(21, 22, 20, 44, 21, 70)
  ctx.bezierCurveTo(17, 66, 15, 56, 15, 44)
  ctx.closePath()
  ctx.fill()
  ctx.globalAlpha = topCoat === 'glossy' ? 0.75 : 0.4
  ctx.fillStyle = '#FFFFFF'
  ctx.beginPath()
  ctx.ellipse(40, 15, 3.6, 2, 0, 0, Math.PI * 2)
  ctx.fill()
  if (topCoat === 'glossy') {
    // extra wet-look reflection along the free edge
    ctx.globalAlpha = 0.35
    ctx.beginPath()
    ctx.ellipse(38, 78, 8, 1.6, -0.15, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1
  log.push(`topcoat:${topCoat}`)
}

/**
 * Paints the colour layers (with their finish effects) into the 60×90 nail space of the
 * current transform, over whatever is already there. Shared by the Lab preview (over a
 * drawn nail bed) and Try-On (over the real nail from the camera).
 */
export function paintLayerStack(ctx: CanvasRenderingContext2D, layers: ResolvedLayer[], log: string[] = []): string[] {
  for (const l of layers) if (l.drawn) drawLayer(ctx, l, log)
  return log
}

/** Draws the full nail. Returns a log such as ['bed', 'layer:jelly', 'flakes:44', 'curvature', 'topcoat:glossy', 'rim']. */
export function drawLayeredNail(ctx: CanvasRenderingContext2D, layers: ResolvedLayer[], opts: RenderOptions): string[] {
  const log: string[] = []
  const nail = nailPath(opts.shape)
  ctx.save()
  ctx.clearRect(0, 0, opts.width, opts.height)
  ctx.scale(opts.width / NAIL_VIEW_W, opts.height / NAIL_VIEW_H)

  // soft drop shadow
  ctx.save()
  ctx.translate(0, 1.6)
  ctx.fillStyle = 'rgba(135,61,82,0.14)'
  ctx.fill(nail)
  ctx.restore()

  ctx.save()
  ctx.clip(nail)
  ctx.fillStyle = NAIL_BED
  ctx.fillRect(0, 0, NAIL_VIEW_W, NAIL_VIEW_H)
  ctx.fillStyle = FREE_EDGE
  ctx.fillRect(0, 0, NAIL_VIEW_W, 15)
  log.push('bed')

  paintLayerStack(ctx, layers, log)

  // curvature: edges fall into shadow, which keeps the nail looking three-dimensional
  const top = layers.filter((l) => l.drawn).at(-1)
  const edge = top ? darken(top.hex, 0.45) : '#8A5A5A'
  const curve = ctx.createRadialGradient(30, 42, 12, 30, 45, 50)
  curve.addColorStop(0, rgba(edge, 0))
  curve.addColorStop(1, rgba(edge, 0.38))
  fillAll(ctx, curve, 1)
  log.push('curvature')

  drawTopCoat(ctx, opts.topCoat, log)
  ctx.restore()

  ctx.lineWidth = 0.7
  ctx.strokeStyle = 'rgba(80,40,50,0.22)'
  ctx.stroke(nail)
  log.push('rim')
  ctx.restore()
  return log
}

/** Renders off-screen to a PNG (for the saved preview image). Returns null where Canvas isn't available. */
export async function renderNailToBlob(layers: ResolvedLayer[], topCoat: TopCoat, shape: NailShape, width = 240): Promise<{ blob: Blob; width: number; height: number } | null> {
  if (typeof document === 'undefined' || typeof Path2D === 'undefined') return null
  const height = Math.round(width * 1.5)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  drawLayeredNail(ctx, layers, { topCoat, shape, width, height })
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  return blob ? { blob, width, height } : null
}
