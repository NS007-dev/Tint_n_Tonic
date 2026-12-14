import { useEffect, useState, type ReactNode } from 'react'
import { CircleAlert, CircleCheck, FileArchive, FileJson, Info, TriangleAlert } from 'lucide-react'
import {
  BackupFileError,
  ImportFailedError,
  planIsEmpty,
  previewImport,
  readBackupFile,
  runImport,
  type DuplicateStrategy,
  type ImportPlan,
  type ImportProgress,
  type ParsedBackup,
} from '../../data/backup'
import { useStudioData } from '../../data/StudioDataProvider'
import { setPreferences } from '../../lib/preferences'
import { formatDate } from '../../lib/format'
import { Modal } from '../../components/Modal'
import { Button } from '../../components/Button'
import { useFeedback } from '../../components/Feedback'
import { ProgressBar } from './ProgressBar'

type Step =
  | { name: 'reading' }
  | { name: 'invalid'; message: string }
  | { name: 'preview'; parsed: ParsedBackup }
  | { name: 'importing'; parsed: ParsedBackup }
  | { name: 'done'; plan: ImportPlan }
  | { name: 'failed'; parsed: ParsedBackup; message: string }

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

export function ImportDialog({ file, onClose }: { file: File | null; onClose: () => void }) {
  const { reload } = useStudioData()
  const { toast } = useFeedback()
  const [step, setStep] = useState<Step>({ name: 'reading' })
  const [progress, setProgress] = useState<ImportProgress | null>(null)
  const [strategy, setStrategy] = useState<DuplicateStrategy>('skip')
  const [plan, setPlan] = useState<ImportPlan | null>(null)
  const [restorePrefs, setRestorePrefs] = useState(false)

  // 1. read + validate
  useEffect(() => {
    if (!file) return
    let cancelled = false
    setStep({ name: 'reading' })
    setPlan(null)
    setStrategy('skip')
    setRestorePrefs(false)
    readBackupFile(file, (p) => !cancelled && setProgress(p))
      .then((parsed) => !cancelled && setStep({ name: 'preview', parsed }))
      .catch((err) => {
        if (cancelled) return
        if (!(err instanceof BackupFileError)) console.error(err) // invalid files are expected, not app errors
        setStep({ name: 'invalid', message: err instanceof BackupFileError ? err.message : 'This file could not be read as a backup.' })
      })
      .finally(() => !cancelled && setProgress(null))
    return () => {
      cancelled = true
    }
  }, [file])

  // 2. (re)plan whenever the strategy changes
  const parsed = step.name === 'preview' ? step.parsed : null
  useEffect(() => {
    if (!parsed) return
    let cancelled = false
    previewImport(parsed, strategy)
      .then((p) => !cancelled && setPlan(p))
      .catch(() => !cancelled && setStep({ name: 'invalid', message: 'Your studio could not be read to prepare the import.' }))
    return () => {
      cancelled = true
    }
  }, [parsed, strategy])

  const confirm = async () => {
    if (step.name !== 'preview') return
    const p = step.parsed
    setStep({ name: 'importing', parsed: p })
    try {
      const applied = await runImport(p, strategy, setProgress)
      if (restorePrefs && Object.keys(p.preferences).length) setPreferences(p.preferences)
      await reload()
      setStep({ name: 'done', plan: applied })
      toast('Backup imported')
    } catch (err) {
      console.error(err)
      setStep({
        name: 'failed',
        parsed: p,
        message: err instanceof ImportFailedError ? err.message : 'The import failed. Nothing was imported and your existing data is unchanged.',
      })
    } finally {
      setProgress(null)
    }
  }

  const busy = step.name === 'reading' || step.name === 'importing'
  const addCount = plan ? plan.add.polishes.length + plan.add.combinations.length + plan.add.manicures.length : 0

  const footer =
    step.name === 'preview' ? (
      <>
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={() => void confirm()} disabled={!plan || planIsEmpty(plan)}>
          {!plan ? 'Preparing…' : planIsEmpty(plan) ? 'Nothing new to import' : `Import ${plural(addCount, 'record')}`}
        </Button>
      </>
    ) : step.name === 'failed' ? (
      <>
        <Button variant="ghost" onClick={onClose}>
          Close
        </Button>
        <Button onClick={() => setStep({ name: 'preview', parsed: step.parsed })}>Back to preview</Button>
      </>
    ) : busy ? null : (
      <Button onClick={onClose}>{step.name === 'done' ? 'Done' : 'Close'}</Button>
    )

  return (
    <Modal open={!!file} onClose={onClose} locked={busy} size="lg" title="Import a backup" description={file?.name} footer={footer}>
      {step.name === 'reading' && (
        <div className="space-y-4 py-4">
          <p className="text-sm text-ink-soft">Checking the file. Nothing is saved until you confirm.</p>
          <ProgressBar progress={progress ?? { stage: 'reading', done: 0, total: 1 }} />
        </div>
      )}

      {step.name === 'invalid' && (
        <Callout tone="error" title="This file can't be imported">
          <p>{step.message}</p>
          <p className="mt-2">Nothing was changed in your studio.</p>
        </Callout>
      )}

      {step.name === 'preview' && <Preview parsed={step.parsed} plan={plan} strategy={strategy} onStrategy={setStrategy} restorePrefs={restorePrefs} onRestorePrefs={setRestorePrefs} />}

      {step.name === 'importing' && (
        <div className="space-y-4 py-4">
          <p className="text-sm text-ink-soft">Saving everything in one step. If anything goes wrong, nothing is kept.</p>
          <ProgressBar progress={progress ?? { stage: 'writing', done: 0, total: 1 }} />
        </div>
      )}

      {step.name === 'failed' && (
        <Callout tone="error" title="Import failed">
          <p>{step.message}</p>
        </Callout>
      )}

      {step.name === 'done' && (
        <Callout tone="success" title="Backup imported">
          <p>
            Added {plural(step.plan.add.polishes.length, 'polish', 'polishes')}, {plural(step.plan.add.images.length, 'photo')},{' '}
            {plural(step.plan.add.combinations.length, 'combination')} and {plural(step.plan.add.manicures.length, 'manicure')}.
          </p>
          {step.plan.conflicts.some((c) => c.resolution === 'kept-yours') && (
            <p className="mt-1">{plural(step.plan.conflicts.filter((c) => c.resolution === 'kept-yours').length, 'record')} you already had were left as they were.</p>
          )}
        </Callout>
      )}
    </Modal>
  )
}

