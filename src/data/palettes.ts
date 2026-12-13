import type { Polish } from './types'
import { colorDistance } from '../lib/color'

/** Curated editorial palettes. Reused later by Colour Playground. */
export interface Palette {
  id: string
  name: string
  mood: string
  colors: string[]
}

export const FEATURED_PALETTES: Palette[] = [
  { id: 'patisserie', name: 'Pâtisserie Window', mood: 'Macarons, ribbon and a little powdered sugar.', colors: ['#F2CFD7', '#F5E4A9', '#D9CBE9', '#BFD8C4', '#F3C7B5'] },
  { id: 'opera', name: 'Night at the Opera', mood: 'Velvet seats, gilt balconies, a single red rose.', colors: ['#5A1726', '#873D52', '#C9A24B', '#2A1E3D', '#E9D9C4'] },
  { id: 'orchard', name: 'Autumn Orchard', mood: 'Baked apples, cinnamon and wool scarves.', colors: ['#7A1F35', '#B5593F', '#D9A066', '#6B7A4B', '#EADBC8'] },
  { id: 'lido', name: 'Riviera Lido', mood: 'Striped umbrellas and lemon granita.', colors: ['#F3E09A', '#6F8FD0', '#F5A98C', '#FFFFFF', '#9FC9C4'] },
  { id: 'letters', name: 'Love Letters', mood: 'Wax seals, pressed petals, blotted ink.', colors: ['#EBC4D2', '#B9768A', '#873D52', '#FFF8EE', '#C9B6E4'] },
  { id: 'frost', name: 'First Frost', mood: 'Silver mornings and lilac shadows on snow.', colors: ['#E8EAF0', '#B8BCC4', '#C9B6E4', '#7E8BB0', '#F7F3F8'] },
  { id: 'garden', name: 'Garden Party', mood: 'Sweet peas, sage leaves and pink lemonade.', colors: ['#E58FAE', '#9FB39A', '#F8E7A0', '#D9CBE9', '#F3C7B5'] },
]

/** Same palette all day, changes at midnight. */
export function paletteOfTheDay(date = new Date()): Palette {
  const dayIndex = Math.floor(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000,
  )
  return FEATURED_PALETTES[dayIndex % FEATURED_PALETTES.length]
}

/** Closest polish in the pool for each palette colour (or null when the pool is empty). */
export function matchPaletteToStash(palette: Palette, pool: Polish[]) {
  return palette.colors.map((hex) => {
    let best: { polish: Polish; dE: number } | null = null
    for (const p of pool) {
      const dE = colorDistance(hex, p.hex)
      if (!best || dE < best.dE) best = { polish: p, dE }
    }
    return { hex, match: best }
  })
}
