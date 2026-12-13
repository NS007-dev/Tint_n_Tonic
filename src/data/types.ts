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

export const TOP_COATS = ['none', 'glossy', 'matte'] as const
export type TopCoat = (typeof TOP_COATS)[number]
export const TOP_COAT_LABELS: Record<TopCoat, string> = { none: 'No top coat', glossy: 'Glossy', matte: 'Matte' }

export const MAX_LAYER_COATS = 5

export interface CombinationLayer {
  /** May point at a polish that has since been deleted; the Lab shows it as missing. */
  polishId: string
  /** 0..1 — multiplies the layer's built-up coverage */
  opacity: number
  /** 1..MAX_LAYER_COATS */
  coats: number
  /** Finish used for this layer (defaults to the polish's own finish) */
  finish: Finish
  visible: boolean
}

/** Saved Layering Lab combination. layers[0] is the base; later layers sit on top. */
export interface Combination {
  id: string
  name: string
  favourite: boolean
  layers: CombinationLayer[]
  /** Optional since Phase 3; records without it (pre-Phase-3 backups) mean 'none'. */
  topCoat?: TopCoat
  /** PNG snapshot rendered when saved (stored in `images`) */
  previewImageId?: string
  notes: string
  createdAt: number
  updatedAt: number
}

export type CombinationInput = Pick<Combination, 'name' | 'notes' | 'favourite' | 'layers' | 'topCoat'>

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
