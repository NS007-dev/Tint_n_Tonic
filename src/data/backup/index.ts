/**
 * Public API for backup & restore.
 *
 *   exportBackup()                    → JSON or ZIP Blob (+ downloadBlob to save it)
 *   readBackupFile(file)              → validated ParsedBackup (no DB writes)
 *   previewImport(parsed, strategy)   → ImportPlan against the current studio
 *   runImport(parsed, strategy)       → re-plans against the *current* studio and commits atomically
 */
import { planImport, type DuplicateStrategy, type ImportPlan } from './plan'
import { commitImport, readLocalSnapshot, setLastImport } from './store'
import type { ParsedBackup } from './reader'
import type { ImportProgress, ProgressFn } from './format'

export { exportBackup, downloadBlob, type ExportKind, type ExportResult } from './exporter'
export { readBackupFile, type ParsedBackup, type RejectedRecord } from './reader'
export { BackupFileError } from './validate'
export { ImportFailedError, getLastBackup, setLastBackup, getLastImport, type BackupRecord, type ImportRecord } from './store'
export { planIsEmpty, type DuplicateStrategy, type ImportPlan } from './plan'
export * from './format'

export async function previewImport(parsed: ParsedBackup, strategy: DuplicateStrategy): Promise<ImportPlan> {
  return planImport(parsed, await readLocalSnapshot(), strategy)
}

/**
 * Plans again against a fresh snapshot (the studio may have changed since the preview)
 * and writes everything in one transaction. Returns the plan that was applied.
 */
export async function runImport(parsed: ParsedBackup, strategy: DuplicateStrategy, onProgress?: ProgressFn<ImportProgress>): Promise<ImportPlan> {
  const plan = planImport(parsed, await readLocalSnapshot(), strategy)
  await commitImport(plan, onProgress)
  await setLastImport({
    at: Date.now(),
    fileName: parsed.fileName,
    added: {
      polishes: plan.add.polishes.length,
      combinations: plan.add.combinations.length,
      manicures: plan.add.manicures.length,
      images: plan.add.images.length,
    },
  }).catch(() => {})
  return plan
}
