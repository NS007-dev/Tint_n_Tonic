/**
 * Colour utilities. Pure functions, no DOM.
 *
 * Colour distance uses CIEDE2000 in CIELAB space (D65). It's a perceptual
 * approximation — screens, photos and real lacquer all differ — so any UI
 * built on it should talk about "close" or "similar", never "exact".
 */

export interface RGB {
  r: number
  g: number
  b: number
}
export interface HSL {
  h: number
  s: number
  l: number
}
export interface LAB {
  L: number
  a: number
  b: number
}

const HEX_RE = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i

export function isValidHex(value: string): boolean {
  return HEX_RE.test(value.trim())
}

/** Normalises "abc", "#ABC", "#aabbcc" → "#AABBCC". Returns null for invalid input. */
export function normalizeHex(value: string): string | null {
  const m = value.trim().match(HEX_RE)
  if (!m) return null
  let h = m[1]
  if (h.length === 3) h = h.split('').map((c) => c + c).join('')
  return `#${h.toUpperCase()}`
}

export function hexToRgb(hex: string): RGB {
  const n = normalizeHex(hex)
  if (!n) throw new Error(`Invalid hex colour: ${hex}`)
  const v = parseInt(n.slice(1), 16)
  return { r: (v >> 16) & 255, g: (v >> 8) & 255, b: v & 255 }
}

const clamp255 = (v: number) => Math.max(0, Math.min(255, Math.round(v)))

export function rgbToHex({ r, g, b }: RGB): string {
  return (
    '#' +
    [r, g, b]
      .map((c) => clamp255(c).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  )
}

export function rgbToHsl({ r, g, b }: RGB): HSL {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const l = (max + min) / 2
  let h = 0
  let s = 0
  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0)
    else if (max === gn) h = (bn - rn) / d + 2
    else h = (rn - gn) / d + 4
    h *= 60
  }
  return { h, s: s * 100, l: l * 100 }
}

export function hslToRgb({ h, s, l }: HSL): RGB {
  const sn = s / 100
  const ln = l / 100
  const k = (n: number) => (n + h / 30) % 12
  const a = sn * Math.min(ln, 1 - ln)
  const f = (n: number) => ln - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  return { r: f(0) * 255, g: f(8) * 255, b: f(4) * 255 }
}

export const hexToHsl = (hex: string) => rgbToHsl(hexToRgb(hex))

/** Mixes two hex colours. t=0 → a, t=1 → b. */
export function mixHex(a: string, b: string, t: number): string {
  const A = hexToRgb(a)
  const B = hexToRgb(b)
  return rgbToHex({ r: A.r + (B.r - A.r) * t, g: A.g + (B.g - A.g) * t, b: A.b + (B.b - A.b) * t })
}

export const lighten = (hex: string, t: number) => mixHex(hex, '#FFFFFF', t)
export const darken = (hex: string, t: number) => mixHex(hex, '#000000', t)

