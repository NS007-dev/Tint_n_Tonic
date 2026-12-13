import { useSyncExternalStore } from 'react'
import { defaultCalibration, sanitizeCalibration, type Calibration } from './tryon/calibration'

/** Small UI preferences, kept in localStorage (never personal data). */

export const NAIL_SHAPES = ['almond', 'oval', 'squoval', 'square', 'coffin', 'stiletto'] as const
export type NailShape = (typeof NAIL_SHAPES)[number]

export const STASH_SORTS = ['newest', 'oldest', 'name', 'brand', 'colour', 'lightness'] as const
export type StashSort = (typeof STASH_SORTS)[number]

export const TRYON_DELEGATES = ['auto', 'gpu', 'cpu'] as const
export type TryOnDelegate = (typeof TRYON_DELEGATES)[number]

/** Try-On settings. Calibration is per finger; included in backups with the other preferences. */
export interface TryOnPrefs {
  calibration: Calibration
  /** Outline shape used for the estimated nail regions */
  shape: NailShape
  delegate: TryOnDelegate
  showOutlines: boolean
  /** Draw nails even if the palm seems to face the camera */
  ignoreFacing: boolean
}

export const DEFAULT_TRYON: TryOnPrefs = {
  calibration: defaultCalibration(),
  shape: 'oval',
  delegate: 'auto',
  showOutlines: false,
  ignoreFacing: false,
}

export interface Preferences {
  nailShape: NailShape
  showDemo: boolean
  stashSort: StashSort
  reduceMotion: boolean
  tryOn: TryOnPrefs
}

export const DEFAULT_PREFERENCES: Preferences = {
  nailShape: 'almond',
  showDemo: true,
  stashSort: 'newest',
  reduceMotion: false,
  tryOn: DEFAULT_TRYON,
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
  if (p.tryOn && typeof p.tryOn === 'object') out.tryOn = sanitizeTryOn(p.tryOn)
  return out
}

export function sanitizeTryOn(raw: Partial<TryOnPrefs>): TryOnPrefs {
  return {
    calibration: sanitizeCalibration(raw.calibration),
    shape: raw.shape && (NAIL_SHAPES as readonly string[]).includes(raw.shape) ? raw.shape : DEFAULT_TRYON.shape,
    delegate: raw.delegate && (TRYON_DELEGATES as readonly string[]).includes(raw.delegate) ? raw.delegate : 'auto',
    showOutlines: raw.showOutlines === true,
    ignoreFacing: raw.ignoreFacing === true,
  }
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
