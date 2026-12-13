import type { Polish } from './types'
import { getMeta, setMeta } from './db'
import { bulkInsertPolishes } from './polishRepo'

/**
 * Sample shades so a first visit isn't empty. Brands are fictional on purpose:
 * the hex values are illustrative and shouldn't be mistaken for a real product's colour.
 * Every record is flagged `isDemo` and can be removed in one go from Settings.
 */
type DemoSeed = Omit<Polish, 'id' | 'createdAt' | 'updatedAt' | 'isDemo' | 'favourite' | 'notes'> & {
  favourite?: boolean
  notes?: string
}

const SEEDS: DemoSeed[] = [
  { brand: 'Maison Vernis', name: 'Ballet Slipper', hex: '#F2CFD7', finish: 'sheer', opacity: 'sheer', coats: 3, favourite: true, notes: 'The forever "my nails but better" shade.' },
  { brand: 'Maison Vernis', name: 'Cherry Cordial', hex: '#7A1F35', finish: 'jelly', opacity: 'buildable', coats: 2, favourite: true, notes: 'Squishy jelly — looks like boiled sweets in the sun.' },
  { brand: 'Petal & Pout', name: 'Vanilla Bean', hex: '#F4E8D6', finish: 'creme', opacity: 'opaque', coats: 2, notes: 'Milky cream. Third coat if streaky.' },
  { brand: 'Petal & Pout', name: 'Lilac Letter', hex: '#C9B6E4', finish: 'creme', opacity: 'opaque', coats: 2 },
  { brand: 'Petal & Pout', name: 'Butter Cookie', hex: '#F3E09A', finish: 'creme', opacity: 'semi-sheer', coats: 3, notes: 'Pastel yellows are always a 3-coater.' },
  { brand: 'Studio Lacquer', name: 'Rosewater Pearl', hex: '#E9BFC6', secondaryHex: '#FFFFFF', finish: 'pearl', opacity: 'buildable', coats: 2, favourite: true },
  { brand: 'Studio Lacquer', name: 'Midnight Opera', hex: '#2A1E3D', secondaryHex: '#7E6BC4', finish: 'shimmer', opacity: 'opaque', coats: 2, notes: 'Violet shimmer only shows in direct light.' },
  { brand: 'Studio Lacquer', name: 'Peach Fizz', hex: '#F5A98C', finish: 'jelly', opacity: 'semi-sheer', coats: 2 },
  { brand: 'Glossbox', name: 'Disco Nap', hex: '#C9C3D8', secondaryHex: '#F7D9F0', finish: 'holographic', opacity: 'buildable', coats: 2, notes: 'Linear holo — great in sunlight.' },
  { brand: 'Glossbox', name: 'Gold Leaf Letter', hex: '#C9A24B', finish: 'metallic', opacity: 'opaque', coats: 1 },
  { brand: 'Glossbox', name: 'Mirror Mirror', hex: '#B8BCC4', finish: 'chrome', opacity: 'opaque', coats: 1, notes: 'Shows every ridge. Use a ridge filler underneath.' },
  { brand: 'Glossbox', name: 'Confetti Cake', hex: '#F8F1F4', secondaryHex: '#E96FA0', finish: 'glitter', opacity: 'sheer', coats: 1, notes: 'Topper — dab rather than brush.' },
  { brand: 'Little Bottle Co.', name: 'Sage Advice', hex: '#9FB39A', finish: 'creme', opacity: 'opaque', coats: 2 },
  { brand: 'Little Bottle Co.', name: 'Cornflower Post', hex: '#6F8FD0', finish: 'creme', opacity: 'opaque', coats: 2 },
  { brand: 'Little Bottle Co.', name: 'Cat Eye Plum', hex: '#4A2140', secondaryHex: '#D98BC4', finish: 'magnetic', opacity: 'opaque', coats: 2, notes: 'Hold the magnet ~5 s per nail.' },
  { brand: 'Little Bottle Co.', name: 'Mood Ring', hex: '#5D3C7A', secondaryHex: '#E3A1C4', finish: 'thermal', opacity: 'opaque', coats: 2, notes: 'Dark when cold, pink at the tips when warm.' },
  { brand: 'Maison Vernis', name: 'Terracotta Tile', hex: '#B5593F', finish: 'creme', opacity: 'opaque', coats: 2 },
  { brand: 'Maison Vernis', name: 'Bordeaux Velvet', hex: '#5A1726', finish: 'creme', opacity: 'opaque', coats: 2, favourite: true },
]

export const DEMO_SEEDED_KEY = 'demoSeeded'

export function buildDemoPolishes(now = Date.now()): Polish[] {
  return SEEDS.map((s, i) => ({
    favourite: false,
    notes: '',
    ...s,
    id: `demo_${i + 1}`,
    isDemo: true,
    // stagger timestamps so "recently added" has an order
    createdAt: now - (SEEDS.length - i) * 3_600_000,
    updatedAt: now - (SEEDS.length - i) * 3_600_000,
  }))
}

/** Seeds once per database. Returns true if it seeded on this call. */
export async function seedDemoDataIfNeeded(): Promise<boolean> {
  if (await getMeta<boolean>(DEMO_SEEDED_KEY)) return false
  await bulkInsertPolishes(buildDemoPolishes())
  await setMeta(DEMO_SEEDED_KEY, true)
  return true
}

/** Re-adds any missing demo shades (Settings → "Restore sample shades"). */
export async function restoreDemoData(): Promise<void> {
  await bulkInsertPolishes(buildDemoPolishes())
  await setMeta(DEMO_SEEDED_KEY, true)
}
