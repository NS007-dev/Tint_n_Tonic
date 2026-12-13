import { useCallback, useEffect, useRef, useState } from 'react'
import { Download, FileArchive, FileJson, Upload } from 'lucide-react'
import { downloadBlob, exportBackup, getLastBackup, getLastImport, setLastBackup, type BackupRecord, type ExportKind, type ExportProgress, type ImportRecord } from '../../data/backup'
import { useStudioData } from '../../data/StudioDataProvider'
import { formatDate, relativeDays } from '../../lib/format'
import { Button } from '../../components/Button'
import { useFeedback } from '../../components/Feedback'
import { NailSwatch } from '../../components/NailSwatch'
import { ImportDialog } from './ImportDialog'
import { ProgressBar } from './ProgressBar'

const KIND_LABEL: Record<BackupRecord['kind'], string> = { zip: 'ZIP with photos', json: 'JSON (no photos)', 'json+photos': 'JSON with photos' }

export function BackupSection() {
  const { polishes, combinations, manicures, status } = useStudioData()
  const { toast } = useFeedback()
  const [lastBackup, setLast] = useState<BackupRecord | null | undefined>(undefined)
  const [lastImport, setLastImp] = useState<ImportRecord | null>(null)
  const [embed, setEmbed] = useState(true)
  const [exporting, setExporting] = useState<ExportKind | null>(null)
  const [progress, setProgress] = useState<ExportProgress | null>(null)
  const [importFile, setImportFile] = useState<File | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const refreshStatus = useCallback(() => {
    getLastBackup().then((r) => setLast(r ?? null), () => setLast(null))
    getLastImport().then((r) => setLastImp(r ?? null), () => {})
  }, [])
  useEffect(refreshStatus, [refreshStatus])

  const own = polishes.filter((p) => !p.isDemo)
  const ownRecords = own.length + combinations.length + manicures.length
  const changedSince = lastBackup
    ? [...own, ...combinations, ...manicures].filter((r) => r.updatedAt > lastBackup.at || r.createdAt > lastBackup.at).length
    : 0

  const runExport = async (kind: ExportKind) => {
    setExporting(kind)
    try {
      const res = await exportBackup({ kind, embedImages: kind === 'json' && embed, onProgress: setProgress })
      downloadBlob(res.blob, res.filename)
      const record: BackupRecord = { at: Date.now(), kind: kind === 'zip' ? 'zip' : embed ? 'json+photos' : 'json', counts: res.counts }
      await setLastBackup(record)
      setLast(record)
      toast(`Backup downloaded: ${res.filename}`)
      if (res.warnings.length) toast(res.warnings[0], 'error')
    } catch (err) {
      console.error(err)
      toast('The backup could not be created. Your data is unchanged.', 'error')
    } finally {
      setExporting(null)
      setProgress(null)
    }
  }

  return (
    <div className="space-y-5">
      {/* status */}
      <div className="flex items-center gap-4 rounded-2xl bg-gradient-to-br from-butter-soft via-cream to-ballet-soft p-4 ring-1 ring-line">
        <div className="hidden shrink-0 sm:block" aria-hidden>
          <NailSwatch hex={lastBackup ? '#873D52' : '#F5E4A9'} finish={lastBackup ? 'jelly' : 'creme'} size={30} tilt={-8} />
        </div>
        <div className="min-w-0 text-sm" data-testid="backup-status">
          {lastBackup === undefined ? (
            <p className="text-ink-soft">Checking backup status…</p>
          ) : lastBackup ? (
            <>
              <p className="font-medium text-ink">
                Last backup {relativeDays(lastBackup.at).toLowerCase()} · {KIND_LABEL[lastBackup.kind]}
              </p>
              <p className="text-ink-soft">
                {changedSince ? `${changedSince} record${changedSince === 1 ? '' : 's'} added or edited since then. Time for a fresh backup.` : 'Nothing has changed since.'}
              </p>
            </>
          ) : (
            <>
              <p className="font-medium text-ink">No backup yet</p>
              <p className="text-ink-soft">Your studio only lives in this browser. Clearing site data or switching devices would lose it.</p>
            </>
          )}
          {lastImport && (
            <p className="mt-1 text-xs text-ink-faint">
              Last import: {formatDate(lastImport.at)} from {lastImport.fileName}
            </p>
          )}
        </div>
      </div>

      {/* export */}
      <div>
        <p className="eyebrow mb-2">Export</p>
        <p className="mb-3 text-sm text-ink-soft">
          Includes your own polishes ({own.length}), combinations ({combinations.length}), manicures ({manicures.length}), their photos and your preferences.
          Sample shades are left out.
          {status === 'ready' && ownRecords === 0 && ' You have no records of your own yet, so the backup would be empty.'}
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col justify-between gap-3 rounded-2xl bg-paper p-4 ring-1 ring-line">
            <div>
              <p className="flex items-center gap-2 font-medium text-ink">
                <FileArchive size={17} className="text-cherry" /> ZIP backup
                <span className="rounded-full bg-ballet-soft px-2 py-0.5 text-[0.65rem] font-semibold tracking-wide text-cherry uppercase">Recommended</span>
              </p>
              <p className="mt-1 text-xs text-ink-soft">A complete copy: a manifest plus every photo as a separate file.</p>
            </div>
            <Button onClick={() => void runExport('zip')} loading={exporting === 'zip'} disabled={!!exporting || status !== 'ready'}>
              <Download size={16} /> Export ZIP
            </Button>
          </div>
          <div className="flex flex-col justify-between gap-3 rounded-2xl bg-paper p-4 ring-1 ring-line">
            <div>
              <p className="flex items-center gap-2 font-medium text-ink">
                <FileJson size={17} className="text-cherry" /> JSON backup
              </p>
              <label className="mt-1.5 flex cursor-pointer items-center gap-2 text-xs text-ink-soft">
                <input type="checkbox" className="size-3.5 accent-[var(--color-cherry)]" checked={embed} onChange={(e) => setEmbed(e.target.checked)} />
                Include photos inside the file (larger)
              </label>
            </div>
            <Button variant="secondary" onClick={() => void runExport('json')} loading={exporting === 'json'} disabled={!!exporting || status !== 'ready'}>
              <Download size={16} /> Export JSON
            </Button>
          </div>
        </div>
        {exporting && (
          <div className="mt-3">
            <ProgressBar progress={progress} />
          </div>
        )}
      </div>

      {/* import */}
      <div>
        <p className="eyebrow mb-2">Restore</p>
        <div className="flex flex-col gap-3 rounded-2xl border-2 border-dashed border-line-strong bg-white/40 p-4 sm:flex-row sm:items-center">
          <p className="flex-1 text-sm text-ink-soft">
            Import a Tint&amp;Tonic <strong className="font-medium text-ink">.zip</strong> or <strong className="font-medium text-ink">.json</strong> backup. You'll see a
            preview first. Importing only <em>adds</em> records; nothing in your studio is overwritten or deleted.
          </p>
          <Button variant="secondary" onClick={() => fileRef.current?.click()} disabled={status !== 'ready'}>
            <Upload size={16} /> Import backup
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept=".zip,.json,application/zip,application/json"
            className="sr-only"
            aria-label="Choose a backup file"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) setImportFile(f)
              e.target.value = ''
            }}
          />
        </div>
      </div>

      <ImportDialog
        file={importFile}
        onClose={() => {
          setImportFile(null)
          refreshStatus()
        }}
      />
    </div>
  )
}
