import { FINISHES, MAX_LAYER_COATS, OPACITY_LEVELS, TOP_COATS, type Combination, type Finish, type Manicure, type OpacityLevel, type Polish } from '../types'
import { normalizeHex } from '../../lib/color'
import { BACKUP_APP_ID, BACKUP_FORMAT_ID, SUPPORTED_FORMAT_VERSIONS, type BackupImageEntry } from './format'

/**
 * Validation of untrusted backup content. Two levels:
 *  - file-level problems throw BackupFileError (nothing can be imported);
 *  - record-level problems reject just that record, with a human-readable reason.
 * Records that pass are returned as clean, fully-typed objects (unknown fields dropped).
 */

export class BackupFileError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'BackupFileError'
  }
}

type Raw = Record<string, unknown>
export type RecordResult<T> = { ok: true; value: T; notes: string[] } | { ok: false; reason: string }

const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v)
const isStr = (v: unknown): v is string => typeof v === 'string'
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isId = (v: unknown): v is string => isStr(v) && v.trim().length > 0 && v.length <= 200
const optStr = (v: unknown) => v === undefined || v === null || isStr(v)
const MAX_TEXT = 10_000

export interface ManifestHeader {
  formatVersion: number
  exportedAt: string
  appVersion: string
  imageMode: 'zip' | 'embedded' | 'references'
  data: { polishes: unknown[]; combinations: unknown[]; manicures: unknown[]; images: unknown[] }
  preferences: unknown
  referencedSampleIds: string[]
}

/** Checks identity, version and overall structure. Throws BackupFileError when unusable. */
export function validateHeader(raw: unknown): ManifestHeader {
  if (!isObj(raw)) throw new BackupFileError('This file does not contain a Tint&Tonic backup.')
  if (raw.app !== BACKUP_APP_ID || raw.format !== BACKUP_FORMAT_ID) {
    throw new BackupFileError('This file is not a Tint&Tonic backup.')
  }
  const v = raw.formatVersion
  if (!isNum(v) || !Number.isInteger(v)) throw new BackupFileError('The backup has no valid format version.')
  const newest = Math.max(...SUPPORTED_FORMAT_VERSIONS)
  if (v > newest) {
    throw new BackupFileError(`This backup uses format version ${v}, made by a newer Tint&Tonic. This app reads up to version ${newest}.`)
  }
  if (!(SUPPORTED_FORMAT_VERSIONS as readonly number[]).includes(v)) {
    throw new BackupFileError(`Backup format version ${v} is not supported.`)
  }
  const data = raw.data
  if (!isObj(data)) throw new BackupFileError('The backup is missing its data section.')
  for (const key of ['polishes', 'combinations', 'manicures', 'images'] as const) {
    if (!Array.isArray(data[key])) throw new BackupFileError(`The backup's "${key}" list is missing or damaged.`)
  }
  const imageMode = raw.imageMode
  if (imageMode !== 'zip' && imageMode !== 'embedded' && imageMode !== 'references') {
    throw new BackupFileError('The backup does not say how its photos are stored.')
  }
  return {
    formatVersion: v,
    exportedAt: isStr(raw.exportedAt) ? raw.exportedAt : '',
    appVersion: isStr(raw.appVersion) ? raw.appVersion : 'unknown',
    imageMode,
    data: data as ManifestHeader['data'],
    preferences: raw.preferences,
    referencedSampleIds: Array.isArray(raw.referencedSampleIds) ? raw.referencedSampleIds.filter(isId) : [],
  }
}

function timestamps(r: Raw, notes: string[]) {
  const now = Date.now()
  const createdAt = isNum(r.createdAt) ? r.createdAt : (notes.push('missing creation date, set to now'), now)
  const updatedAt = isNum(r.updatedAt) ? r.updatedAt : createdAt
  return { createdAt, updatedAt }
}

function text(v: unknown): string | null {
  if (v === undefined || v === null) return ''
  return isStr(v) && v.length <= MAX_TEXT ? v : null
}