function Preview({
  parsed,
  plan,
  strategy,
  onStrategy,
  restorePrefs,
  onRestorePrefs,
}: {
  parsed: ParsedBackup
  plan: ImportPlan | null
  strategy: DuplicateStrategy
  onStrategy: (s: DuplicateStrategy) => void
  restorePrefs: boolean
  onRestorePrefs: (v: boolean) => void
}) {
  if (!plan) return <div className="skeleton h-64" />
  const SourceIcon = parsed.source === 'zip' ? FileArchive : FileJson
  const imagesInBackup = [...parsed.images.values()]
  const usablePhotos = imagesInBackup.filter((i) => i.blob).length
  const present = plan.alreadyPresent

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3 rounded-2xl border border-line-strong bg-powder-soft px-4 py-3">
        <SourceIcon size={22} className="shrink-0 text-cherry" />
        <p className="text-sm text-ink-soft">
          {parsed.source === 'zip' ? 'ZIP backup' : parsed.imageMode === 'embedded' ? 'JSON backup with photos' : 'JSON backup (photo references only)'}
          {parsed.exportedAt && !Number.isNaN(Date.parse(parsed.exportedAt)) && <> · exported {formatDate(Date.parse(parsed.exportedAt))}</>} · format v{parsed.formatVersion}
        </p>
      </div>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Backup contents">
        <Stat label="Polishes" total={parsed.polishes.length} added={plan.add.polishes.length} />
        <Stat label="Photos" total={imagesInBackup.length} added={plan.add.images.length} note={usablePhotos < imagesInBackup.length ? `${imagesInBackup.length - usablePhotos} unusable` : undefined} />
        <Stat label="Combinations" total={parsed.combinations.length} added={plan.add.combinations.length} />
        <Stat label="Manicures" total={parsed.manicures.length} added={plan.add.manicures.length} />
      </dl>

      {present.polishes + present.combinations + present.manicures > 0 && (
        <Callout tone="info" title="Already in your studio">
          {plural(present.polishes + present.combinations + present.manicures, 'record')} in this backup {present.polishes + present.combinations + present.manicures === 1 ? 'is' : 'are'} identical to
          what you have and will be skipped.
        </Callout>
      )}

      {plan.conflicts.length > 0 && (
        <fieldset className="rounded-2xl p-4 ring-1 ring-butter" style={{ background: 'var(--color-butter-soft)' }}>
          <legend className="sr-only">Duplicate handling</legend>
          <p className="flex items-center gap-2 font-medium text-ink">
            <TriangleAlert size={17} className="text-cherry" /> {plural(plan.conflicts.length, 'duplicate')} with different details
          </p>
          <p className="mt-1 text-sm text-ink-soft">
            These have the same id as something in your studio but have changed since: {plan.conflicts.slice(0, 4).map((c) => c.label).join(', ')}
            {plan.conflicts.length > 4 && ` and ${plan.conflicts.length - 4} more`}. Your versions are never overwritten.
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <Choice checked={strategy === 'skip'} onChange={() => onStrategy('skip')} title="Keep mine, skip theirs" text="Your current versions stay; the backup's versions are ignored." />
            <Choice checked={strategy === 'copy'} onChange={() => onStrategy('copy')} title="Import theirs as copies" text="Both are kept: the backup's versions are added with new ids." />
          </div>
        </fieldset>
      )}

      {plan.possibleDuplicates.length > 0 && (
        <Callout tone="info" title="Possible duplicates">
          {plan.possibleDuplicates.slice(0, 5).map((d) => d.label).join(', ')}
          {plan.possibleDuplicates.length > 5 && ` and ${plan.possibleDuplicates.length - 5} more`} share a brand and name with a polish you already have, but they're separate records, so they'll be added.
        </Callout>
      )}

      {plan.rejected.length > 0 && (
        <details className="rounded-2xl bg-danger-soft/60 p-4 ring-1 ring-danger/50">
          <summary className="cursor-pointer font-medium text-danger-deep">
            {plural(plan.rejected.length, 'record')} can't be imported
          </summary>
          <ul className="mt-2 space-y-1 text-sm text-ink-soft">
            {plan.rejected.map((r, i) => (
              <li key={i}>
                <span className="text-ink">{r.label}</span> ({r.kind}): {r.reason}
              </li>
            ))}
          </ul>
        </details>
      )}

      {plan.warnings.length > 0 && (
        <Callout tone="warning" title={plural(plan.warnings.length, 'warning')}>
          <ul className="list-disc space-y-1 pl-4">
            {plan.warnings.slice(0, 12).map((w, i) => (
              <li key={i}>{w}</li>
            ))}
            {plan.warnings.length > 12 && <li>…and {plan.warnings.length - 12} more.</li>}
          </ul>
        </Callout>
      )}

      {Object.keys(parsed.preferences).length > 0 && (
        <label className="flex cursor-pointer items-start gap-2.5 text-sm text-ink-soft">
          <input type="checkbox" className="mt-0.5 size-4 accent-[var(--color-cherry)]" checked={restorePrefs} onChange={(e) => onRestorePrefs(e.target.checked)} />
          Also restore display preferences from the backup (nail shape, sample visibility, sort order, motion).
        </label>
      )}

      <p className="rounded-2xl bg-paper px-4 py-3 text-sm leading-relaxed text-ink ring-1 ring-ink/20">
        <strong className="font-medium">What will happen: </strong>
        {planIsEmpty(plan) ? (
          'there is nothing new to add. Your studio already has everything in this backup that can be imported.'
        ) : (
          <>
            {plural(plan.add.polishes.length, 'polish', 'polishes')}, {plural(plan.add.images.length, 'photo')}, {plural(plan.add.combinations.length, 'combination')} and{' '}
            {plural(plan.add.manicures.length, 'manicure')} will be added. Nothing already in your studio will be changed or deleted. Everything is saved in a single
            step: if it fails, nothing is kept.
          </>
        )}
      </p>
    </div>
  )
}

