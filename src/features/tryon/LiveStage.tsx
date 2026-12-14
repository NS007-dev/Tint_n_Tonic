import { useEffect, useRef, useState } from 'react'
import { Camera, CameraOff, Download, Hand, LoaderCircle, Pause, RefreshCw, ScanEye, SwitchCamera } from 'lucide-react'
import { CAMERA_ERROR_TEXT, useCamera } from '../../lib/tryon/useCamera'
import { estimateNails, defaultManualRegions, type Facing as HandFacing, type NailEstimate } from '../../lib/tryon/nailGeometry'
import { NailSmoother, type SmoothedRegion } from '../../lib/tryon/smoothing'
import { canvasToPng, drawTryOnFrame, type TryOnLook } from '../../lib/tryon/overlayRender'
import type { Finger, Handedness } from '../../lib/tryon/landmarks'
import type { NailRegion } from '../../lib/tryon/calibration'
import type { TryOnPrefs } from '../../lib/preferences'
import { downloadBlob } from '../../lib/download'
import { Button } from '../../components/Button'
import { useFeedback } from '../../components/Feedback'
import { useHandTracker } from './useHandTracker'
import type { EditorInput } from './NailEditor'

export type Detection = 'waiting' | 'no-hand' | 'palm' | 'side' | 'tracking'

const DETECTION_TEXT: Record<Detection, string> = {
  waiting: 'Starting hand tracking…',
  'no-hand': 'Show the back of your hand to the camera',
  palm: 'Turn your hand so your nails face the camera',
  side: 'Turn your hand flatter towards the camera',
  tracking: 'Estimating your nails',
}

interface Props {
  look: TryOnLook | null
  strength: number
  showPolish: boolean
  onTogglePolish: () => void
  settings: TryOnPrefs
  onFreeze: (input: EditorInput) => void
}

interface FrameState {
  hands: { handedness: Handedness; estimate: NailEstimate }[]
  smoothed: (SmoothedRegion & { key: string })[]
}

