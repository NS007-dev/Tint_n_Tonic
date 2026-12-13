import { strToU8, zipSync, type Zippable } from 'fflate'
import { DB_VERSION } from '../db'
import { listPolishes } from '../polishRepo'
import { getImage } from '../imageRepo'
import { listCombinations, listManicures } from '../journalRepo'
import { getPreferences } from '../../lib/preferences'
import { blobToBytes, bytesToBase64, extensionForType, nextTick } from '../../lib/binary'
import {
  APP_VERSION,
  BACKUP_APP_ID,
  BACKUP_FORMAT_ID,
  BACKUP_FORMAT_VERSION,
  ZIP_IMAGES_DIR,
  ZIP_MANIFEST_NAME,
  type BackupImageEntry,
  type BackupManifest,
  type ExportProgress,
  type ProgressFn,
} from './format'

export type ExportKind = 'json' | 'zip'

export interface ExportOptions {
  kind: ExportKind
  /** JSON only: embed photos as base64 so the single file is complete */
  embedImages?: boolean
  onProgress?: ProgressFn<ExportProgress>
  now?: Date
}

export interface ExportResult {
  blob: Blob
  filename: string
  manifest: BackupManifest
  counts: { polishes: number; combinations: number; manicures: number; images: number }
  /** Problems found in the local data while exporting (e.g. a record pointing at a missing photo) */
  warnings: string[]
}

/** Every image id referenced by the exported records, in a stable order. */
function referencedImageIds(m: Pick<BackupManifest['data'], 'polishes' | 'combinations' | 'manicures'>): string[] {
  const ids = new Set<string>()
  for (const p of m.polishes) if (p.imageId) ids.add(p.imageId)
  for (const c of m.combinations) if (c.previewImageId) ids.add(c.previewImageId)
  for (const mani of m.manicures) for (const id of mani.imageIds) ids.add(id)
  return [...ids]
}

/**
 * Builds a backup of the user's own data. Sample (demo) polishes are excluded;
 * ids of samples referenced by combinations/manicures are listed separately.
 */
export async function exportBackup({ kind, embedImages = false, onProgress, now = new Date() }: ExportOptions): Promise<ExportResult> {
  onProgress?.({ stage: 'collecting', done: 0, total: 1 })
  const [allPolishes, combinations, manicures] = await Promise.all([listPolishes(), listCombinations(), listManicures()])
  const polishes = allPolishes.filter((p) => !p.isDemo)
  const demoIds = new Set(allPolishes.filter((p) => p.isDemo).map((p) => p.id))

  const referencedSampleIds = new Set<string>()
  for (const c of combinations) for (const l of c.layers) if (demoIds.has(l.polishId)) referencedSampleIds.add(l.polishId)
  for (const m of manicures) for (const id of m.polishIds) if (demoIds.has(id)) referencedSampleIds.add(id)

  const imageIds = referencedImageIds({ polishes, combinations, manicures })
  const warnings: string[] = []
  const images: BackupImageEntry[] = []
  const zipFiles: Zippable = {}

  for (let i = 0; i < imageIds.length; i++) {
    onProgress?.({ stage: 'packing-images', done: i, total: imageIds.length })
    const rec = await getImage(imageIds[i])
    if (!rec) {
      warnings.push(`Photo ${imageIds[i]} is referenced but missing from this browser, so it is not in the backup.`)
      continue
    }
    const bytes = await blobToBytes(rec.blob)
    const type = rec.type || rec.blob.type || 'image/jpeg'
    const entry: BackupImageEntry = { id: rec.id, type, width: rec.width, height: rec.height, createdAt: rec.createdAt, size: bytes.length }
    if (kind === 'zip') {
      entry.file = `${ZIP_IMAGES_DIR}${rec.id}.${extensionForType(type)}`
      // photos are already compressed: store, don't deflate
      zipFiles[entry.file] = [bytes, { level: 0 }]
    } else if (embedImages) {
      entry.data = bytesToBase64(bytes)
    }
    images.push(entry)
    if (i % 8 === 7) await nextTick() // let the progress UI paint
  }
  onProgress?.({ stage: 'packing-images', done: imageIds.length, total: imageIds.length })

  const manifest: BackupManifest = {
    app: BACKUP_APP_ID,
    format: BACKUP_FORMAT_ID,
    formatVersion: BACKUP_FORMAT_VERSION,
    exportedAt: now.toISOString(),
    appVersion: APP_VERSION,
    dbVersion: DB_VERSION,
    imageMode: kind === 'zip' ? 'zip' : embedImages ? 'embedded' : 'references',
    data: { polishes, combinations, manicures, images },
    preferences: getPreferences(),
    referencedSampleIds: [...referencedSampleIds],
  }

  // local calendar date for the filename (toISOString would use UTC and can be off by a day)
  const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  const counts = { polishes: polishes.length, combinations: combinations.length, manicures: manicures.length, images: images.length }
  const json = JSON.stringify(manifest, null, 2)

  if (kind === 'json') {
    return { blob: new Blob([json], { type: 'application/json' }), filename: `tint-and-tonic-backup-${stamp}.json`, manifest, counts, warnings }
  }

  onProgress?.({ stage: 'compressing', done: 0, total: 1 })
  await nextTick()
  zipFiles[ZIP_MANIFEST_NAME] = strToU8(json)
  zipFiles['README.txt'] = strToU8(readmeText(manifest))
  const zipped = zipSync(zipFiles, { level: 6 })
  onProgress?.({ stage: 'compressing', done: 1, total: 1 })
  return { blob: new Blob([zipped as BlobPart], { type: 'application/zip' }), filename: `tint-and-tonic-backup-${stamp}.zip`, manifest, counts, warnings }
}

function readmeText(m: BackupManifest): string {
  return [
    'Tint&Tonic backup',
    '=================',
    '',
    `Exported: ${m.exportedAt}`,
    `Format version: ${m.formatVersion}`,
    '',
    'manifest.json   All records (polishes, combinations, manicures), preferences and an index of photos.',
    'images/         Photos, named <imageId>.<ext>. Records reference them by imageId.',
    '',
    'Restore it in Tint&Tonic: Settings → Backup & restore → Import backup.',
    'Importing never overwrites or deletes the records already in your studio.',
    '',
  ].join('\n')
}

/** Triggers a browser download for a generated file. */
export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
  // give the browser time to start the download before revoking
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
}
