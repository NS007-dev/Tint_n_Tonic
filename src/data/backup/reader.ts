import { strFromU8, unzipSync, type UnzipFileInfo } from 'fflate'
import type { Combination, Manicure, Polish } from '../types'
import { sanitizePreferences, type Preferences } from '../../lib/preferences'
import { base64ToBytes, isZip, nextTick, sniffImageType } from '../../lib/binary'
import {
  MAX_BACKUP_FILE_BYTES,
  MAX_IMAGE_BYTES,
  MAX_MANIFEST_BYTES,
  MAX_TOTAL_UNZIPPED_BYTES,
  ZIP_IMAGES_DIR,
  ZIP_MANIFEST_NAME,
  type BackupImageEntry,
  type ImportProgress,
  type ProgressFn,
} from './format'
import {
  BackupFileError,
  validateCombination,
  validateHeader,
  validateImageEntry,
  validateManicure,
  validatePolish,
  type RecordResult,
} from './validate'

export type RecordKind = 'polish' | 'combination' | 'manicure' | 'photo'

export interface RejectedRecord {
  kind: RecordKind
  id?: string
  label: string
  reason: string
}

export interface BackupImage {
  entry: BackupImageEntry
  /** null when the photo is referenced but not usable (missing from the archive, corrupt, or references-only backup) */
  blob: Blob | null
  problem?: string
}

/** A fully validated backup, ready to be planned against the local studio. */
export interface ParsedBackup {
  source: 'json' | 'zip'
  fileName: string
  formatVersion: number
  exportedAt: string
  appVersion: string
  imageMode: 'zip' | 'embedded' | 'references'
  polishes: Polish[]
  combinations: Combination[]
  manicures: Manicure[]
  images: Map<string, BackupImage>
  preferences: Partial<Preferences>
  referencedSampleIds: string[]
  rejected: RejectedRecord[]
  warnings: string[]
}

const labelOf = (raw: unknown, fallback: string) => {
  if (raw && typeof raw === 'object') {
    const r = raw as Record<string, unknown>
    if (typeof r.name === 'string' && r.name.trim()) return r.name.trim().slice(0, 80)
  }
  return fallback
}

/** Validates a list, rejecting bad records and duplicate ids (first occurrence wins). */
function validateList<T extends { id: string }>(
  rawList: unknown[],
  kind: RecordKind,
  validator: (raw: unknown) => RecordResult<T>,
  rejected: RejectedRecord[],
  warnings: string[],
): T[] {
  const seen = new Set<string>()
  const out: T[] = []
  rawList.forEach((raw, i) => {
    const label = labelOf(raw, `${kind} #${i + 1}`)
    const res = validator(raw)
    if (!res.ok) {
      const id = raw && typeof raw === 'object' && typeof (raw as { id?: unknown }).id === 'string' ? (raw as { id: string }).id : undefined
      rejected.push({ kind, id, label, reason: res.reason })
      return
    }
    if (seen.has(res.value.id)) {
      rejected.push({ kind, id: res.value.id, label, reason: 'its id appears more than once in this backup' })
      return
    }
    seen.add(res.value.id)
    if (res.notes.length) warnings.push(`${label}: ${res.notes.join('; ')}.`)
    out.push(res.value)
  })
  return out
}

/** Finds the manifest at the archive root, or inside a single top-level folder (if the user re-zipped it). */
function findManifestPath(names: string[]): { manifest: string; prefix: string } | null {
  if (names.includes(ZIP_MANIFEST_NAME)) return { manifest: ZIP_MANIFEST_NAME, prefix: '' }
  const nested = names.filter((n) => /^[^/]+\/manifest\.json$/.test(n) && !n.startsWith('__MACOSX/'))
  if (nested.length === 1) return { manifest: nested[0], prefix: nested[0].slice(0, -ZIP_MANIFEST_NAME.length) }
  return null
}

const safeImagePath = (p: string) => p.startsWith(ZIP_IMAGES_DIR) && !p.includes('..') && !p.includes('\\') && p.length < 300

function listZipEntries(bytes: Uint8Array): UnzipFileInfo[] {
  const infos: UnzipFileInfo[] = []
  unzipSync(bytes, {
    filter(info) {
      infos.push(info)
      return false // only collect the directory; decompress nothing
    },
  })
  return infos
}

async function decodeImage(entry: BackupImageEntry, bytes: Uint8Array | null, missingReason: string): Promise<BackupImage> {
  if (!bytes) return { entry, blob: null, problem: missingReason }
  if (bytes.length === 0) return { entry, blob: null, problem: 'the photo file is empty' }
  if (bytes.length > MAX_IMAGE_BYTES) return { entry, blob: null, problem: 'the photo file is too large' }
  const sniffed = sniffImageType(bytes)
  if (!sniffed) return { entry, blob: null, problem: 'the photo file is damaged or not an image' }
  if (entry.size && entry.size !== bytes.length) return { entry, blob: null, problem: 'the photo file is incomplete' }
  return { entry: { ...entry, type: sniffed }, blob: new Blob([bytes as BlobPart], { type: sniffed }) }
}

/**
 * Reads and validates a backup file (JSON or ZIP). Never touches the database.
 * Throws BackupFileError for files that can't be used at all.
 */
