/**
 * Domain types. These shapes are what gets stored in IndexedDB and, later,
 * what gets written to JSON backups — change them with a migration.
 */

export const FINISHES = [
  'creme',
  'jelly',
  'sheer',
  'shimmer',
  'glitter',
  'holographic',
  'magnetic',
  'metallic',
  'pearl',
  'chrome',
  'thermal',
] as const

export type Finish = (typeof FINISHES)[number]

export const FINISH_LABELS: Record<Finish, string> = {
  creme: 'Creme',
  jelly: 'Jelly',
  sheer: 'Sheer',
  shimmer: 'Shimmer',
  glitter: 'Glitter',
  holographic: 'Holographic',
  magnetic: 'Magnetic',
  metallic: 'Metallic',
  pearl: 'Pearl',
  chrome: 'Chrome',
  thermal: 'Thermal',
}

/** Finishes where a second colour (shift / flash / warm state) is meaningful. */
export const FINISHES_WITH_SECONDARY: Finish[] = ['thermal', 'magnetic', 'holographic', 'glitter', 'shimmer']

export const OPACITY_LEVELS = ['sheer', 'semi-sheer', 'buildable', 'opaque'] as const
export type OpacityLevel = (typeof OPACITY_LEVELS)[number]
export const OPACITY_LABELS: Record<OpacityLevel, string> = {
  sheer: 'Sheer',
  'semi-sheer': 'Semi-sheer',
  buildable: 'Buildable',
  opaque: 'Opaque',
}

export interface Polish {
  id: string
  brand: string
  name: string
  /** Main bottle colour, normalised "#RRGGBB" */
  hex: string
  /** Optional shift/flash/warm colour for thermal, magnetic, glitter, etc. */
  secondaryHex?: string
  finish: Finish
  opacity: OpacityLevel
  /** Coats needed for full coverage */
  coats: number
  notes: string
  favourite: boolean
  /** Key into the `images` object store */
  imageId?: string
  /** True for the bundled sample shades — never part of the user's own collection */
  isDemo: boolean
  createdAt: number
  updatedAt: number
}

export type PolishInput = Omit<Polish, 'id' | 'createdAt' | 'updatedAt' | 'isDemo'> & {
  isDemo?: boolean
}

/** Saved Layering Lab combination (built in Phase 3; the store exists now so the dashboard can read it). */
export interface Combination {
  id: string
  name: string
  favourite: boolean
  layers: {
    polishId: string
    opacity: number
    coats: number
    finish: Finish
    visible: boolean
  }[]
  previewImageId?: string
  notes: string
  createdAt: number
  updatedAt: number
}

/** Mani Diary entry (built in Phase 5). */
export interface Manicure {
  id: string
  name: string
  date: string // ISO yyyy-mm-dd
  polishIds: string[]
  baseCoat?: string
  topCoat?: string
  wearDays?: number
  notes: string
  imageIds: string[]
  createdAt: number
  updatedAt: number
}

export interface StoredImage {
  id: string
  blob: Blob
  type: string
  width: number
  height: number
  createdAt: number
}
