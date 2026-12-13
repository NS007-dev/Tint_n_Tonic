import type { HandObservation, Handedness } from './landmarks'
import { installNetworkGuard } from './networkGuard'

/**
 * Lazy, self-hosted MediaPipe Hand Landmarker with GPU → CPU fallback.
 *
 * - `@mediapipe/tasks-vision` is imported dynamically, so it (and its 15 MB WebAssembly
 *   runtime + 7.8 MB model) only load when Try-On needs them.
 * - Runtime and model are served from /mediapipe/ (see scripts/fetch-tryon-assets.mjs):
 *   no CDN requests. The network guard is installed before anything loads.
 * - Delegate: 'auto' tries the GPU first and falls back to the CPU if creation fails, or
 *   if detection on the GPU throws later. 'gpu' and 'cpu' force a choice ('gpu' still falls
 *   back rather than leaving the user with nothing).
 */

export type DelegatePreference = 'auto' | 'gpu' | 'cpu'
export type ActiveDelegate = 'GPU' | 'CPU'
export type RunningMode = 'VIDEO' | 'IMAGE'

/** The subset of the tasks-vision API this module uses (lets tests inject a fake). */
export interface VisionModule {
  FilesetResolver: { forVisionTasks(basePath: string): Promise<unknown> }
  HandLandmarker: {
    createFromOptions(fileset: unknown, options: Record<string, unknown>): Promise<LandmarkerLike>
  }
}

interface LandmarkerLike {
  detectForVideo(source: TexImageSource, timestampMs: number): RawResult
  detect(source: TexImageSource): RawResult
  close(): void
}

interface RawResult {
  landmarks: { x: number; y: number; z?: number }[][]
  handedness?: { categoryName: string; score: number }[][]
  handednesses?: { categoryName: string; score: number }[][]
}

export interface TrackerConfig {
  preference?: DelegatePreference
  mode?: RunningMode
  /** Base URL of the self-hosted assets (default: Vite BASE_URL + 'mediapipe/') */
  assetBase?: string
  loadVision?: () => Promise<VisionModule>
  /** DEV-only test hook: make every GPU attempt fail */
  simulateGpuFailure?: boolean
}

export interface HandTracker {
  readonly delegate: ActiveDelegate
  /** Why the CPU is in use when the GPU was wanted (for the status line) */
  readonly fallbackReason: string | null
  detectVideo(source: TexImageSource, timestampMs: number): HandObservation[]
  detectImage(source: TexImageSource): HandObservation[]
  close(): void
}

export class TrackerLoadError extends Error {
  constructor(message: string, readonly detail?: unknown) {
    super(message)
    this.name = 'TrackerLoadError'
  }
}

const defaultBase = () => `${(import.meta.env?.BASE_URL ?? '/').replace(/\/?$/, '/')}mediapipe/`
const defaultLoad = () => import('@mediapipe/tasks-vision') as unknown as Promise<VisionModule>

export function toObservations(result: RawResult): HandObservation[] {
  const hands = result.handedness ?? result.handednesses ?? []
  return result.landmarks.map((landmarks, i) => {
    const cat = hands[i]?.[0]
    return {
      landmarks,
      handedness: (cat?.categoryName === 'Left' ? 'Left' : 'Right') as Handedness,
      score: cat?.score ?? 0,
    }
  })
}

export async function createHandTracker(config: TrackerConfig = {}): Promise<HandTracker> {
  installNetworkGuard()
  const preference = config.preference ?? 'auto'
  const mode = config.mode ?? 'VIDEO'
  const base = config.assetBase ?? defaultBase()
  let vision: VisionModule
  let fileset: unknown
  try {
    vision = await (config.loadVision ?? defaultLoad)()
    fileset = await vision.FilesetResolver.forVisionTasks(`${base}wasm`)
  } catch (err) {
    throw new TrackerLoadError('The hand-tracking runtime could not be loaded.', err)
  }

  const make = async (delegate: ActiveDelegate) => {
    if (delegate === 'GPU' && config.simulateGpuFailure) throw new Error('Simulated GPU failure')
    return vision.HandLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: `${base}models/hand_landmarker.task`, delegate },
      runningMode: mode,
      numHands: 2,
      minHandDetectionConfidence: 0.5,
      minHandPresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    })
  }

  let delegate: ActiveDelegate = preference === 'cpu' ? 'CPU' : 'GPU'
  let fallbackReason: string | null = null
  let landmarker: LandmarkerLike
  try {
    landmarker = await make(delegate)
  } catch (gpuErr) {
    if (delegate === 'CPU') throw new TrackerLoadError('Hand tracking could not start.', gpuErr)
    try {
      delegate = 'CPU'
      fallbackReason = 'GPU unavailable, using CPU'
      landmarker = await make('CPU')
    } catch (cpuErr) {
      throw new TrackerLoadError('Hand tracking could not start on this device.', cpuErr)
    }
  }

  let switching: Promise<void> | null = null
  /** A GPU failure mid-session: swap to a CPU landmarker (async; frames are skipped meanwhile). */
  const fallBackToCpu = (err: unknown) => {
    if (delegate === 'CPU' || switching) return
    console.warn('Tint&Tonic: GPU hand tracking failed, switching to CPU', err)
    switching = make('CPU')
      .then((cpu) => {
        try {
          landmarker.close()
        } catch {
          /* ignore */
        }
        landmarker = cpu
        delegate = 'CPU'
        fallbackReason = 'GPU stopped working, switched to CPU'
      })
      .finally(() => {
        switching = null
      })
  }

  const run = (fn: () => RawResult): HandObservation[] => {
    if (switching) return []
    try {
      if (config.simulateGpuFailure && delegate === 'GPU') throw new Error('Simulated GPU failure')
      return toObservations(fn())
    } catch (err) {
      if (delegate === 'GPU') {
        fallBackToCpu(err)
        return []
      }
      throw err
    }
  }

  return {
    get delegate() {
      return delegate
    },
    get fallbackReason() {
      return fallbackReason
    },
    detectVideo: (source, ts) => run(() => landmarker.detectForVideo(source, ts)),
    detectImage: (source) => run(() => landmarker.detect(source)),
    close: () => {
      try {
        landmarker.close()
      } catch {
        /* already closed */
      }
    },
  }
}