export function validatePolish(raw: unknown): RecordResult<Polish> {
  if (!isObj(raw)) return { ok: false, reason: 'not a polish record' }
  if (!isId(raw.id)) return { ok: false, reason: 'missing or invalid id' }
  if (!isStr(raw.name) || !raw.name.trim()) return { ok: false, reason: 'missing shade name' }
  if (raw.name.length > 200) return { ok: false, reason: 'shade name is too long' }
  if (raw.isDemo === true) return { ok: false, reason: 'sample shades are not imported' }
  const hex = isStr(raw.hex) ? normalizeHex(raw.hex) : null
  if (!hex) return { ok: false, reason: 'invalid colour' }
  if (!(FINISHES as readonly unknown[]).includes(raw.finish)) return { ok: false, reason: `unknown finish "${String(raw.finish)}"` }
  if (!(OPACITY_LEVELS as readonly unknown[]).includes(raw.opacity)) return { ok: false, reason: `unknown opacity "${String(raw.opacity)}"` }
  if (!isNum(raw.coats)) return { ok: false, reason: 'invalid number of coats' }
  if (!optStr(raw.brand) || (isStr(raw.brand) && raw.brand.length > 200)) return { ok: false, reason: 'invalid brand' }
  const notesText = text(raw.notes)
  if (notesText === null) return { ok: false, reason: 'invalid notes' }
  if (raw.imageId !== undefined && raw.imageId !== null && !isId(raw.imageId)) return { ok: false, reason: 'invalid photo reference' }

  const notes: string[] = []
  const coats = Math.max(1, Math.min(6, Math.round(raw.coats)))
  if (coats !== raw.coats) notes.push(`coats adjusted from ${raw.coats} to ${coats}`)
  let secondaryHex: string | undefined
  if (raw.secondaryHex !== undefined && raw.secondaryHex !== null) {
    secondaryHex = (isStr(raw.secondaryHex) && normalizeHex(raw.secondaryHex)) || undefined
    if (!secondaryHex) notes.push('invalid secondary colour dropped')
  }
  return {
    ok: true,
    notes,
    value: {
      id: raw.id,
      brand: isStr(raw.brand) ? raw.brand.trim() : '',
      name: raw.name.trim(),
      hex,
      secondaryHex,
      finish: raw.finish as Finish,
      opacity: raw.opacity as OpacityLevel,
      coats,
      notes: notesText,
      favourite: raw.favourite === true,
      imageId: isStr(raw.imageId) ? raw.imageId : undefined,
      isDemo: false,
      ...timestamps(raw, notes),
    },
  }
}

export function validateCombination(raw: unknown): RecordResult<Combination> {
  if (!isObj(raw)) return { ok: false, reason: 'not a combination record' }
  if (!isId(raw.id)) return { ok: false, reason: 'missing or invalid id' }
  if (!isStr(raw.name) || !raw.name.trim()) return { ok: false, reason: 'missing name' }
  if (!Array.isArray(raw.layers)) return { ok: false, reason: 'missing layers' }
  const layers: Combination['layers'] = []
  for (const l of raw.layers) {
    if (
      !isObj(l) ||
      !isId(l.polishId) ||
      !isNum(l.opacity) ||
      !isNum(l.coats) ||
      !(FINISHES as readonly unknown[]).includes(l.finish) ||
      typeof l.visible !== 'boolean'
    ) {
      return { ok: false, reason: 'one of its layers is damaged' }
    }
    layers.push({
      polishId: l.polishId,
      opacity: Math.max(0, Math.min(1, l.opacity)),
      coats: Math.max(1, Math.min(MAX_LAYER_COATS, Math.round(l.coats))),
      finish: l.finish as Finish,
      visible: l.visible,
    })
  }
  if (!layers.length) return { ok: false, reason: 'it has no layers' }
  // topCoat was added in Phase 3 as an optional field; older v1 backups simply don't have it
  if (raw.topCoat !== undefined && raw.topCoat !== null && !(TOP_COATS as readonly unknown[]).includes(raw.topCoat)) {
    return { ok: false, reason: `unknown top coat "${String(raw.topCoat)}"` }
  }
  const notesText = text(raw.notes)
  if (notesText === null) return { ok: false, reason: 'invalid notes' }
  if (raw.previewImageId !== undefined && raw.previewImageId !== null && !isId(raw.previewImageId)) return { ok: false, reason: 'invalid preview reference' }
  const notes: string[] = []
  return {
    ok: true,
    notes,
    value: {
      id: raw.id,
      name: raw.name.trim(),
      favourite: raw.favourite === true,
      layers,
      ...(raw.topCoat ? { topCoat: raw.topCoat as Combination['topCoat'] } : {}),
      previewImageId: isStr(raw.previewImageId) ? raw.previewImageId : undefined,
      notes: notesText,
      ...timestamps(raw, notes),
    },
  }
}