export async function readBackupFile(file: Blob & { name?: string }, onProgress?: ProgressFn<ImportProgress>): Promise<ParsedBackup> {
  const fileName = file.name ?? 'backup'
  if (file.size === 0) throw new BackupFileError('This file is empty.')
  if (file.size > MAX_BACKUP_FILE_BYTES) throw new BackupFileError('This file is too large to be a Tint&Tonic backup (over 1 GB).')

  onProgress?.({ stage: 'reading', done: 0, total: 1 })
  let bytes: Uint8Array
  try {
    bytes = new Uint8Array(await file.arrayBuffer())
  } catch {
    throw new BackupFileError('The file could not be read.')
  }
  onProgress?.({ stage: 'reading', done: 1, total: 1 })

  const source: 'json' | 'zip' = isZip(bytes) ? 'zip' : 'json'
  let manifestText: string
  let zipPrefix = ''
  let zipNames = new Set<string>()
  let zipSizes = new Map<string, number>()

  if (source === 'zip') {
    onProgress?.({ stage: 'unpacking', done: 0, total: 1 })
    let entries: UnzipFileInfo[]
    try {
      entries = listZipEntries(bytes)
    } catch {
      throw new BackupFileError('This ZIP file is damaged and cannot be opened.')
    }
    const found = findManifestPath(entries.map((e) => e.name))
    if (!found) throw new BackupFileError('This ZIP does not contain a Tint&Tonic manifest.json.')
    const manifestInfo = entries.find((e) => e.name === found.manifest)!
    if (manifestInfo.originalSize > MAX_MANIFEST_BYTES) throw new BackupFileError('The backup manifest is unreasonably large.')
    const total = entries.reduce((s, e) => s + e.originalSize, 0)
    if (total > MAX_TOTAL_UNZIPPED_BYTES) throw new BackupFileError('This ZIP expands to more data than a backup could contain.')
    zipPrefix = found.prefix
    zipNames = new Set(entries.map((e) => e.name))
    zipSizes = new Map(entries.map((e) => [e.name, e.originalSize]))
    try {
      const out = unzipSync(bytes, { filter: (f) => f.name === found.manifest })
      manifestText = strFromU8(out[found.manifest])
    } catch {
      throw new BackupFileError('The manifest inside this ZIP is damaged.')
    }
    onProgress?.({ stage: 'unpacking', done: 1, total: 1 })
  } else {
    if (bytes.length > MAX_MANIFEST_BYTES * 8) throw new BackupFileError('This JSON file is too large.')
    try {
      manifestText = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    } catch {
      throw new BackupFileError('This file is not a text (JSON) or ZIP backup.')
    }
  }

  let raw: unknown
  try {
    raw = JSON.parse(manifestText)
  } catch {
    throw new BackupFileError(source === 'zip' ? 'The manifest inside this ZIP is not valid JSON.' : 'This file is not valid JSON.')
  }
  const header = validateHeader(raw)
  if (source === 'json' && header.imageMode === 'zip') {
    throw new BackupFileError('This is the manifest from a ZIP backup. Import the whole .zip file instead.')
  }

  const rejected: RejectedRecord[] = []
  const warnings: string[] = []
  const polishes = validateList(header.data.polishes, 'polish', validatePolish, rejected, warnings)
  const combinations = validateList(header.data.combinations, 'combination', validateCombination, rejected, warnings)
  const manicures = validateList(header.data.manicures, 'manicure', validateManicure, rejected, warnings)
  const imageEntries = validateList(header.data.images, 'photo', validateImageEntry, rejected, warnings)

  // Load photo bytes
  const images = new Map<string, BackupImage>()
  const wanted = imageEntries
    .map((e) => (source === 'zip' && e.file && safeImagePath(e.file) ? zipPrefix + e.file : null))
    .filter((n): n is string => !!n && zipNames.has(n) && (zipSizes.get(n) ?? 0) <= MAX_IMAGE_BYTES)
  let unzipped: Record<string, Uint8Array> = {}
  if (source === 'zip' && wanted.length) {
    const wantSet = new Set(wanted)
    try {
      unzipped = unzipSync(bytes, { filter: (f) => wantSet.has(f.name) })
    } catch {
      warnings.push('Some photo files in the ZIP could not be decompressed.')
    }
  }

  for (let i = 0; i < imageEntries.length; i++) {
    onProgress?.({ stage: 'checking-images', done: i, total: imageEntries.length })
    const entry = imageEntries[i]
    let data: Uint8Array | null = null
    let missing = 'the photo is not included in this backup'
    if (source === 'zip') {
      if (!entry.file || !safeImagePath(entry.file)) missing = 'the photo has no valid file path'
      else if (!zipNames.has(zipPrefix + entry.file)) missing = `the file ${entry.file} is missing from the ZIP`
      else data = unzipped[zipPrefix + entry.file] ?? null
      if (!data && zipNames.has(zipPrefix + (entry.file ?? ''))) missing = 'the photo file could not be decompressed'
    } else if (entry.data !== undefined) {
      try {
        data = base64ToBytes(entry.data)
      } catch {
        missing = 'the embedded photo data is damaged'
      }
    }
    const img = await decodeImage(entry, data, missing)
    images.set(entry.id, img)
    if (i % 16 === 15) await nextTick()
  }
  onProgress?.({ stage: 'checking-images', done: imageEntries.length, total: imageEntries.length })

  return {
    source,
    fileName,
    formatVersion: header.formatVersion,
    exportedAt: header.exportedAt,
    appVersion: header.appVersion,
    imageMode: header.imageMode,
    polishes,
    combinations,
    manicures,
    images,
    preferences: sanitizePreferences(header.preferences),
    referencedSampleIds: header.referencedSampleIds,
    rejected,
    warnings,
  }
}
