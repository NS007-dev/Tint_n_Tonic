import { useEffect, useRef, useState } from 'react'
import { ImageUp, Info, ShieldCheck } from 'lucide-react'
import { useStudioData } from '../../data/StudioDataProvider'
import { usePreferences } from '../../lib/preferences'
import { loadImageFromBlob } from '../../lib/image'
import { estimateNails, defaultManualRegions } from '../../lib/tryon/nailGeometry'
import type { HandObservation } from '../../lib/tryon/landmarks'
import { PageHeader } from '../../app/PageHeader'
import { Button } from '../../components/Button'
import { useFeedback } from '../../components/Feedback'
import { CalibrationPanel, useTryOnPrefs } from './CalibrationPanel'
import { LiveStage } from './LiveStage'
import { LookPicker, firstChoice, useLook, type LookChoice } from './LookPicker'
import { NailEditor, type EditorInput } from './NailEditor'
import { useHandTracker } from './useHandTracker'

const MAX_PHOTO_SIDE = 1600

/** Turns a chosen photo into editor input, estimating nails if hand tracking is available. */
async function photoToEditorInput(file: File, detect: (img: HTMLCanvasElement) => Promise<HandObservation[] | null>, calibration: Parameters<typeof estimateNails>[3]): Promise<EditorInput> {
  if (!file.type.startsWith('image/')) throw new Error('That file isn’t an image.')
  const img = await loadImageFromBlob(file).catch(() => {
    throw new Error('That image couldn’t be opened. Try a JPEG or PNG.')
  })
  const scale = Math.min(1, MAX_PHOTO_SIDE / Math.max(img.naturalWidth, img.naturalHeight))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(img.naturalWidth * scale)
  canvas.height = Math.round(img.naturalHeight * scale)
  canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height)

  const hands = await detect(canvas)
  const W = canvas.width
  const H = canvas.height
  const defaults = Object.fromEntries(defaultManualRegions(W, H).map((r) => [r.finger, r]))
  if (hands === null) {
    return { image: canvas, mirror: false, regions: defaults, estimates: {}, source: 'photo', note: 'Hand tracking isn’t available, so outlines were placed for you to position by hand.' }
  }
  const estimates = hands.map((h) => ({ h, e: estimateNails(h, W, H, calibration) })).sort((a, b) => b.e.regions.length - a.e.regions.length)
  const best = estimates[0]
  if (!best || !best.e.regions.length) {
    const why = !hands.length ? 'No hand was found in this photo' : best?.e.facing === 'palm' ? 'The palm seems to face the camera in this photo' : 'The nails couldn’t be estimated in this photo'
    return { image: canvas, mirror: false, regions: defaults, estimates: {}, source: 'photo', note: `${why}, so outlines were placed for you to position by hand.` }
  }
  return {
    image: canvas,
    mirror: false,
    regions: Object.fromEntries(best.e.regions.map((r) => [r.finger, r])),
    estimates: Object.fromEntries(best.e.raw.map((r) => [r.finger, { raw: r, handedness: best.h.handedness }])),
    source: 'photo',
  }
}

