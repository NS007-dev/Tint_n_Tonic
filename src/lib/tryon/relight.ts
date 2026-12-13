import type { TopCoat } from '../../data/types'

/**
 * Turns flat painted polish into a lit, curved nail, using the camera's real lighting.
 * Pure: works on RGBA arrays of one upright nail patch (free edge at the top), so it's
 * fast, deterministic and unit-testable.
 *
 * Per pixel inside the nail:
 *   light     = SMOOTHED camera luminance (normalised convolution inside the mask) / its mean.
 *               Smoothing keeps the broad lighting (which side is lit, shadow towards the
 *               knuckle) but drops the nail's own texture (lunula, white free edge, ridges,
 *               sensor noise), which is what made the old overlay look blotchy.
 *   curvature = synthetic transverse curvature: the plate falls away towards the sidewalls,
 *               with a little shade at the cuticle.
 *   highlight = a soft specular strip on the side the camera light comes from; sharp and
 *               bright for glossy, softer with no top coat, none for matte (which gets a
 *               broad haze and lower contrast instead).
 *   glints    = genuine bright camera highlights pass through on glossy / no top coat.
 *   alpha     = mask × an INWARD-only feather × strength: edges are soft but alpha is
 *               never larger than the hard outline's coverage, so nothing spills onto skin.
 * Sheer coverage itself comes from the layering engine (the painted layers are
 * translucent over the real nail), so sheers still show the nail through.
 */

export interface ShadeOptions {
  topCoat: TopCoat
  /** 0..1 overall overlay strength (the intensity slider) */
  strength: number
  /** patch size in pixels */
  width: number
  height: number
  /** nail centre and half-extent within the patch, for curvature/highlight placement */
  nail: { cx: number; cy: number; halfWidth: number; halfLength: number }
}

interface FinishLook {
  /** how much of the camera's broad light variation is kept */
  lightKeep: number
  shadeRange: [number, number]
  /** darkening at the sidewalls */
  curvature: number
  /** synthetic highlight: peak (0..1), width (in half-widths) */
  highlight: number
  highlightWidth: number
  /** pass-through of real camera glints */
  glint: number
  /** matte haze towards an off-white */
  haze: number
}

export const FINISH_LOOK: Record<TopCoat, FinishLook> = {
  glossy: { lightKeep: 0.8, shadeRange: [0.68, 1.25], curvature: 0.24, highlight: 0.46, highlightWidth: 0.11, glint: 1, haze: 0 },
  none: { lightKeep: 0.75, shadeRange: [0.7, 1.22], curvature: 0.2, highlight: 0.26, highlightWidth: 0.18, glint: 0.55, haze: 0 },
  matte: { lightKeep: 0.5, shadeRange: [0.8, 1.12], curvature: 0.12, highlight: 0, highlightWidth: 0.4, glint: 0, haze: 0.08 },
}

const lumAt = (d: Uint8ClampedArray, i: number) => 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)

/** Separable box blur (running sums, clamped edges), `passes` times. Returns a new array. */
export function boxBlur(src: Float32Array, w: number, h: number, radius: number, passes = 2): Float32Array {
  const r = Math.max(0, Math.floor(radius))
  let a = Float32Array.from(src)
  if (r === 0 || w === 0 || h === 0) return a
  const b = new Float32Array(a.length)
  const n = 2 * r + 1
  for (let p = 0; p < passes; p++) {
    // horizontal a → b
    for (let y = 0; y < h; y++) {
      const row = y * w
      let sum = 0
      for (let k = -r; k <= r; k++) sum += a[row + Math.min(w - 1, Math.max(0, k))]
      for (let x = 0; x < w; x++) {
        b[row + x] = sum / n
        sum += a[row + Math.min(w - 1, x + r + 1)] - a[row + Math.max(0, x - r)]
      }
    }
    // vertical b → a
    for (let x = 0; x < w; x++) {
      let sum = 0
      for (let k = -r; k <= r; k++) sum += b[Math.min(h - 1, Math.max(0, k)) * w + x]
      for (let y = 0; y < h; y++) {
        a[y * w + x] = sum / n
        sum += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x]
      }
    }
  }
  return a
}

