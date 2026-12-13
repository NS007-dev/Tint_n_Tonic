import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react'
import { Heart, ImagePlus, Minus, Plus, Trash2 } from 'lucide-react'
import type { Finish, OpacityLevel, Polish, PolishInput } from '../../data/types'
import { FINISHES, FINISHES_WITH_SECONDARY, FINISH_LABELS, OPACITY_LABELS, OPACITY_LEVELS } from '../../data/types'
import { NailSwatch } from '../../components/NailSwatch'
import { ColorField } from '../../components/ColorField'
import { ImageColorPicker } from '../../components/ImageColorPicker'
import { prepareImage, type PreparedImage } from '../../lib/image'
import { useStoredImageUrl } from '../../hooks/useStoredImageUrl'
import { lighten } from '../../lib/color'

export type PhotoState =
  | { kind: 'none' }
  | { kind: 'existing'; id: string }
  | { kind: 'new'; image: PreparedImage; previewUrl: string }

export interface PolishFormValues {
  brand: string
  name: string
  hex: string
  secondaryHex: string
  useSecondary: boolean
  finish: Finish
  opacity: OpacityLevel
  coats: number
  notes: string
  favourite: boolean
  photo: PhotoState
}

export function initialValues(polish?: Polish): PolishFormValues {
  return {
    brand: polish?.brand ?? '',
    name: polish?.name ?? '',
    hex: polish?.hex ?? '#C2566E',
    secondaryHex: polish?.secondaryHex ?? lighten(polish?.hex ?? '#C2566E', 0.6),
    useSecondary: !!polish?.secondaryHex,
    finish: polish?.finish ?? 'creme',
    opacity: polish?.opacity ?? 'opaque',
    coats: polish?.coats ?? 2,
    notes: polish?.notes ?? '',
    favourite: polish?.favourite ?? false,
    photo: polish?.imageId ? { kind: 'existing', id: polish.imageId } : { kind: 'none' },
  }
}

/** Converts form values into repository input. The photo is persisted by the caller. */
export function toPolishInput(v: PolishFormValues, imageId: string | undefined): PolishInput {
  const showSecondary = FINISHES_WITH_SECONDARY.includes(v.finish) && v.useSecondary
  return {
    brand: v.brand,
    name: v.name,
    hex: v.hex,
    secondaryHex: showSecondary ? v.secondaryHex : undefined,
    finish: v.finish,
    opacity: v.opacity,
    coats: v.coats,
    notes: v.notes,
    favourite: v.favourite,
    imageId,
  }
}

interface PolishFormProps {
  formId: string
  values: PolishFormValues
  onChange: (v: PolishFormValues) => void
  onSubmit: () => void
  brandSuggestions: string[]
  error: string | null
}

