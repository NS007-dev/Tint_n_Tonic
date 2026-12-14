import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react'
import { ArrowLeftToLine, ImagePlus, Plus, Trash2, X } from 'lucide-react'
import { Modal } from '../../components/Modal'
import { Button } from '../../components/Button'
import { NailSwatch } from '../../components/NailSwatch'
import { useFeedback } from '../../components/Feedback'
import { useStudioData } from '../../data/StudioDataProvider'
import { MAX_MANICURE_PHOTOS, MAX_WEAR_DAYS, type ManicurePhoto } from '../../data/manicureRepo'
import type { Manicure } from '../../data/types'
import { useStoredImageUrl } from '../../hooks/useStoredImageUrl'
import { prepareImage } from '../../lib/image'
import { PolishPicker } from '../lab/PolishPicker'
import { manicureTitle, todayIso } from './diaryModel'

/** A photo in the form, with a stable key for React and (for new ones) a preview URL we own. */
type FormPhoto = { key: string; kind: 'stored'; id: string } | { key: string; kind: 'new'; blob: Blob; width: number; height: number; url: string }

interface Values {
  name: string
  date: string
  polishIds: string[]
  baseCoat: string
  topCoat: string
  wearDays: string
  notes: string
}

const valuesFor = (m?: Manicure | null): Values => ({
  name: m?.name ?? '',
  date: m?.date ?? todayIso(),
  polishIds: m?.polishIds ?? [],
  baseCoat: m?.baseCoat ?? '',
  topCoat: m?.topCoat ?? '',
  wearDays: m?.wearDays !== undefined ? String(m.wearDays) : '',
  notes: m?.notes ?? '',
})

let keySeq = 0
const nextKey = () => `ph${++keySeq}`

interface Props {
  open: boolean
  /** The entry being edited, or null to log a new one */
  manicure: Manicure | null
  onClose: () => void
  onSaved: (m: Manicure) => void
}