export function TryOnPage() {
  const { polishes, status } = useStudioData()
  const [prefs] = usePreferences()
  const [tryOn, setTryOn] = useTryOnPrefs()
  const { toast } = useFeedback()
  const [choice, setChoice] = useState<LookChoice | null>(null)
  const [intensity, setIntensity] = useState(0.92)
  const [showPolish, setShowPolish] = useState(true)
  const [panel, setPanel] = useState<'look' | 'fit'>('look')
  const [editor, setEditor] = useState<EditorInput | null>(null)
  const [photoBusy, setPhotoBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const photoTracker = useHandTracker('IMAGE', tryOn.delegate)
  const { look, label } = useLook(choice)

  // Default to a polish from the stash (own bottles first)
  useEffect(() => {
    if (!choice && status === 'ready') setChoice(firstChoice(polishes, prefs.showDemo))
  }, [choice, status, polishes, prefs.showDemo])

  const openPhoto = async (file: File | undefined) => {
    if (!file) return
    setPhotoBusy(true)
    try {
      const input = await photoToEditorInput(
        file,
        async (canvas) => {
          const t = await photoTracker.load()
          return t ? t.detectImage(canvas) : null
        },
        { calibration: tryOn.calibration, ignoreFacing: tryOn.ignoreFacing },
      )
      setEditor(input)
    } catch (err) {
      toast(err instanceof Error ? err.message : 'That photo couldn’t be used.', 'error')
    } finally {
      setPhotoBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Signature feature"
        title="Try-On Studio"
        subtitle="Preview polishes and Lab combinations on your own nails, live through your camera or on a photo."
      />

      <p className="flex gap-2.5 rounded-2xl bg-lilac-soft/60 px-4 py-3 text-sm leading-relaxed text-ink-soft ring-1 ring-lilac" data-testid="estimate-notice">
        <Info size={17} className="mt-0.5 shrink-0 text-cherry-soft" />
        <span>
          <strong className="font-medium text-ink">Nail areas are estimated, not detected.</strong> Hand tracking finds your finger joints, not the edges of your nails, so each nail is
          placed from finger geometry and kept a little small to avoid painting skin. Fine-tune it in <em>Fit</em>, or freeze a frame and adjust each nail by hand. Colours are a
          visual approximation.
        </span>
      </p>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)] lg:items-start">
        <section aria-label={editor ? 'Adjust nails' : 'Camera'} className="space-y-4">
          {editor ? (
            <NailEditor
              input={editor}
              look={look}
              strength={intensity}
              shape={tryOn.shape}
              showPolish={showPolish}
              onSaveCalibration={(patch) => setTryOn({ calibration: { ...tryOn.calibration, ...patch } })}
              onExit={() => setEditor(null)}
              exitLabel={editor.source === 'camera' ? 'Back to live camera' : 'Close photo'}
            />
          ) : (
            <LiveStage look={look} strength={intensity} showPolish={showPolish} onTogglePolish={() => setShowPolish((v) => !v)} settings={tryOn} onFreeze={setEditor} />
          )}

          {!editor && (
            <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
              <ImageUp size={22} className="shrink-0 text-cherry-soft" />
              <p className="flex-1 text-sm text-ink-soft">
                <strong className="font-medium text-ink">No camera, or prefer a photo?</strong> Use a picture of the back of your hand. Nails are estimated if possible, and you can always
                place them yourself.
              </p>
              <Button variant="secondary" onClick={() => fileRef.current?.click()} loading={photoBusy}>
                Use a photo
              </Button>
              <input ref={fileRef} type="file" accept="image/*" className="sr-only" aria-label="Choose a photo of your hand" onChange={(e) => void openPhoto(e.target.files?.[0])} />
            </div>
          )}
          {photoTracker.status === 'loading' && <p className="text-sm text-ink-soft">Loading hand tracking for the photo…</p>}
        </section>

        <aside className="card min-w-0 space-y-4 p-5 lg:sticky lg:top-24">
          <div className="grid grid-cols-2 gap-1 rounded-full bg-cream p-1 ring-1 ring-line" role="tablist" aria-label="Try-On panel">
            {(['look', 'fit'] as const).map((p) => (
              <button
                key={p}
                type="button"
                role="tab"
                aria-selected={panel === p}
                onClick={() => setPanel(p)}
                className={`rounded-full px-3 py-1.5 text-sm transition-colors ${panel === p ? 'bg-paper font-medium text-ink shadow-[var(--shadow-soft)]' : 'text-ink-soft hover:text-ink'}`}
              >
                {p === 'look' ? 'Look' : 'Fit'}
              </button>
            ))}
          </div>
          {panel === 'look' ? (
            <>
              {label && (
                <p className="text-sm text-ink-soft">
                  Trying on <span className="font-serif text-base text-ink">{label}</span>
                </p>
              )}
              <LookPicker choice={choice} onChange={setChoice} intensity={intensity} onIntensity={setIntensity} />
            </>
          ) : (
            <CalibrationPanel />
          )}
          <p className="flex items-start gap-2 border-t border-line pt-3 text-xs text-ink-faint">
            <ShieldCheck size={14} className="mt-0.5 shrink-0" />
            Camera frames and photos are processed in this browser and never uploaded. Screenshots download only when you press the button.
          </p>
        </aside>
      </div>
    </div>
  )
}