export function LiveStage({ look, strength, showPolish, onTogglePolish, settings, onFreeze }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const camera = useCamera(videoRef)
  const tracker = useHandTracker('VIDEO', settings.delegate)
  const { toast } = useFeedback()
  const [detection, setDetection] = useState<Detection>('waiting')
  const [fps, setFps] = useState(0)
  const [nails, setNails] = useState(0)
  const frame = useRef<FrameState>({ hands: [], smoothed: [] })

  // Latest render inputs, read by the frame loop without restarting it
  const live = useRef({ look, strength, showPolish, settings })
  live.current = { look, strength, showPolish, settings }
  const mirror = camera.facing === 'user'

  // Load the tracker once the camera is live (first use downloads the model)
  const { load } = tracker
  useEffect(() => {
    if (camera.status === 'live') void load()
  }, [camera.status, load])

  // ---------- frame loop ----------
  useEffect(() => {
    if (camera.status !== 'live') return
    const video = videoRef.current
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d', { willReadFrequently: false })
    if (!video || !canvas || !ctx) return
    const smoother = new NailSmoother()
    let stopped = false
    let handle = 0
    let lastTs = 0
    let frames = 0
    let fpsStart = performance.now()
    let lastDetection: Detection = 'waiting'
    let lastNails = -1
    const useVfc = 'requestVideoFrameCallback' in HTMLVideoElement.prototype

    const tick = () => {
      if (stopped) return
      const vw = video.videoWidth
      const vh = video.videoHeight
      if (vw && vh) {
        if (canvas.width !== vw || canvas.height !== vh) {
          canvas.width = vw
          canvas.height = vh
        }
        let now = performance.now()
        if (now <= lastTs) now = lastTs + 1
        lastTs = now
        const { look, strength, showPolish, settings } = live.current
        const t = tracker.trackerRef.current
        let detection: Detection = t ? 'no-hand' : 'waiting'
        const entries: { key: string; region: NailRegion }[] = []
        const hands: FrameState['hands'] = []
        if (t) {
          try {
            const facings: HandFacing[] = []
            t.detectVideo(video, now).forEach((h, i) => {
              const estimate = estimateNails(h, vw, vh, { calibration: settings.calibration, ignoreFacing: settings.ignoreFacing })
              hands.push({ handedness: h.handedness, estimate })
              facings.push(estimate.facing)
              estimate.regions.forEach((r) => entries.push({ key: `${h.handedness}${i}:${r.finger}`, region: r }))
            })
            if (entries.length) detection = 'tracking'
            else if (facings.includes('side')) detection = 'side'
            else if (facings.includes('palm')) detection = 'palm'
            tracker.refreshInfo()
          } catch (err) {
            console.error('Tint&Tonic: hand detection failed', err)
          }
        }
        const smoothed = smoother.update(entries, now)
        frame.current = { hands, smoothed }
        drawTryOnFrame(ctx, video, smoothed, look, { mirror, showPolish, strength, shape: settings.shape, outlines: settings.showOutlines })
        // React state only changes when something visible changes
        if (detection !== lastDetection) setDetection((lastDetection = detection))
        if (entries.length !== lastNails) setNails((lastNails = entries.length))
        frames++
        if (now - fpsStart > 1000) {
          setFps(Math.round((frames * 1000) / (now - fpsStart)))
          frames = 0
          fpsStart = now
        }
      }
      schedule()
    }
    const schedule = () => {
      if (stopped) return
      handle = useVfc ? video.requestVideoFrameCallback(tick) : requestAnimationFrame(tick)
    }
    schedule()
    return () => {
      stopped = true
      if (useVfc) video.cancelVideoFrameCallback?.(handle)
      else cancelAnimationFrame(handle)
      setDetection('waiting')
      setFps(0)
    }
    // the loop reads live settings from a ref; it only restarts with the camera
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera.status, mirror])

  const freeze = () => {
    const video = videoRef.current
    if (!video?.videoWidth) return
    const image = document.createElement('canvas')
    image.width = video.videoWidth
    image.height = video.videoHeight
    image.getContext('2d')?.drawImage(video, 0, 0)
    // use the hand with the most nails in view
    const { hands, smoothed } = frame.current
    const bestIndex = hands.reduce((best, h, i) => (h.estimate.regions.length > (hands[best]?.estimate.regions.length ?? -1) ? i : best), 0)
    const best = hands[bestIndex]
    const regions: EditorInput['regions'] = {}
    const estimates: EditorInput['estimates'] = {}
    if (best) {
      for (const s of smoothed) {
        const [prefix, finger] = s.key.split(':') as [string, Finger]
        if (prefix === `${best.handedness}${bestIndex}` && s.alpha > 0.5) regions[finger] = s
      }
      for (const raw of best.estimate.raw) estimates[raw.finger] = { raw, handedness: best.handedness }
    }
    const found = Object.keys(regions).length
    onFreeze({
      image,
      mirror,
      regions: found ? regions : Object.fromEntries(defaultManualRegions(image.width, image.height).map((r) => [r.finger, r])),
      estimates,
      note: !found
        ? 'No nails were estimated in this frame, so outlines were placed for you to position by hand.'
        : hands.length > 1
          ? `Adjusting your ${best!.handedness === 'Right' ? 'right' : 'left'} hand (the one with the most nails in view). The other hand isn’t painted in this still.`
          : undefined,
      source: 'camera',
    })
    camera.stop() // the camera isn't needed while adjusting a still frame
  }

  const screenshot = async () => {
    const video = videoRef.current
    if (!video?.videoWidth) return
    const c = document.createElement('canvas')
    c.width = video.videoWidth
    c.height = video.videoHeight
    const ctx = c.getContext('2d')
    if (!ctx) return
    drawTryOnFrame(ctx, video, frame.current.smoothed, look, { mirror, showPolish, strength, shape: settings.shape, outlines: false })
    try {
      const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')
      downloadBlob(await canvasToPng(c), `tint-and-tonic-try-on-${stamp}.png`)
      toast('Screenshot downloaded')
    } catch {
      toast('The screenshot could not be created.', 'error')
    }
  }

  const live_ = camera.status === 'live'
  const err = camera.error ? CAMERA_ERROR_TEXT[camera.error] : null

  return (
    <div className="space-y-6">
      {/* the vanity mirror: a bulb-lit frame around the camera */}
      <div className="vanity-frame">
      <div className={`relative aspect-[4/3] w-full overflow-hidden rounded-[0.7rem] bg-[#140a10] text-[#FFF3EA] ring-1 ring-black/50 sm:aspect-video ${camera.status === 'live' ? '' : 'min-h-80'}`}>
        {/* the stream must be in the DOM and playing (iOS); it's drawn to the canvas, not shown */}
        <video ref={videoRef} playsInline muted autoPlay className="pointer-events-none absolute top-0 left-0 h-px w-px opacity-0" aria-hidden />
        <canvas ref={canvasRef} className={`absolute inset-0 h-full w-full object-contain ${live_ ? '' : 'hidden'}`} role="img" aria-label="Live camera with estimated polish" data-testid="tryon-canvas" />

        {!live_ && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center text-[#F8F1E6]">
            {camera.status === 'starting' ? (
              <>
                <LoaderCircle size={28} className="animate-spin" />
                <p className="text-sm">Waiting for camera permission…</p>
              </>
            ) : camera.status === 'error' && err ? (
              <div role="alert" className="max-w-md">
                <CameraOff size={28} className="mx-auto mb-3 text-[#FFE27A]" />
                <p className="font-display text-xl">{err.title}</p>
                <p className="mt-1 text-sm text-[#F8F1E6]/80">{err.body}</p>
                {camera.error !== 'insecure' && camera.error !== 'unsupported' && (
                  <Button className="mt-4" variant="secondary" onClick={() => void camera.start()}>
                    <RefreshCw size={16} /> Try again
                  </Button>
                )}
              </div>
            ) : camera.status === 'paused-hidden' ? (
              <div>
                <Pause size={28} className="mx-auto mb-3 text-[#FFE27A]" />
                <p className="font-display text-xl">Camera paused</p>
                <p className="mt-1 text-sm text-[#F8F1E6]/80">It switched off while the page was in the background.</p>
                <Button className="mt-4" variant="secondary" onClick={() => void camera.start()}>
                  <Camera size={16} /> Resume camera
                </Button>
              </div>
            ) : (
              <div>
                <Hand size={30} className="mx-auto mb-3 text-[#FFE27A]" />
                <p className="font-display text-2xl">See polish on your own nails</p>
                <p className="mx-auto mt-1 max-w-sm text-sm text-[#F8F1E6]/80">
                  Your camera is processed on this device and never uploaded. The first start downloads about 23 MB of hand-tracking files from this site.
                </p>
                <Button className="mt-4" onClick={() => void camera.start()}>
                  <Camera size={16} /> Start camera
                </Button>
              </div>
            )}
          </div>
        )}

        {live_ && (
          <div className="absolute inset-x-3 top-3 flex flex-wrap items-center gap-2" aria-live="polite">
            <span className="inline-flex items-center gap-1.5 mono rounded-lg bg-[#0D0A12]/80 px-2.5 py-1 text-[0.62rem] text-[#F8F1E6] backdrop-blur" data-testid="tryon-status">
              <span className="size-2 animate-pulse rounded-full bg-[#e5484d]" aria-hidden />
              {tracker.status === 'loading'
                ? 'Loading hand tracking…'
                : tracker.status === 'error'
                  ? 'Hand tracking unavailable'
                  : detection === 'tracking'
                    ? `Estimating ${nails} nail${nails === 1 ? '' : 's'}`
                    : DETECTION_TEXT[detection]}
            </span>
            {tracker.info && tracker.status === 'ready' && (
              <span className="mono rounded-lg bg-[#0D0A12]/70 px-2.5 py-1 text-[0.6rem] text-[#F8F1E6]/85 backdrop-blur" data-testid="tryon-delegate">
                {tracker.info.delegate}
                {tracker.info.fallbackReason ? ` · ${tracker.info.fallbackReason}` : ''}
                {fps ? ` · ${fps} fps` : ''}
              </span>
            )}
          </div>
        )}
        {live_ && tracker.status === 'error' && (
          <p role="alert" className="absolute inset-x-3 bottom-3 rounded-lg bg-[#0D0A12]/85 px-3 py-2 text-sm text-[#F8F1E6] backdrop-blur">
            {tracker.error} You can still use <strong>Freeze &amp; adjust</strong> or a photo and place the nails yourself.
          </p>
        )}
      </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        {live_ ? (
          <Button variant="secondary" onClick={camera.stop}>
            <CameraOff size={16} /> Camera off
          </Button>
        ) : (
          camera.status !== 'starting' && (
            <Button variant="secondary" onClick={() => void camera.start()}>
              <Camera size={16} /> Camera on
            </Button>
          )
        )}
        {live_ && camera.canFlip && (
          <Button variant="secondary" onClick={() => void camera.flip()}>
            <SwitchCamera size={16} /> {camera.facing === 'user' ? 'Rear camera' : 'Front camera'}
          </Button>
        )}
        <Button variant="secondary" aria-pressed={!showPolish} onClick={onTogglePolish} disabled={!live_}>
          {showPolish ? 'Show before' : 'Show after'}
        </Button>
        <Button variant="secondary" onClick={freeze} disabled={!live_}>
          <ScanEye size={16} /> Freeze &amp; adjust
        </Button>
        <Button onClick={() => void screenshot()} disabled={!live_} className="ml-auto">
          <Download size={16} /> Screenshot
        </Button>
      </div>
    </div>
  )
}
