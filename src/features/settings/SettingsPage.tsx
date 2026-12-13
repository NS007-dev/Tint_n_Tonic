import { useEffect, useState, type ReactNode } from 'react'
import { DatabaseBackup, HardDrive } from 'lucide-react'
import { PageHeader } from '../../app/PageHeader'
import { useStudioData } from '../../data/StudioDataProvider'
import { NAIL_SHAPES, usePreferences, type NailShape } from '../../lib/preferences'
import { NailSwatch } from '../../components/NailSwatch'
import { Button } from '../../components/Button'
import { useFeedback } from '../../components/Feedback'

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="card grid gap-5 p-5 sm:p-6 md:grid-cols-[16rem_1fr]">
      <div>
        <h2 className="text-xl">{title}</h2>
        {description && <p className="mt-1 text-sm text-ink-soft">{description}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  )
}

function Toggle({ label, description, checked, onChange }: { label: string; description?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 py-2">
      <span>
        <span className="block text-[0.95rem] text-ink">{label}</span>
        {description && <span className="block text-sm text-ink-soft">{description}</span>}
      </span>
      <input type="checkbox" role="switch" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span
        aria-hidden
        className="relative mt-0.5 h-6 w-11 shrink-0 rounded-full bg-line-strong transition-colors peer-checked:bg-cherry peer-focus-visible:ring-2 peer-focus-visible:ring-cherry peer-focus-visible:ring-offset-2 after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-5"
      />
    </label>
  )
}

function formatBytes(n: number) {
  if (n < 1024) return `${n} B`
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(0)} KB`
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`
  return `${(n / 1024 ** 3).toFixed(1)} GB`
}

function StorageInfo() {
  const { toast } = useFeedback()
  const [estimate, setEstimate] = useState<{ usage: number; quota: number } | null>(null)
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const supported = typeof navigator !== 'undefined' && !!navigator.storage?.estimate

  useEffect(() => {
    if (!supported) return
    navigator.storage.estimate().then((e) => setEstimate({ usage: e.usage ?? 0, quota: e.quota ?? 0 }))
    navigator.storage.persisted?.().then(setPersisted)
  }, [supported])

  if (!supported) return <p className="text-sm text-ink-soft">This browser doesn't report storage usage.</p>

  const requestPersist = async () => {
    const ok = await navigator.storage.persist?.()
    setPersisted(!!ok)
    toast(ok ? 'Storage marked as persistent' : 'The browser declined. It may allow this after you use the app more.', ok ? 'success' : 'error')
  }

  return (
    <div className="space-y-3 text-sm">
      {estimate && (
        <div>
          <div className="flex justify-between text-ink-soft">
            <span>Used by Tint&amp;Tonic</span>
            <span className="tabular-nums">
              {formatBytes(estimate.usage)} of {formatBytes(estimate.quota)}
            </span>
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-cream ring-1 ring-line">
            <div className="h-full rounded-full bg-cherry-soft" style={{ width: `${Math.max(1, (estimate.usage / Math.max(1, estimate.quota)) * 100)}%` }} />
          </div>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <span className="inline-flex items-center gap-1.5 text-ink-soft">
          <HardDrive size={15} />
          {persisted ? 'Persistent: the browser won’t clear it automatically.' : 'Best-effort: the browser may clear it if the device runs low on space.'}
        </span>
        {persisted === false && 'persist' in navigator.storage && (
          <Button size="sm" variant="secondary" onClick={() => void requestPersist()}>
            Ask to keep my data
          </Button>
        )}
      </div>
    </div>
  )
}

export function SettingsPage() {
  const [prefs, setPrefs] = usePreferences()
  const { polishes, removeDemoPolishes, restoreDemoPolishes } = useStudioData()
  const { confirm, toast } = useFeedback()
  const [busy, setBusy] = useState(false)
  const demoCount = polishes.filter((p) => p.isDemo).length

  const removeDemo = async () => {
    const ok = await confirm({
      title: 'Remove all sample shades?',
      message: `This deletes the ${demoCount} bundled sample polishes. Your own bottles are not touched. You can restore the samples later.`,
      confirmLabel: 'Remove samples',
      tone: 'danger',
    })
    if (!ok) return
    setBusy(true)
    try {
      const n = await removeDemoPolishes()
      toast(`Removed ${n} sample shade${n === 1 ? '' : 's'}`)
    } catch {
      toast('Could not remove the samples.', 'error')
    } finally {
      setBusy(false)
    }
  }

  const restoreDemo = async () => {
    setBusy(true)
    try {
      await restoreDemoPolishes()
      toast('Sample shades restored')
    } catch {
      toast('Could not restore the samples.', 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Your studio" title="Settings" subtitle="Preferences are saved in this browser. Your collection never leaves your device." />

      <Section title="Nail shape" description="Used for every swatch in the app.">
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6" role="radiogroup" aria-label="Nail shape">
          {NAIL_SHAPES.map((shape: NailShape) => (
            <button
              key={shape}
              type="button"
              role="radio"
              aria-checked={prefs.nailShape === shape}
              onClick={() => setPrefs({ nailShape: shape })}
              className={`flex flex-col items-center gap-2 rounded-2xl border px-2 pt-3 pb-2 text-sm capitalize transition-colors ${
                prefs.nailShape === shape ? 'border-cherry bg-ballet-soft text-ink' : 'border-line text-ink-soft hover:border-cherry-soft'
              }`}
            >
              <NailSwatch hex="#873D52" finish="jelly" opacity="buildable" shape={shape} size={30} />
              {shape}
            </button>
          ))}
        </div>
      </Section>

      <Section title="Display">
        <div className="divide-y divide-line">
          <Toggle
            label="Show sample shades"
            description="Bundled demo polishes, marked “Sample”. They’re never counted as your own."
            checked={prefs.showDemo}
            onChange={(v) => setPrefs({ showDemo: v })}
          />
          <Toggle
            label="Reduce motion"
            description="Turns off hover lifts and page transitions. Your system setting is respected either way."
            checked={prefs.reduceMotion}
            onChange={(v) => setPrefs({ reduceMotion: v })}
          />
        </div>
      </Section>

      <Section title="Sample shades" description="The demo collection that ships with Tint&Tonic.">
        <div className="flex flex-wrap items-center gap-3">
          <p className="mr-auto text-sm text-ink-soft">{demoCount ? `${demoCount} sample shades in your studio.` : 'No sample shades right now.'}</p>
          {demoCount > 0 ? (
            <Button variant="secondary" onClick={() => void removeDemo()} loading={busy}>
              Remove samples
            </Button>
          ) : (
            <Button variant="secondary" onClick={() => void restoreDemo()} loading={busy}>
              Restore samples
            </Button>
          )}
        </div>
      </Section>

      <Section title="Storage" description="Everything lives in this browser’s IndexedDB.">
        <StorageInfo />
      </Section>

      <Section title="Backup & restore" description="Export and import your whole studio.">
        <div className="flex items-start gap-3 rounded-2xl border border-dashed border-line-strong bg-cream/60 p-4 text-sm text-ink-soft">
          <DatabaseBackup size={18} className="mt-0.5 shrink-0 text-cherry-soft" />
          <p>
            JSON and ZIP backups, with validated, non-destructive import, are being built in the next phase. Until then your data lives only in this
            browser, so avoid clearing site data.
          </p>
        </div>
      </Section>
    </div>
  )
}
