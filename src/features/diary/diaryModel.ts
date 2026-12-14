import type { Manicure, Polish } from '../../data/types'

/** Pure helpers for the Mani Diary (dates are ISO yyyy-mm-dd and treated as calendar days, never shifted by time zone). */

const pad = (n: number) => String(n).padStart(2, '0')

/** Today's date in the user's local calendar. */
export function todayIso(now = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

const asUtc = (iso: string) => new Date(`${iso}T00:00:00Z`)

export function formatDiaryDate(iso: string, style: 'long' | 'short' = 'long'): string {
  const d = asUtc(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString(undefined, style === 'long' ? { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' } : { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
}

/** The entry's name, or a date-based title when it was left blank. */
export function manicureTitle(m: Pick<Manicure, 'name' | 'date'>): string {
  return m.name.trim() || `Manicure · ${formatDiaryDate(m.date, 'short')}`
}

export interface MonthGroup {
  key: string // yyyy-mm
  label: string
  items: Manicure[]
}

/** Groups (already sorted, newest first) entries into calendar months, keeping their order. */
export function groupByMonth(list: Manicure[]): MonthGroup[] {
  const groups: MonthGroup[] = []
  for (const m of list) {
    const key = m.date.slice(0, 7)
    let g = groups.at(-1)
    if (!g || g.key !== key) {
      const d = asUtc(`${key}-01`)
      const label = Number.isNaN(d.getTime()) ? key : d.toLocaleDateString(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' })
      g = { key, label, items: [] }
      groups.push(g)
    }
    g.items.push(m)
  }
  return groups
}

/** "Lasted 6 days", "Lasted 3½ days", "Lasted ½ day". Null when no wear time was logged. */
export function wearLabel(days: number | undefined): string | null {
  if (days === undefined || days === null || !Number.isFinite(days)) return null
  const whole = Math.floor(days)
  const half = days - whole >= 0.5
  const num = whole === 0 && half ? '½' : `${whole}${half ? '½' : ''}`
  const plural = days > 1 ? 'days' : 'day'
  return `Lasted ${num} ${plural}`
}

export type PolishRef = { id: string; polish: Polish | undefined }

/** Resolves an entry's polish ids against the live stash; deleted polishes stay in the list as missing. */
export function resolvePolishRefs(ids: string[], getPolish: (id: string) => Polish | undefined): PolishRef[] {
  return ids.map((id) => ({ id, polish: getPolish(id) }))
}
