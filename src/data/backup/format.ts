import type { Combination, Manicure, Polish } from '../types'
import type { Preferences } from '../../lib/preferences'

/**
 * Tint&Tonic backup format.
 *
 * Versioning: `formatVersion` is an integer that bumps on any breaking change to
 * this shape. Importers accept every version listed in SUPPORTED_FORMAT_VERSIONS
 * (upgrading older ones in `validate.ts`) and reject newer ones with a clear message.
 */

export const BACKUP_APP_ID = 'tint-and-tonic'
export const BACKUP_FORMAT_ID = 'tint-and-tonic-backup'
export const BACKUP_FORMAT_VERSION = 1
export const SUPPORTED_FORMAT_VERSIONS = [1] as const
export const APP_VERSION = '0.5.0'

export const ZIP_MANIFEST_NAME = 'manifest.json'
export const ZIP_IMAGES_DIR = 'images/'

/** Limits that protect the tab from huge or hostile files. */
export const MAX_BACKUP_FILE_BYTES = 1024 * 1024 * 1024 // 1 GB file on disk
export const MAX_MANIFEST_BYTES = 50 * 1024 * 1024 // 50 MB of JSON
export const MAX_IMAGE_BYTES = 30 * 1024 * 1024 // per image
export const MAX_TOTAL_UNZIPPED_BYTES = 2 * 1024 * 1024 * 1024 // 2 GB

export interface BackupImageEntry {
  id: string
  type: string
  width: number
  height: number
  createdAt: number
  /** Size in bytes of the original blob */
  size: number
  /** ZIP backups: path of the image inside the archive, e.g. "images/img_123.jpg" */
  file?: string
  /** JSON backups with embedded photos: base64 (no data: prefix) */
  data?: string
}

export interface BackupManifestV1 {
  app: typeof BACKUP_APP_ID
  format: typeof BACKUP_FORMAT_ID
  formatVersion: 1
  /** ISO 8601 */
  exportedAt: string
  appVersion: string
  dbVersion: number
  /** How images are carried: 'zip' = files in archive, 'embedded' = base64 in JSON, 'references' = metadata only */
  imageMode: 'zip' | 'embedded' | 'references'
  data: {
    polishes: Polish[]
    combinations: Combination[]
    manicures: Manicure[]
    images: BackupImageEntry[]
  }
  preferences?: Partial<Preferences>
  /** Sample (demo) polish ids referenced by combinations/manicures. Samples themselves are never exported. */
  referencedSampleIds: string[]
}

export type BackupManifest = BackupManifestV1

export type ImportProgress = { stage: 'reading' | 'unpacking' | 'checking-images' | 'writing'; done: number; total: number }
export type ExportProgress = { stage: 'collecting' | 'packing-images' | 'compressing'; done: number; total: number }
export type ProgressFn<T> = (p: T) => void