export function PolishForm({ formId, values, onChange, onSubmit, brandSuggestions, error }: PolishFormProps) {
  const set = <K extends keyof PolishFormValues>(key: K, val: PolishFormValues[K]) => onChange({ ...values, [key]: val })
  const ids = useId()
  const fileRef = useRef<HTMLInputElement>(null)
  const [photoError, setPhotoError] = useState<string | null>(null)
  const [photoBusy, setPhotoBusy] = useState(false)
  const existing = useStoredImageUrl(values.photo.kind === 'existing' ? values.photo.id : undefined)
  const photoUrl = values.photo.kind === 'new' ? values.photo.previewUrl : existing.url
  const supportsSecondary = FINISHES_WITH_SECONDARY.includes(values.finish)

  // revoke preview URLs we created
  const lastPreview = useRef<string | null>(null)
  useEffect(() => {
    const current = values.photo.kind === 'new' ? values.photo.previewUrl : null
    if (lastPreview.current && lastPreview.current !== current) URL.revokeObjectURL(lastPreview.current)
    lastPreview.current = current
  }, [values.photo])
  useEffect(() => () => void (lastPreview.current && URL.revokeObjectURL(lastPreview.current)), [])

  const handleFile = async (file: File | undefined) => {
    if (!file) return
    setPhotoError(null)
    setPhotoBusy(true)
    try {
      const image = await prepareImage(file)
      onChange({ ...values, photo: { kind: 'new', image, previewUrl: URL.createObjectURL(image.blob) } })
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'That photo could not be used.')
    } finally {
      setPhotoBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const listId = `${ids}-brands`
  const preview = useMemo(
    () => (
      <NailSwatch
        hex={values.hex}
        finish={values.finish}
        opacity={values.opacity}
        secondaryHex={supportsSecondary && values.useSecondary ? values.secondaryHex : undefined}
        size={74}
        title="Live preview"
      />
    ),
    [values.hex, values.finish, values.opacity, values.secondaryHex, values.useSecondary, supportsSecondary],
  )

  return (
    <form
      id={formId}
      noValidate
      onSubmit={(e: FormEvent) => {
        e.preventDefault()
        onSubmit()
      }}
      className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]"
    >
      {/* Left column: preview + photo */}
      <div className="space-y-4">
        <div className="flex items-center gap-4 rounded-2xl bg-gradient-to-br from-ballet-soft via-cream to-lilac-soft p-4 ring-1 ring-line">
          <div className="shrink-0">{preview}</div>
          <div className="min-w-0">
            <p className="eyebrow">Live preview</p>
            <p className="mt-1 truncate font-serif text-xl text-ink">{values.name || 'Untitled shade'}</p>
            <p className="truncate text-sm text-ink-soft">{values.brand || 'Brand'}</p>
            <p className="mt-1 font-mono text-xs text-ink-faint">{values.hex}</p>
          </div>
        </div>

        <div>
          <span className="field-label">Bottle photo</span>
          {photoUrl ? (
            <div className="space-y-2">
              <ImageColorPicker src={photoUrl} alt="Bottle photo" onPick={(hex) => set('hex', hex)} />
              <div className="flex gap-2">
                <button type="button" className="chip" onClick={() => fileRef.current?.click()}>
                  <ImagePlus size={15} /> Replace
                </button>
                <button type="button" className="chip" onClick={() => set('photo', { kind: 'none' })}>
                  <Trash2 size={15} /> Remove photo
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={photoBusy}
              className="flex w-full flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-line-strong bg-white/50 px-4 py-7 text-sm text-ink-soft transition-colors hover:border-cherry-soft hover:bg-white"
            >
              <ImagePlus size={22} className="text-cherry-soft" />
              {photoBusy ? 'Preparing photo…' : 'Upload a photo'}
              <span className="text-xs text-ink-faint">Optional · you can sample the colour from it</span>
            </button>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="sr-only"
            aria-label="Choose bottle photo"
            onChange={(e) => void handleFile(e.target.files?.[0])}
          />
          {photoError && <p className="mt-1.5 text-xs text-[#9e2c3a]">{photoError}</p>}
        </div>
      </div>

      {/* Right column: details */}
      <div className="space-y-4">
        {error && (
          <p role="alert" className="rounded-xl bg-[#f8e1e4] px-3 py-2 text-sm text-[#82222f]">
            {error}
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="field-label" htmlFor={`${ids}-name`}>
              Shade name <span className="text-cherry">*</span>
            </label>
            <input
              id={`${ids}-name`}
              className="field"
              value={values.name}
              onChange={(e) => set('name', e.target.value)}
              placeholder="e.g. Cherry Cordial"
              required
              maxLength={80}
            />
          </div>
          <div>
            <label className="field-label" htmlFor={`${ids}-brand`}>
              Brand
            </label>
            <input
              id={`${ids}-brand`}
              className="field"
              list={listId}
              value={values.brand}
              onChange={(e) => set('brand', e.target.value)}
              placeholder="e.g. Maison Vernis"
              maxLength={60}
            />
            <datalist id={listId}>
              {brandSuggestions.map((b) => (
                <option key={b} value={b} />
              ))}
            </datalist>
          </div>
        </div>

        <ColorField label="Bottle colour" value={values.hex} onChange={(hex) => set('hex', hex)} hint="Pick, paste a hex, or sample from the photo." />

        <fieldset>
          <legend className="field-label">Finish</legend>
          <div className="flex flex-wrap gap-1.5">
            {FINISHES.map((f) => (
              <button key={f} type="button" className="chip" aria-pressed={values.finish === f} onClick={() => set('finish', f)}>
                {FINISH_LABELS[f]}
              </button>
            ))}
          </div>
        </fieldset>

        {supportsSecondary && (
          <div className="rounded-2xl bg-cream/70 p-3 ring-1 ring-line">
            <label className="flex items-center gap-2 text-sm text-ink-soft">
              <input
                type="checkbox"
                checked={values.useSecondary}
                onChange={(e) => set('useSecondary', e.target.checked)}
                className="size-4 accent-[var(--color-cherry)]"
              />
              {values.finish === 'thermal'
                ? 'Add the warm-state colour'
                : values.finish === 'magnetic'
                  ? 'Add the magnetic flash colour'
                  : 'Add a sparkle / shift colour'}
            </label>
            {values.useSecondary && (
              <div className="mt-3">
                <ColorField label="Secondary colour" value={values.secondaryHex} onChange={(hex) => set('secondaryHex', hex)} />
              </div>
            )}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
          <fieldset>
            <legend className="field-label">Opacity</legend>
            <div className="flex flex-wrap gap-1.5">
              {OPACITY_LEVELS.map((o) => (
                <button key={o} type="button" className="chip" aria-pressed={values.opacity === o} onClick={() => set('opacity', o)}>
                  {OPACITY_LABELS[o]}
                </button>
              ))}
            </div>
          </fieldset>
          <div>
            <span className="field-label" id={`${ids}-coats`}>
              Coats
            </span>
            <div className="inline-flex items-center rounded-full border border-line-strong bg-white/80" role="group" aria-labelledby={`${ids}-coats`}>
              <button type="button" className="p-2.5 text-ink-soft hover:text-cherry disabled:opacity-30" aria-label="Fewer coats" disabled={values.coats <= 1} onClick={() => set('coats', values.coats - 1)}>
                <Minus size={15} />
              </button>
              <output className="w-6 text-center font-medium tabular-nums" aria-live="polite">
                {values.coats}
              </output>
              <button type="button" className="p-2.5 text-ink-soft hover:text-cherry disabled:opacity-30" aria-label="More coats" disabled={values.coats >= 6} onClick={() => set('coats', values.coats + 1)}>
                <Plus size={15} />
              </button>
            </div>
          </div>
        </div>

        <div>
          <label className="field-label" htmlFor={`${ids}-notes`}>
            Notes
          </label>
          <textarea
            id={`${ids}-notes`}
            className="field min-h-24 resize-y"
            value={values.notes}
            onChange={(e) => set('notes', e.target.value)}
            placeholder="Application tips, where you bought it, what it pairs with…"
            maxLength={2000}
          />
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-ink-soft">
          <input type="checkbox" className="peer sr-only" checked={values.favourite} onChange={(e) => set('favourite', e.target.checked)} />
          <span className="inline-flex size-8 items-center justify-center rounded-full ring-1 ring-line-strong transition-colors peer-checked:bg-ballet-soft peer-checked:text-cherry peer-focus-visible:ring-2 peer-focus-visible:ring-cherry">
            <Heart size={16} fill={values.favourite ? 'currentColor' : 'none'} />
          </span>
          Favourite
        </label>
      </div>
    </form>
  )
}
