import type { Finish, Polish } from '../../data/types'
import { colorFamily, hexToHsl, hueSortKey, type ColorFamily } from '../../lib/color'
import type { StashSort } from '../../lib/preferences'

export type StashSource = 'all' | 'mine' | 'demo'

export interface StashFilters {
  query: string
  finishes: Finish[]
  families: ColorFamily[]
  favouritesOnly: boolean
  source: StashSource
  sort: StashSort
}

export const EMPTY_FILTERS: Omit<StashFilters, 'sort'> = {
  query: '',
  finishes: [],
  families: [],
  favouritesOnly: false,
  source: 'all',
}

export const SORT_LABELS: Record<StashSort, string> = {
  newest: 'Newest first',
  oldest: 'Oldest first',
  name: 'Shade name A–Z',
  brand: 'Brand A–Z',
  colour: 'Colour wheel',
  lightness: 'Light to dark',
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')

/** Every whitespace-separated term must match brand, name, finish, family, notes or hex. */
export function matchesQuery(p: Polish, query: string): boolean {
  const terms = norm(query).split(/\s+/).filter(Boolean)
  if (!terms.length) return true
  const haystack = norm(`${p.brand} ${p.name} ${p.finish} ${colorFamily(p.hex)} ${p.notes} ${p.hex}`)
  return terms.every((t) => haystack.includes(t))
}

export function filterAndSortPolishes(polishes: Polish[], f: StashFilters): Polish[] {
  const out = polishes.filter((p) => {
    if (f.source === 'mine' && p.isDemo) return false
    if (f.source === 'demo' && !p.isDemo) return false
    if (f.favouritesOnly && !p.favourite) return false
    if (f.finishes.length && !f.finishes.includes(p.finish)) return false
    if (f.families.length && !f.families.includes(colorFamily(p.hex))) return false
    return matchesQuery(p, f.query)
  })
  const byText = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'base' })
  switch (f.sort) {
    case 'newest':
      return out.sort((a, b) => b.createdAt - a.createdAt)
    case 'oldest':
      return out.sort((a, b) => a.createdAt - b.createdAt)
    case 'name':
      return out.sort((a, b) => byText(a.name, b.name))
    case 'brand':
      return out.sort((a, b) => byText(a.brand, b.brand) || byText(a.name, b.name))
    case 'colour':
      return out.sort((a, b) => hueSortKey(a.hex) - hueSortKey(b.hex))
    case 'lightness':
      return out.sort((a, b) => hexToHsl(b.hex).l - hexToHsl(a.hex).l)
  }
}

export function activeFilterCount(f: Omit<StashFilters, 'sort' | 'query'>): number {
  return f.finishes.length + f.families.length + (f.favouritesOnly ? 1 : 0) + (f.source !== 'all' ? 1 : 0)
}
