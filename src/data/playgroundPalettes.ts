import { FEATURED_PALETTES, type Palette } from './palettes'
import { seededRandom } from '../lib/random'

/**
 * Colour Playground palettes: new seasonal palettes plus season/mood TAGS for the existing
 * featured ones. Deliberately a separate list: FEATURED_PALETTES (and therefore the
 * dashboard's palette of the day, which rotates through it by index) is left untouched.
 */

export const SEASONS = ['winter', 'spring', 'summer', 'autumn'] as const
export type Season = (typeof SEASONS)[number]
export const SEASON_LABELS: Record<Season, string> = { winter: 'Winter', spring: 'Spring', summer: 'Summer', autumn: 'Autumn' }

export const MOODS = ['cosy', 'romantic', 'fresh', 'bold', 'dreamy', 'classic'] as const
export type Mood = (typeof MOODS)[number]
export const MOOD_LABELS: Record<Mood, string> = { cosy: 'Cosy', romantic: 'Romantic', fresh: 'Fresh', bold: 'Bold', dreamy: 'Dreamy', classic: 'Classic' }

export interface PlaygroundPalette extends Palette {
  season?: Season
  moods: Mood[]
}

export const SEASONAL_PALETTES: PlaygroundPalette[] = [
  { id: 'advent', name: 'Velvet Advent', mood: 'Candlelight, pine and a ribbon on every parcel.', season: 'winter', moods: ['cosy', 'classic'], colors: ['#5C1A2B', '#1F3A34', '#C9A86A', '#E8E1D6', '#8E2C3B'] },
  { id: 'snowglobe', name: 'Snow Globe', mood: 'Glitter drifting slowly over a tiny silver town.', season: 'winter', moods: ['dreamy', 'fresh'], colors: ['#EEF1F6', '#B9C7DD', '#D8CDE6', '#9FA8B8', '#F4E9EE'] },
  { id: 'blossom', name: 'Blossom Post', mood: 'Cherry petals tucked into a handwritten letter.', season: 'spring', moods: ['romantic', 'fresh'], colors: ['#F6C9D3', '#FBE6A8', '#CFE3C6', '#E7D3F0', '#FFFFFF'] },
  { id: 'showers', name: 'April Showers', mood: 'Puddles, wet moss and a periwinkle umbrella.', season: 'spring', moods: ['fresh', 'dreamy'], colors: ['#BFD7EA', '#9DB8A8', '#E9E4F2', '#F2D7C9', '#6F8FB5'] },
  { id: 'spritz', name: 'Citrus Spritz', mood: 'Blood orange, sparkling water, a striped straw.', season: 'summer', moods: ['bold', 'fresh'], colors: ['#F7B32B', '#F46A4E', '#F9E07F', '#3FB6A8', '#FF8FAB'] },
  { id: 'sundown', name: 'Sundown Terrace', mood: 'Warm tiles, a spritz and the last of the light.', season: 'summer', moods: ['romantic', 'bold'], colors: ['#E9724C', '#C5283D', '#F3B391', '#6A2E4F', '#FFD8A8'] },
  { id: 'library', name: 'Library Corner', mood: 'Leather spines, green lamps and a pot of tea.', season: 'autumn', moods: ['cosy', 'classic'], colors: ['#5B3A29', '#8C5A3C', '#3E4A3D', '#B98B5B', '#E6D5BE'] },
  { id: 'plumfig', name: 'Plum & Fig', mood: 'Jam on the stove, velvet cushions, early dusk.', season: 'autumn', moods: ['cosy', 'romantic'], colors: ['#4A1D3F', '#7B3F61', '#A45A52', '#D9A6A1', '#2E2433'] },
]

/** Season/mood tags for the existing dashboard palettes (the palettes themselves are not changed). */
const FEATURED_TAGS: Record<string, { season?: Season; moods: Mood[] }> = {
  patisserie: { season: 'spring', moods: ['dreamy', 'romantic'] },
  opera: { season: 'winter', moods: ['bold', 'classic'] },
  orchard: { season: 'autumn', moods: ['cosy'] },
  lido: { season: 'summer', moods: ['fresh', 'bold'] },
  letters: { moods: ['romantic', 'classic'] },
  frost: { season: 'winter', moods: ['dreamy', 'fresh'] },
  garden: { season: 'summer', moods: ['fresh', 'romantic'] },
}

export function playgroundPalettes(): PlaygroundPalette[] {
  return [...SEASONAL_PALETTES, ...FEATURED_PALETTES.map((p) => ({ ...p, ...(FEATURED_TAGS[p.id] ?? { moods: [] }) }))]
}

export function filterPalettes(list: PlaygroundPalette[], f: { season?: Season | null; mood?: Mood | null }): PlaygroundPalette[] {
  return list.filter((p) => (!f.season || p.season === f.season) && (!f.mood || p.moods.includes(f.mood)))
}

/** A seeded pick (for "Surprise me"), avoiding the current palette when possible. */
export function surprisePalette(list: PlaygroundPalette[], seed: string, currentId?: string | null): PlaygroundPalette | null {
  if (!list.length) return null
  const choices = list.length > 1 && currentId ? list.filter((p) => p.id !== currentId) : list
  return choices[Math.floor(seededRandom(`palette:${seed}`)() * choices.length)]
}

export const isSeason = (v: string | null): v is Season => (SEASONS as readonly string[]).includes(v ?? '')
export const isMood = (v: string | null): v is Mood => (MOODS as readonly string[]).includes(v ?? '')
