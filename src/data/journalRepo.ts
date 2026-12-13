import { getDB } from './db'
import type { Combination, Manicure } from './types'

/**
 * Read access to combinations (Layering Lab) and manicures (Mani Diary).
 * Write operations arrive with those features; the dashboard and polish
 * detail pages already read from these stores so they light up automatically.
 */

export async function listCombinations(): Promise<Combination[]> {
  const all = await (await getDB()).getAll('combinations')
  return all.sort((a, b) => b.createdAt - a.createdAt)
}

export async function listManicures(): Promise<Manicure[]> {
  const all = await (await getDB()).getAll('manicures')
  return all.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.createdAt - a.createdAt))
}