/** WCAG relative luminance, 0..1 */
export function luminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex)
  const lin = (c: number) => {
    const s = c / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

export const isDark = (hex: string) => luminance(hex) < 0.22

export function rgbToLab({ r, g, b }: RGB): LAB {
  const lin = (c: number) => {
    const s = c / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  const R = lin(r)
  const G = lin(g)
  const B = lin(b)
  // sRGB → XYZ (D65), normalised by the reference white
  const x = (R * 0.4124564 + G * 0.3575761 + B * 0.1804375) / 0.95047
  const y = R * 0.2126729 + G * 0.7151522 + B * 0.072175
  const z = (R * 0.0193339 + G * 0.119192 + B * 0.9503041) / 1.08883
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (841 / 108) * t + 4 / 29)
  const fx = f(x)
  const fy = f(y)
  const fz = f(z)
  return { L: 116 * fy - 16, a: 500 * (fx - fy), b: 200 * (fy - fz) }
}

export const hexToLab = (hex: string) => rgbToLab(hexToRgb(hex))

/** CIEDE2000 colour difference. ~1 is barely perceptible, <5 is close, >20 is clearly different. */
export function deltaE2000(lab1: LAB, lab2: LAB): number {
  const { L: L1, a: a1, b: b1 } = lab1
  const { L: L2, a: a2, b: b2 } = lab2
  const rad = Math.PI / 180
  const C1 = Math.hypot(a1, b1)
  const C2 = Math.hypot(a2, b2)
  const Cbar = (C1 + C2) / 2
  const G = 0.5 * (1 - Math.sqrt(Cbar ** 7 / (Cbar ** 7 + 25 ** 7)))
  const a1p = (1 + G) * a1
  const a2p = (1 + G) * a2
  const C1p = Math.hypot(a1p, b1)
  const C2p = Math.hypot(a2p, b2)
  const h = (bb: number, ap: number) => {
    if (bb === 0 && ap === 0) return 0
    const deg = Math.atan2(bb, ap) / rad
    return deg >= 0 ? deg : deg + 360
  }
  const h1p = h(b1, a1p)
  const h2p = h(b2, a2p)
  const dLp = L2 - L1
  const dCp = C2p - C1p
  let dhp = 0
  if (C1p * C2p !== 0) {
    dhp = h2p - h1p
    if (dhp > 180) dhp -= 360
    else if (dhp < -180) dhp += 360
  }
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin((dhp * rad) / 2)
  const Lbp = (L1 + L2) / 2
  const Cbp = (C1p + C2p) / 2
  let hbp = h1p + h2p
  if (C1p * C2p !== 0) {
    if (Math.abs(h1p - h2p) > 180) hbp = h1p + h2p < 360 ? hbp + 360 : hbp - 360
    hbp /= 2
  }
  const T =
    1 -
    0.17 * Math.cos((hbp - 30) * rad) +
    0.24 * Math.cos(2 * hbp * rad) +
    0.32 * Math.cos((3 * hbp + 6) * rad) -
    0.2 * Math.cos((4 * hbp - 63) * rad)
  const dTheta = 30 * Math.exp(-(((hbp - 275) / 25) ** 2))
  const Rc = 2 * Math.sqrt(Cbp ** 7 / (Cbp ** 7 + 25 ** 7))
  const Sl = 1 + (0.015 * (Lbp - 50) ** 2) / Math.sqrt(20 + (Lbp - 50) ** 2)
  const Sc = 1 + 0.045 * Cbp
  const Sh = 1 + 0.015 * Cbp * T
  const Rt = -Math.sin(2 * dTheta * rad) * Rc
  return Math.sqrt(
    (dLp / Sl) ** 2 + (dCp / Sc) ** 2 + (dHp / Sh) ** 2 + Rt * (dCp / Sc) * (dHp / Sh),
  )
}

export const colorDistance = (hexA: string, hexB: string) => deltaE2000(hexToLab(hexA), hexToLab(hexB))

/** Human wording for a ΔE value. Deliberately hedged. */
export function describeDistance(dE: number): string {
  if (dE < 2) return 'Nearly identical'
  if (dE < 5) return 'Very close'
  if (dE < 10) return 'Similar'
  if (dE < 20) return 'Loosely related'
  return 'Different'
}

export type ColorFamily =
  | 'red'
  | 'pink'
  | 'orange'
  | 'yellow'
  | 'green'
  | 'blue'
  | 'purple'
  | 'brown'
  | 'nude'
  | 'neutral'

export const COLOR_FAMILIES: { id: ColorFamily; label: string; sample: string }[] = [
  { id: 'red', label: 'Reds', sample: '#B3243A' },
  { id: 'pink', label: 'Pinks', sample: '#E58FAE' },
  { id: 'orange', label: 'Corals & oranges', sample: '#EE7A4E' },
  { id: 'yellow', label: 'Yellows', sample: '#F2D365' },
  { id: 'green', label: 'Greens', sample: '#6E9E6A' },
  { id: 'blue', label: 'Blues', sample: '#5577B8' },
  { id: 'purple', label: 'Purples', sample: '#8A63B0' },
  { id: 'brown', label: 'Browns', sample: '#7A4E3A' },
  { id: 'nude', label: 'Nudes', sample: '#E2C2AE' },
  { id: 'neutral', label: 'Neutrals', sample: '#8C8C8C' },
]

/** Heuristic colour family from hue/saturation/lightness. Good enough for filtering. */
export function colorFamily(hex: string): ColorFamily {
  const { h, s, l } = hexToHsl(hex)
  if (s < 12 || l > 94 || l < 8) return 'neutral'
  const warm = h < 50 || h >= 340
  // pale, low-saturation warm tones read as nudes
  if (warm && ((l > 62 && s < 55) || (l > 84 && h >= 15))) return 'nude'
  if (warm && h >= 10 && h < 45 && l < 45 && s < 65) return 'brown'
  if (h >= 345 || h < 10) return l > 68 ? 'pink' : 'red'
  if (h < 42) return 'orange'
  if (h < 68) return 'yellow'
  if (h < 170) return 'green'
  if (h < 255) return 'blue'
  if (h < 290) return 'purple'
  return l > 55 || s > 70 ? 'pink' : 'purple'
}

/** A sortable key that groups by hue band, then lightness. Neutrals go last. */
export function hueSortKey(hex: string): number {
  const { h, s, l } = hexToHsl(hex)
  if (s < 12) return 1000 + (100 - l)
  // start the wheel at magenta-pink so reds and pinks sit together
  const shifted = (h + 30) % 360
  return Math.round(shifted / 15) * 100 + (100 - l) / 10
}