export function ManicureForm({ open, manicure, onClose, onSaved }: Props) {
  const { saveManicure, getPolish } = useStudioData()
  const { confirm, toast } = useFeedback()
  const ids = useId()
  const formId = `${ids}-form`
  const fileRef = useRef<HTMLInputElement>(null)

  const [values, setValues] = useState<Values>(() => valuesFor(manicure))
  const [photos, setPhotos] = useState<FormPhoto[]>([])
  const [dirty, setDirty] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [photoError, setPhotoError] = useState<string | null>(null)
  const [photoBusy, setPhotoBusy] = useState(false)
  const [saving, setSaving] = useState(false)
  const [picking, setPicking] = useState(false)

  // reset whenever the dialog opens (for a new entry or a different one)
  useEffect(() => {
    if (!open) return
    setValues(valuesFor(manicure))
    setPhotos((manicure?.imageIds ?? []).map((id) => ({ key: nextKey(), kind: 'stored', id })))
    setDirty(false)
    setError(null)
    setPhotoError(null)
  }, [open, manicure])

  // revoke preview URLs of new photos when they leave the list or the form unmounts
  const urls = useRef(new Set<string>())
  useEffect(() => {
    const live = new Set(photos.flatMap((p) => (p.kind === 'new' ? [p.url] : [])))
    for (const u of urls.current) if (!live.has(u)) URL.revokeObjectURL(u)
    urls.current = live
  }, [photos])
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), [])

  const set = <K extends keyof Values>(k: K, v: Values[K]) => {
    setValues((prev) => ({ ...prev, [k]: v }))
    setDirty(true)
  }
  const changePhotos = (fn: (p: FormPhoto[]) => FormPhoto[]) => {
    setPhotos(fn)
    setDirty(true)
  }

  const addFiles = async (files: FileList | null) => {
    if (!files?.length) return
    setPhotoError(null)
    const room = MAX_MANICURE_PHOTOS - photos.length
    const chosen = [...files].slice(0, Math.max(0, room))
    if (files.length > room) setPhotoError(`A diary entry can hold up to ${MAX_MANICURE_PHOTOS} photos${room > 0 ? `, so only ${room} more were added` : ''}.`)
    setPhotoBusy(true)
    const added: FormPhoto[] = []
    for (const file of chosen) {
      try {
        const img = await prepareImage(file)
        added.push({ key: nextKey(), kind: 'new', ...img, url: URL.createObjectURL(img.blob) })
      } catch (err) {
        setPhotoError(err instanceof Error ? err.message : 'That photo could not be used.')
      }
    }
    if (added.length) changePhotos((p) => [...p, ...added])
    setPhotoBusy(false)
    if (fileRef.current) fileRef.current.value = ''
  }

  const close = async () => {
    if (saving) return
    if (dirty && !(await confirm({ title: 'Discard this entry?', message: 'Your changes to this diary entry have not been saved.', confirmLabel: 'Discard', tone: 'danger' }))) return
    onClose()
  }

  const submit = async () => {
    setError(null)
    const wear = values.wearDays.trim()
    const wearDays = wear === '' ? undefined : Number(wear)
    if (wearDays !== undefined && (!Number.isFinite(wearDays) || wearDays < 0 || wearDays > MAX_WEAR_DAYS)) {
      setError(`Wear time should be a number of days between 0 and ${MAX_WEAR_DAYS}.`)
      return
    }
    setSaving(true)
    try {
      const photoList: ManicurePhoto[] = photos.map((p) => (p.kind === 'stored' ? { kind: 'stored', id: p.id } : { kind: 'new', blob: p.blob, width: p.width, height: p.height }))
      const saved = await saveManicure(
        manicure?.id ?? null,
        { name: values.name, date: values.date, polishIds: values.polishIds, baseCoat: values.baseCoat, topCoat: values.topCoat, wearDays, notes: values.notes },
        photoList,
      )
      toast(manicure ? 'Diary entry updated' : `${manicureTitle(saved)} added to your diary`)
      setDirty(false)
      onSaved(saved)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong while saving.')
    } finally {
      setSaving(false)
    }
  }

  const chosen = useMemo(() => values.polishIds.map((id) => ({ id, polish: getPolish(id) })), [values.polishIds, getPolish])

  return (
    <>
      <Modal
        open={open}
        onClose={() => void close()}
        locked={saving}
        size="lg"
        title={manicure ? 'Edit diary entry' : 'Log a manicure'}
        description={manicure ? undefined : 'Only the date is required. Photos stay in this browser.'}
        footer={
          <>
            <Button variant="ghost" onClick={() => void close()} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form={formId} loading={saving} disabled={photoBusy}>
              {manicure ? 'Save changes' : 'Save to diary'}
            </Button>
          </>
        }
      >
        <form
          id={formId}
          noValidate
          onSubmit={(e: FormEvent) => {
            e.preventDefault()
            void submit()
          }}
          className="space-y-5"
          data-testid="manicure-form"
        >
          {error && (
            <p role="alert" className="rounded-xl bg-[#f8e1e4] px-3 py-2 text-sm text-[#82222f]">
              {error}
            </p>
          )}

          {/* photos */}
          <section aria-labelledby={`${ids}-photos`}>
            <div className="mb-1.5 flex items-baseline justify-between gap-2">
              <span id={`${ids}-photos`} className="field-label mb-0">
                Photos
              </span>
              <span className="text-xs text-ink-faint">
                {photos.length}/{MAX_MANICURE_PHOTOS} · the first one is the cover
              </span>
            </div>
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {photos.map((p, i) => (
                <PhotoThumb
                  key={p.key}
                  photo={p}
                  index={i}
                  onRemove={() => changePhotos((list) => list.filter((x) => x.key !== p.key))}
                  onCover={i > 0 ? () => changePhotos((list) => [p, ...list.filter((x) => x.key !== p.key)]) : undefined}
                />
              ))}
              {photos.length < MAX_MANICURE_PHOTOS && (
                <li>
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    disabled={photoBusy}
                    className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-line-strong bg-white/50 p-2 text-center text-xs text-ink-soft transition-colors hover:border-cherry-soft hover:bg-white disabled:opacity-60"
                  >
                    <ImagePlus size={20} className="text-cherry-soft" />
                    {photoBusy ? 'Preparing…' : 'Add photos'}
                  </button>
                </li>
              )}
            </ul>
            {photoError && <p className="mt-1.5 text-xs text-[#9e2c3a]">{photoError}</p>}
          </section>

          <div className="grid gap-4 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <div>
              <label className="field-label" htmlFor={`${ids}-name`}>
                Name <span className="font-normal text-ink-faint">(optional)</span>
              </label>
              <input id={`${ids}-name`} className="field" value={values.name} maxLength={120} placeholder="e.g. Cherry week" onChange={(e) => set('name', e.target.value)} />
            </div>
            <div>
              <label className="field-label" htmlFor={`${ids}-date`}>
                Date
              </label>
              <input id={`${ids}-date`} type="date" required className="field" value={values.date} max="9999-12-31" onChange={(e) => set('date', e.target.value)} />
            </div>
          </div>

          {/* polishes */}
          <section aria-labelledby={`${ids}-polishes`}>
            <span id={`${ids}-polishes`} className="field-label">
              Polishes
            </span>
            <ul className="flex flex-wrap gap-2">
              {chosen.map(({ id, polish }) => (
                <li key={id} className="flex min-w-0 max-w-full items-center gap-2 rounded-full bg-white py-1 pl-1.5 pr-1 ring-1 ring-line">
                  {polish ? <NailSwatch hex={polish.hex} finish={polish.finish} opacity={polish.opacity} secondaryHex={polish.secondaryHex} size={20} /> : <span className="size-5 rounded-full bg-line" aria-hidden />}
                  <span className="truncate text-sm">{polish ? polish.name : 'Deleted polish'}</span>
                  <button
                    type="button"
                    className="grid size-7 shrink-0 place-items-center rounded-full text-ink-faint hover:bg-ballet-soft hover:text-cherry"
                    aria-label={`Remove ${polish ? polish.name : 'deleted polish'}`}
                    onClick={() => set('polishIds', values.polishIds.filter((x) => x !== id))}
                  >
                    <X size={14} />
                  </button>
                </li>
              ))}
              <li>
                <button type="button" className="chip" onClick={() => setPicking(true)}>
                  <Plus size={15} /> Add polish
                </button>
              </li>
            </ul>
          </section>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="field-label" htmlFor={`${ids}-base`}>
                Base coat
              </label>
              <input id={`${ids}-base`} className="field" value={values.baseCoat} maxLength={120} placeholder="Optional" onChange={(e) => set('baseCoat', e.target.value)} />
            </div>
            <div>
              <label className="field-label" htmlFor={`${ids}-top`}>
                Top coat
              </label>
              <input id={`${ids}-top`} className="field" value={values.topCoat} maxLength={120} placeholder="Optional" onChange={(e) => set('topCoat', e.target.value)} />
            </div>
            <div>
              <label className="field-label" htmlFor={`${ids}-wear`}>
                Wear time (days)
              </label>
              <input id={`${ids}-wear`} type="number" inputMode="decimal" min={0} max={MAX_WEAR_DAYS} step={0.5} className="field" value={values.wearDays} placeholder="Optional" onChange={(e) => set('wearDays', e.target.value)} />
            </div>
          </div>

          <div>
            <label className="field-label" htmlFor={`${ids}-notes`}>
              Notes
            </label>
            <textarea id={`${ids}-notes`} className="field min-h-24" value={values.notes} maxLength={4000} placeholder="How it went on, how long it lasted, what you'd change…" onChange={(e) => set('notes', e.target.value)} />
          </div>
          {/* last in the form so the dialog's initial focus lands on Name, not on this hidden picker */}
          <input ref={fileRef} type="file" accept="image/*" multiple className="sr-only" tabIndex={-1} aria-label="Choose manicure photos" onChange={(e) => void addFiles(e.target.files)} />
        </form>
      </Modal>

      <PolishPicker
        open={picking}
        title="Add a polish to this manicure"
        onClose={() => setPicking(false)}
        onPick={(p) => {
          if (!values.polishIds.includes(p.id)) set('polishIds', [...values.polishIds, p.id])
          setPicking(false)
        }}
      />
    </>
  )
}

