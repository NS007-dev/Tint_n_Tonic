import type { NailShape } from './preferences'

/**
 * Nail outlines in a 60×90 coordinate space (free edge at the top, cuticle at the bottom).
 * Shared by the SVG NailSwatch and the Canvas layering renderer so shapes always match.
 */
export const NAIL_VIEW_W = 60
export const NAIL_VIEW_H = 90

export const NAIL_PATHS: Record<NailShape, string> = {
  almond: 'M30 3 C44 3 52 22 52 42 L52 75 Q52 87 40 87 L20 87 Q8 87 8 75 L8 42 C8 22 16 3 30 3 Z',
  oval: 'M30 5 C46 5 52 17 52 32 L52 75 Q52 87 40 87 L20 87 Q8 87 8 75 L8 32 C8 17 14 5 30 5 Z',
  squoval: 'M16 5 L44 5 Q52 5 52 14 L52 75 Q52 87 40 87 L20 87 Q8 87 8 75 L8 14 Q8 5 16 5 Z',
  square: 'M10 5 L50 5 Q52 5 52 7 L52 75 Q52 87 40 87 L20 87 Q8 87 8 75 L8 7 Q8 5 10 5 Z',
  coffin: 'M19 3 L41 3 L52 38 L52 75 Q52 87 40 87 L20 87 Q8 87 8 75 L8 38 Z',
  stiletto: 'M30 1 C38 12 52 28 52 50 L52 75 Q52 87 40 87 L20 87 Q8 87 8 75 L8 50 C8 28 22 12 30 1 Z',
}

/** Natural nail-bed tone shown through sheer polish. */
export const NAIL_BED = '#F0D2C8'
/** Lighter free edge visible through sheer layers. */
export const FREE_EDGE = '#FBF1EC'