/**
 * @param original  camera pixels of the nail patch
 * @param polished  same patch after painting the polish layers over it
 * @param mask      hard (anti-aliased) nail outline, alpha channel used
 * @param out       destination (may be `polished`)
 */
export function shadeNail(
  original: Uint8ClampedArray,
  polished: Uint8ClampedArray,
  mask: Uint8ClampedArray,
  out: Uint8ClampedArray,
  { topCoat, strength, width: w, height: h, nail }: ShadeOptions,
): void {
  const N = w * h
  const look = FINISH_LOOK[topCoat]
  const hard = new Float32Array(N)
  const lum = new Float32Array(N)
  const lumMasked = new Float32Array(N)
  for (let p = 0, i = 0; p < N; p++, i += 4) {
    const m = mask[i + 3] / 255
    hard[p] = m
    lum[p] = lumAt(original, i)
    lumMasked[p] = lum[p] * m
  }

  // inward feather (~3.5% of the nail width, at least 1 px)
  const feather = boxBlur(hard, w, h, Math.max(1, Math.round(nail.halfWidth * 0.07)), 1)
  // smoothed lighting: normalised convolution so surrounding skin doesn't leak in
  const lightR = Math.max(2, Math.round(nail.halfWidth * 0.4))
  const num = boxBlur(lumMasked, w, h, lightR)
  const den = boxBlur(hard, w, h, lightR)

  let sum = 0
  let weight = 0
  let left = 0
  let leftW = 0
  let right = 0
  let rightW = 0
  const smooth = new Float32Array(N)
  for (let p = 0; p < N; p++) {
    if (hard[p] <= 0) continue
    const s = den[p] > 1e-3 ? num[p] / den[p] : lum[p]
    smooth[p] = s
    sum += s * hard[p]
    weight += hard[p]
    const x = p % w
    if (x < nail.cx) {
      left += s * hard[p]
      leftW += hard[p]
    } else {
      right += s * hard[p]
      rightW += hard[p]
    }
  }
  const mean = weight > 0 ? Math.max(8, sum / weight) : 128
  // the highlight sits on the side the light comes from (left by default)
  const lightSide = rightW > 0 && leftW > 0 && right / rightW > (left / leftW) * 1.03 ? 1 : -1
  const [lo, hi] = look.shadeRange
  const st = clamp01(strength)
  const hlCentre = lightSide * 0.38
  const hlSigma2 = 2 * look.highlightWidth * look.highlightWidth

  for (let p = 0, i = 0; p < N; p++, i += 4) {
    const hm = hard[p]
    if (hm <= 0) {
      out[i + 3] = 0
      continue
    }
    const x = p % w
    const y = (p - x) / w
    const nx = (x + 0.5 - nail.cx) / nail.halfWidth // −1..1 across
    const ny = (y + 0.5 - nail.cy) / nail.halfLength // −1 free edge .. 1 cuticle
    const light = 1 + look.lightKeep * (smooth[p] / mean - 1)
    const shade = Math.max(lo, Math.min(hi, light))
    const ax = Math.min(1, Math.abs(nx))
    const curv = 1 - look.curvature * Math.pow(ax, 2.4) - 0.07 * clamp01((ny - 0.55) / 0.45)
    let hl = 0
    if (look.highlight > 0) {
      // a strip that bends slightly with the plate's curve and fades towards both ends
      const dx = nx - (hlCentre + 0.1 * ny * ny * -lightSide)
      const along = clamp01((ny + 0.85) / 0.25) * clamp01((0.6 - ny) / 0.35)
      hl = look.highlight * Math.exp(-(dx * dx) / hlSigma2) * along * 255
    }
    let glint = 0
    if (look.glint > 0 && lum[p] > 215 && lum[p] > smooth[p] * 1.25) glint = (lum[p] - smooth[p] * 1.25) * look.glint
    const k = shade * curv
    let r = polished[i] * k + hl + glint
    let g = polished[i + 1] * k + hl + glint
    let b = polished[i + 2] * k + hl + glint
    if (look.haze > 0) {
      r += (232 - r) * look.haze
      g += (229 - g) * look.haze
      b += (228 - b) * look.haze
    }
    out[i] = r
    out[i + 1] = g
    out[i + 2] = b
    const edge = Math.min(hm, clamp01(2 * feather[p] - 0.5))
    out[i + 3] = (edge * st * 255) | 0
  }
}