function Stat({ label, total, added, note }: { label: string; total: number; added: number; note?: string }) {
  return (
    <div className="rounded-2xl bg-paper px-3.5 py-3 ring-1 ring-ink/20">
      <dt className="eyebrow">{label}</dt>
      <dd className="mt-1 font-display text-3xl text-ink tabular-nums">{total}</dd>
      <dd className="text-xs text-ink-soft">{added === total ? (total ? 'all will be added' : 'none') : `${added} will be added`}</dd>
      {note && <dd className="text-xs text-danger">{note}</dd>}
    </div>
  )
}

function Choice({ checked, onChange, title, text }: { checked: boolean; onChange: () => void; title: string; text: string }) {
  return (
    <label
      className={`flex cursor-pointer gap-2.5 rounded-xl bg-paper p-3 ring-1 transition-colors has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-cherry ${checked ? 'ring-2 ring-cherry' : 'ring-line hover:ring-cherry-soft'}`}
    >
      <input type="radio" name="duplicate-strategy" className="mt-1 accent-[var(--color-cherry)] focus-visible:outline-none" checked={checked} onChange={onChange} />
      <span>
        <span className="block text-sm font-medium text-ink">{title}</span>
        <span className="block text-xs text-ink-soft">{text}</span>
      </span>
    </label>
  )
}

function Callout({ tone, title, children }: { tone: 'error' | 'warning' | 'info' | 'success'; title: string; children: ReactNode }) {
  const styles = {
    error: { box: 'bg-danger-soft/70 ring-danger/50', icon: <CircleAlert size={18} className="text-danger" /> },
    warning: { box: 'bg-peach-soft/70 ring-peach', icon: <TriangleAlert size={18} className="text-cherry" /> },
    info: { box: 'bg-lilac-soft/60 ring-lilac', icon: <Info size={18} className="text-cherry-soft" /> },
    success: { box: 'bg-pistachio-soft ring-pistachio', icon: <CircleCheck size={18} className="text-[#2F6B3A]" /> },
  }[tone]
  return (
    <div className={`flex gap-3 rounded-2xl p-4 ring-1 ${styles.box}`} role={tone === 'error' ? 'alert' : undefined}>
      <span className="mt-0.5 shrink-0">{styles.icon}</span>
      <div className="min-w-0 text-sm text-ink-soft">
        <p className="mb-0.5 font-medium text-ink">{title}</p>
        {children}
      </div>
    </div>
  )
}
