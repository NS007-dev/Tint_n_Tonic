import { useSyncExternalStore } from 'react'

/** Small UI preferences, kept in localStorage (never personal data). */

export const NAIL_SHAPES = ['almond', 'oval', 'squoval', 'square', 'coffin', 'stiletto'] as const
export type NailShape = (typeof NAIL_SHAPES)[number]

export const STASH_SORTS = ['newest', 'oldest', 'name', 'brand', 'colour', 'lightness'] as const
export type StashSort = (typeof STASH_SORTS)[number]

export interface Preferences {
  nailShape: NailShape
  showDemo: boolean
  stashSort: StashSort
  reduceMotion: boolean
}

export const DEFAULT_PREFERENCES: Preferences = {
  nailShape: 'almond',
  showDemo: true,
  stashSort: 'newest',
  reduceMotion: false,
}

const KEY = 'tt.preferences.v1'
const listeners = new Set<() => void>()
let cache: Preferences | null = null

function read(): Preferences {
  if (cache) return cache
  try {
    const raw = localStorage.getItem(KEY)
    const parsed = raw ? (JSON.parse(raw) as Partial<Preferences>) : {}
    cache = { ...DEFAULT_PREFERENCES, ...sanitize(parsed) }
  } catch {
    cache = { ...DEFAULT_PREFERENCES }
  }
  return cache
}

function sanitize(p: Partial<Preferences>): Partial<Preferences> {
  const out: Partial<Preferences> = {}
  if (p.nailShape && (NAIL_SHAPES as readonly string[]).includes(p.nailShape)) out.nailShape = p.nailShape
  if (typeof p.showDemo === 'boolean') out.showDemo = p.showDemo
  if (p.stashSort && (STASH_SORTS as readonly string[]).includes(p.stashSort)) out.stashSort = p.stashSort
  if (typeof p.reduceMotion === 'boolean') out.reduceMotion = p.reduceMotion
  return out
}

/** Current preferences outside React (used by backups). */
export function getPreferences(): Preferences {
  return read()
}

/** Validates an untrusted preferences object, keeping only known, well-formed values. */
export function sanitizePreferences(raw: unknown): Partial<Preferences> {
  return raw && typeof raw === 'object' ? sanitize(raw as Partial<Preferences>) : {}
}

export function setPreferences(patch: Partial<Preferences>) {
  cache = { ...read(), ...sanitize(patch) }
  try {
    localStorage.setItem(KEY, JSON.stringify(cache))
  } catch {
    /* storage full or blocked — keep the in-memory value */
  }
  listeners.forEach((l) => l())
}

export function resetPreferencesForTests() {
  cache = null
}

function subscribe(cb: () => void) {
  listeners.add(cb)
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      cache = null
      cb()
    }
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(cb)
    window.removeEventListener('storage', onStorage)
  }
}

export function usePreferences(): [Preferences, (patch: Partial<Preferences>) => void] {
  const prefs = useSyncExternalStore(subscribe, read, () => DEFAULT_PREFERENCES)
  return [prefs, setPreferences]
}