export function validateManicure(raw: unknown): RecordResult<Manicure> {
  if (!isObj(raw)) return { ok: false, reason: 'not a manicure record' }
  if (!isId(raw.id)) return { ok: false, reason: 'missing or invalid id' }
  if (!isStr(raw.name)) return { ok: false, reason: 'missing name' }
  if (!isStr(raw.date) || !/^\d{4}-\d{2}-\d{2}$/.test(raw.date) || Number.isNaN(Date.parse(raw.date))) return { ok: false, reason: 'invalid date' }
  if (!Array.isArray(raw.polishIds) || !raw.polishIds.every(isId)) return { ok: false, reason: 'invalid polish list' }
  if (!Array.isArray(raw.imageIds) || !raw.imageIds.every(isId)) return { ok: false, reason: 'invalid photo list' }
  if (!optStr(raw.baseCoat) || !optStr(raw.topCoat)) return { ok: false, reason: 'invalid base or top coat' }
  if (raw.wearDays !== undefined && raw.wearDays !== null && (!isNum(raw.wearDays) || raw.wearDays < 0)) return { ok: false, reason: 'invalid wear duration' }
  const notesText = text(raw.notes)
  if (notesText === null) return { ok: false, reason: 'invalid notes' }
  const notes: string[] = []
  return {
    ok: true,
    notes,
    value: {
      id: raw.id,
      name: raw.name.trim(),
      date: raw.date,
      polishIds: raw.polishIds as string[],
      baseCoat: isStr(raw.baseCoat) ? raw.baseCoat : undefined,
      topCoat: isStr(raw.topCoat) ? raw.topCoat : undefined,
      wearDays: isNum(raw.wearDays) ? raw.wearDays : undefined,
      notes: notesText,
      imageIds: raw.imageIds as string[],
      ...timestamps(raw, notes),
    },
  }
}

export function validateImageEntry(raw: unknown): RecordResult<BackupImageEntry> {
  if (!isObj(raw)) return { ok: false, reason: 'not a photo entry' }
  if (!isId(raw.id)) return { ok: false, reason: 'missing or invalid id' }
  if (!isStr(raw.type)) return { ok: false, reason: 'missing type' }
  if (!isNum(raw.width) || !isNum(raw.height) || raw.width < 0 || raw.height < 0) return { ok: false, reason: 'invalid dimensions' }
  if (!isNum(raw.size) || raw.size < 0) return { ok: false, reason: 'invalid size' }
  if (raw.file !== undefined && !isStr(raw.file)) return { ok: false, reason: 'invalid file path' }
  if (raw.data !== undefined && !isStr(raw.data)) return { ok: false, reason: 'invalid embedded data' }
  return {
    ok: true,
    notes: [],
    value: {
      id: raw.id,
      type: raw.type,
      width: raw.width,
      height: raw.height,
      size: raw.size,
      createdAt: isNum(raw.createdAt) ? raw.createdAt : Date.now(),
      file: isStr(raw.file) ? raw.file : undefined,
      data: isStr(raw.data) ? raw.data : undefined,
    },
  }
}