function PhotoThumb({ photo, index, onRemove, onCover }: { photo: FormPhoto; index: number; onRemove: () => void; onCover?: () => void }) {
  const stored = useStoredImageUrl(photo.kind === 'stored' ? photo.id : undefined)
  const src = photo.kind === 'new' ? photo.url : stored.url
  return (
    <li className="relative aspect-square overflow-hidden rounded-2xl bg-ballet-soft ring-1 ring-line" data-testid="form-photo">
      {src ? <img src={src} alt={`Photo ${index + 1}`} className="size-full object-cover" /> : <div className="skeleton size-full" />}
      {index === 0 && <span className="absolute left-1.5 top-1.5 rounded-full bg-ink/70 px-2 py-0.5 text-[0.65rem] font-medium text-cream">Cover</span>}
      <div className="absolute inset-x-1 bottom-1 flex justify-end gap-1">
        {onCover && (
          <button type="button" onClick={onCover} className="grid size-9 place-items-center rounded-full bg-paper/90 text-ink shadow ring-1 ring-line hover:text-cherry" aria-label={`Make photo ${index + 1} the cover`}>
            <ArrowLeftToLine size={15} />
          </button>
        )}
        <button type="button" onClick={onRemove} className="grid size-9 place-items-center rounded-full bg-paper/90 text-[#9e2c3a] shadow ring-1 ring-line" aria-label={`Remove photo ${index + 1}`}>
          <Trash2 size={15} />
        </button>
      </div>
    </li>
  )
}
