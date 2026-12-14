import type { ExportProgress, ImportProgress } from '../../data/backup'

const LABELS: Record<ImportProgress['stage'] | ExportProgress['stage'], string> = {
  reading: 'Reading file',
  unpacking: 'Opening ZIP',
  'checking-images': 'Checking photos',
  writing: 'Saving to your studio',
  collecting: 'Gathering your records',
  'packing-images': 'Packing photos',
  compressing: 'Compressing',
}

export function ProgressBar({ progress }: { progress: ImportProgress | ExportProgress | null }) {
  if (!progress) return null
  const pct = progress.total ? Math.round((progress.done / progress.total) * 100) : 0
  return (
    <div className="space-y-1.5" role="status" aria-live="polite">
      <div className="flex justify-between text-xs text-ink-soft">
        <span>{LABELS[progress.stage]}…</span>
        {progress.total > 1 && (
          <span className="tabular-nums">
            {progress.done} / {progress.total}
          </span>
        )}
      </div>
      <div
        className="h-3 overflow-hidden rounded-lg border border-line-strong bg-paper"
        role="progressbar"
        aria-label={LABELS[progress.stage]}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
      >
        <div className="h-full bg-[repeating-linear-gradient(-45deg,var(--color-ink)_0_5px,var(--sec)_5px_10px)] transition-[width] duration-200" style={{ width: `${Math.max(4, pct)}%` }} />
      </div>
    </div>
  )
}
