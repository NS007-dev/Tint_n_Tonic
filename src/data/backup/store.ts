import { getDB, getMeta, setMeta } from '../db'
import type { ImportPlan, LocalSnapshot } from './plan'
import type { ImportProgress, ProgressFn } from './format'

/**
 * The storage side of backup/restore. Reads go through the same `getDB()` connection
 * the repositories use; the import is written in ONE IndexedDB transaction.
 */

export async function readLocalSnapshot(): Promise<LocalSnapshot> {
  const db = await getDB()
  const [polishes, combinations, manicures, imageIds] = await Promise.all([
    db.getAll('polishes'),
    db.getAll('combinations'),
    db.getAll('manicures'),
    db.getAllKeys('images'),
  ])
  return {
    polishes: new Map(polishes.map((p) => [p.id, p])),
    combinations: new Map(combinations.map((c) => [c.id, c])),
    manicures: new Map(manicures.map((m) => [m.id, m])),
    imageIds: new Set(imageIds),
  }
}

export class ImportFailedError extends Error {
  detail: unknown
  constructor(message: string, detail?: unknown) {
    super(message)
    this.name = 'ImportFailedError'
    this.detail = detail
  }
}

/**
 * Writes the plan atomically. Uses `add`, which refuses to overwrite an existing key,
 * so even if another tab created a record with the same id after the preview, the
 * whole transaction aborts and nothing from the import is kept.
 */
export async function commitImport(plan: ImportPlan, onProgress?: ProgressFn<ImportProgress>): Promise<void> {
  const db = await getDB()
  const total = plan.add.images.length + plan.add.polishes.length + plan.add.combinations.length + plan.add.manicures.length
  const tx = db.transaction(['images', 'polishes', 'combinations', 'manicures'], 'readwrite')
  let done = 0
  const tick = () => onProgress?.({ stage: 'writing', done: ++done, total })
  onProgress?.({ stage: 'writing', done: 0, total })

  // Queue every request synchronously (no awaits on non-IDB work inside the transaction).
  const requests: Promise<unknown>[] = [
    ...plan.add.images.map((r) => tx.objectStore('images').add(r).then(tick)),
    ...plan.add.polishes.map((r) => tx.objectStore('polishes').add(r).then(tick)),
    ...plan.add.combinations.map((r) => tx.objectStore('combinations').add(r).then(tick)),
    ...plan.add.manicures.map((r) => tx.objectStore('manicures').add(r).then(tick)),
  ]
  // allSettled so no request rejection goes unobserved when the transaction aborts
  const settled = Promise.allSettled(requests)
  try {
    await tx.done
    await settled
  } catch (txErr) {
    const firstFailure = (await settled).find((r): r is PromiseRejectedResult => r.status === 'rejected')?.reason ?? txErr
    const constraint = firstFailure instanceof DOMException && firstFailure.name === 'ConstraintError'
    throw new ImportFailedError(
      constraint
        ? 'Your studio changed while importing (a record with the same id appeared). Nothing was imported. Please try again.'
        : 'The import could not be saved. Nothing was imported and your existing data is unchanged.',
      firstFailure,
    )
  }
}

// ---------- backup status (stored in the existing `meta` store) ----------

export interface BackupRecord {
  at: number
  kind: 'json' | 'json+photos' | 'zip'
  counts: { polishes: number; combinations: number; manicures: number; images: number }
}

export interface ImportRecord {
  at: number
  fileName: string
  added: { polishes: number; combinations: number; manicures: number; images: number }
}

export const getLastBackup = () => getMeta<BackupRecord>('lastBackup')
export const setLastBackup = (r: BackupRecord) => setMeta('lastBackup', r)
export const getLastImport = () => getMeta<ImportRecord>('lastImport')
export const setLastImport = (r: ImportRecord) => setMeta('lastImport', r)
