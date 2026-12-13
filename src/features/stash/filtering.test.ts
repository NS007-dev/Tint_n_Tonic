import { describe, expect, it } from 'vitest'
import { buildDemoPolishes } from '../../data/demoData'
import { EMPTY_FILTERS, filterAndSortPolishes, matchesQuery } from './filtering'

const demo = buildDemoPolishes(1_000_000_000)
const mine = { ...demo[0], id: 'mine', isDemo: false, name: 'Crème Brûlée', brand: 'Home', createdAt: 2_000_000_000 }
const pool = [...demo, mine]
const base = { ...EMPTY_FILTERS, sort: 'newest' as const }

describe('stash filtering', () => {
  it('matches multi-term, accent-insensitive queries', () => {
    expect(matchesQuery(mine, 'creme brulee')).toBe(true)
    expect(matchesQuery(mine, 'home sheer')).toBe(true)
    expect(matchesQuery(mine, 'glitter')).toBe(false)
  })
  it('filters by source', () => {
    expect(filterAndSortPolishes(pool, { ...base, source: 'mine' }).map((p) => p.id)).toEqual(['mine'])
    expect(filterAndSortPolishes(pool, { ...base, source: 'demo' })).toHaveLength(18)
  })
  it('filters by finish and favourites', () => {
    const r = filterAndSortPolishes(pool, { ...base, finishes: ['jelly'] })
    expect(r.every((p) => p.finish === 'jelly')).toBe(true)
    expect(r.length).toBeGreaterThan(0)
    expect(filterAndSortPolishes(pool, { ...base, favouritesOnly: true }).every((p) => p.favourite)).toBe(true)
  })
  it('filters by colour family', () => {
    const r = filterAndSortPolishes(pool, { ...base, families: ['blue'] })
    expect(r.map((p) => p.name)).toContain('Cornflower Post')
  })
  it('sorts', () => {
    expect(filterAndSortPolishes(pool, base)[0].id).toBe('mine')
    const byName = filterAndSortPolishes(pool, { ...base, sort: 'name' }).map((p) => p.name)
    expect(byName).toEqual([...byName].sort((a, b) => a.localeCompare(b)))
    const light = filterAndSortPolishes(pool, { ...base, sort: 'lightness' })
    expect(light[0].name).not.toBe('Midnight Opera')
    expect(light.at(-1)!.name).toBe('Midnight Opera')
  })
})
