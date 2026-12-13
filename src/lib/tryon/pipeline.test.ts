import { afterEach, describe, expect, it, vi } from 'vitest'
import { NailSmoother, OneEuroFilter, HOLD_MS, FADE_MS } from './smoothing'
import { FINISH_LOOK, boxBlur, shadeNail } from './relight'
import { nailOutlineLocal, pointInPolygon } from './nailOutline'
import { BLOCKED_HOSTS, blockedRequestCount, installNetworkGuard, isBlockedRequest } from './networkGuard'
import { createHandTracker, toObservations, TrackerLoadError, type VisionModule } from './handTracker'
import { defaultCalibration, sanitizeCalibration } from './calibration'
import { lookForCombination, lookForPolish } from './overlayRender'
import { DEFAULT_PREFERENCES, resetPreferencesForTests, sanitizeTryOn, setPreferences } from '../preferences'
import type { Combination, Polish } from '../../data/types'
import rightHands from './__fixtures__/right_hands.json'

// ---------------- smoothing ----------------
describe('smoothing', () => {
  const region = (cx: number) => ({ finger: 'index' as const, cx, cy: 50, angle: 0, width: 10, length: 14, confidence: 1 })

  it('One Euro filter damps jitter but follows real movement', () => {
    const f = new OneEuroFilter()
    let t = 0
    const out: number[] = []
    for (let i = 0; i < 60; i++) out.push(f.filter(100 + (i % 2 ? 2 : -2), (t += 33)))
    const spread = Math.max(...out.slice(20)) - Math.min(...out.slice(20))
    expect(spread).toBeLessThan(2.5) // raw spread is 4
    for (let i = 0; i < 30; i++) f.filter(200, (t += 33))
    expect(f.filter(200, (t += 33))).toBeGreaterThan(195)
  })

  it('holds a lost nail briefly, fades it, then drops it', () => {
    const s = new NailSmoother()
    s.update([{ key: 'R0:index', region: region(10) }], 0)
    expect(s.update([], HOLD_MS - 10)[0].alpha).toBe(1)
    const fading = s.update([], HOLD_MS + FADE_MS / 2)[0].alpha
    expect(fading).toBeGreaterThan(0.3)
    expect(fading).toBeLessThan(0.7)
    expect(s.update([], HOLD_MS + FADE_MS + 10)).toEqual([])
  })

  it('smooths angles across the ±π wrap without spinning', () => {
    const s = new NailSmoother()
    s.update([{ key: 'k', region: { ...region(0), angle: Math.PI - 0.01 } }], 0)
    const out = s.update([{ key: 'k', region: { ...region(0), angle: -Math.PI + 0.01 } }], 33)
    expect(Math.abs(Math.abs(out[0].angle) - Math.PI)).toBeLessThan(0.05)
  })
})

// ---------------- shading (shadeNail) ----------------
describe('shadeNail (lighting, curvature and finish on the painted polish)', () => {
  // a 48×56 upright nail patch with the real natural outline as the mask
  const w = 48
  const h = 56
  const nail = { cx: w / 2, cy: h / 2, halfWidth: 19, halfLength: 23 }
  const outline = nailOutlineLocal(38, 46, 'oval', 'index').map(([x, y]) => [x + w / 2, y + h / 2] as const)
  const makeMask = () => {
    const m = new Uint8ClampedArray(w * h * 4)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (pointInPolygon(x + 0.5, y + 0.5, outline)) m[(y * w + x) * 4 + 3] = 255
    return m
  }
  const fill = (f: (x: number, y: number) => [number, number, number]) => {
    const d = new Uint8ClampedArray(w * h * 4)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const [r, g, b] = f(x, y)
        d.set([r, g, b, 255], (y * w + x) * 4)
      }
    return d
  }
  const polish = () => fill(() => [190, 30, 60])
  const run = (original: Uint8ClampedArray, topCoat: 'glossy' | 'none' | 'matte' = 'none', strength = 1) => {
    const out = new Uint8ClampedArray(w * h * 4)
    shadeNail(original, polish(), makeMask(), out, { topCoat, strength, width: w, height: h, nail })
    return out
  }
  const at = (d: Uint8ClampedArray, x: number, y: number, c = 0) => d[(y * w + x) * 4 + c]
  const insideIdx = () => {
    const m = makeMask()
    const idx: number[] = []
    for (let p = 0; p < w * h; p++) if (m[p * 4 + 3] === 255) idx.push(p)
    return idx
  }
  const flat = fill(() => [170, 140, 140])

  it('never paints outside the nail outline, and alpha never exceeds the outline\'s own coverage', () => {
    for (const tc of ['glossy', 'none', 'matte'] as const) {
      const out = run(flat, tc)
      const m = makeMask()
      for (let i = 3; i < out.length; i += 4) expect(out[i]).toBeLessThanOrEqual(m[i])
    }
  })

  it('feathers inwards: edge pixels are softer than the interior', () => {
    const out = run(flat)
    let x = 0
    while (makeMask()[(28 * w + x) * 4 + 3] === 0) x++ // first inside pixel on a middle row
    expect(at(out, x, 28, 3)).toBeLessThan(200)
    expect(at(out, w / 2, 28, 3)).toBe(255)
  })

  it('strength scales opacity', () => {
    expect(at(run(flat, 'none', 0.5), w / 2, 28, 3)).toBe(127)
  })

  it('removes nail texture (no blotches) but keeps the broad lighting', () => {
    // a noisy checkerboard nail, brighter on the right half
    const noisy = fill((x, y) => {
      const base = x > w / 2 ? 175 : 125
      const v = base + ((x + y) % 2 ? 35 : -35)
      return [v, v * 0.85, v * 0.85]
    })
    const out = run(noisy)
    // neighbouring pixels differ by ±35 in the camera image but almost not at all in the polish
    let maxStep = 0
    for (let x = 10; x < 20; x++) maxStep = Math.max(maxStep, Math.abs(at(out, x, 26) - at(out, x + 1, 26)))
    expect(maxStep).toBeLessThan(6)
    // the lit side stays lighter (compare mirror-image positions so curvature cancels)
    expect(at(out, w / 2 + 8, 30)).toBeGreaterThan(at(out, w / 2 - 9, 30) + 8)
  })

  it('adds curvature: the plate darkens towards the sidewalls', () => {
    const out = run(flat, 'matte') // matte: no highlight in the way
    expect(at(out, w / 2 + 16, 30)).toBeLessThan(at(out, w / 2, 30) - 5)
  })

  it('makes glossy, no top coat and matte visibly different', () => {
    const stats = (tc: 'glossy' | 'none' | 'matte') => {
      const out = run(flat, tc)
      const vals = insideIdx().map((p) => out[p * 4 + 1]) // green: red is near 255 already
      return { max: Math.max(...vals), range: Math.max(...vals) - Math.min(...vals) }
    }
    const g = stats('glossy')
    const n = stats('none')
    const m = stats('matte')
    expect(g.max).toBeGreaterThan(n.max + 15) // stronger, sharper highlight
    expect(n.max).toBeGreaterThan(m.max + 10)
    expect(m.range).toBeLessThan(g.range) // matte is flatter
    expect(FINISH_LOOK.matte.highlight).toBe(0)
  })

  it('puts the highlight on the side the light comes from', () => {
    const peakX = (original: Uint8ClampedArray) => {
      const out = run(original, 'glossy')
      let best = 0
      let bx = 0
      for (let x = 0; x < w; x++) if (at(out, x, 22, 1) > best) [best, bx] = [at(out, x, 22, 1), x]
      return bx
    }
    expect(peakX(fill((x) => [100 + x * 2, 90 + x * 2, 90 + x * 2]))).toBeGreaterThan(w / 2)
    expect(peakX(fill((x) => [200 - x * 2, 190 - x * 2, 190 - x * 2]))).toBeLessThan(w / 2)
  })

  it('lets genuine camera glints through on glossy but not matte', () => {
    const glint = fill((x, y) => (Math.abs(x - 30) < 2 && Math.abs(y - 30) < 2 ? [255, 255, 255] : [150, 120, 120]))
    expect(at(run(glint, 'glossy'), 30, 30, 1)).toBeGreaterThan(at(run(glint, 'matte'), 30, 30, 1) + 60)
  })

  it('box blur keeps a constant field constant', () => {
    const src = new Float32Array(30).fill(0.4)
    for (const v of boxBlur(src, 6, 5, 2)) expect(v).toBeCloseTo(0.4, 6)
  })
})

// ---------------- network guard ----------------
describe('network guard', () => {
  it('blocks MediaPipe telemetry but nothing else', async () => {
    const real = vi.fn(async () => new Response('ok'))
    globalThis.fetch = real as unknown as typeof fetch
    installNetworkGuard()
    expect(isBlockedRequest('https://odml.pa.googleapis.com/v1/log')).toBe(true)
    expect(isBlockedRequest('/mediapipe/models/hand_landmarker.task')).toBe(false)
    const before = blockedRequestCount()
    await expect(fetch('https://odml.pa.googleapis.com/v1/log', { method: 'POST' })).rejects.toThrow(/privacy guard/)
    expect(blockedRequestCount()).toBe(before + 1)
    await fetch('/mediapipe/wasm/vision_wasm_internal.wasm')
    expect(real).toHaveBeenCalledTimes(1)
    expect(BLOCKED_HOSTS).toContain('odml.pa.googleapis.com')
  })
})

// ---------------- hand tracker: self-hosting + GPU → CPU fallback ----------------
function fakeVision(behaviour: { gpuCreate?: 'ok' | 'fail'; gpuDetect?: 'ok' | 'throw'; cpuCreate?: 'ok' | 'fail' }) {
  const calls: { delegate: string; options: Record<string, unknown> }[] = []
  const filesets: string[] = []
  const result = { landmarks: [rightHands.hands[0].landmarks], handedness: [[{ categoryName: 'Right', score: 0.9 }]] }
  const vision: VisionModule = {
    FilesetResolver: { forVisionTasks: async (base: string) => (filesets.push(base), { base }) },
    HandLandmarker: {
      createFromOptions: async (_f, options) => {
        const delegate = (options.baseOptions as { delegate: string }).delegate
        calls.push({ delegate, options })
        if (delegate === 'GPU' && behaviour.gpuCreate === 'fail') throw new Error('WebGL unavailable')
        if (delegate === 'CPU' && behaviour.cpuCreate === 'fail') throw new Error('no wasm')
        return {
          detectForVideo: () => {
            if (delegate === 'GPU' && behaviour.gpuDetect === 'throw') throw new Error('GL context lost')
            return result
          },
          detect: () => result,
          close: vi.fn(),
        }
      },
    },
  }
  return { vision, calls, filesets }
}

describe('hand tracker', () => {
  it('loads only self-hosted runtime and model files (no CDN)', async () => {
    const { vision, calls, filesets } = fakeVision({})
    await createHandTracker({ loadVision: async () => vision, assetBase: '/mediapipe/' })
    expect(filesets).toEqual(['/mediapipe/wasm'])
    expect((calls[0].options.baseOptions as { modelAssetPath: string }).modelAssetPath).toBe('/mediapipe/models/hand_landmarker.task')
    expect(calls[0].options).toMatchObject({ runningMode: 'VIDEO', numHands: 2 })
  })

  it('uses the GPU when it works', async () => {
    const { vision } = fakeVision({ gpuCreate: 'ok' })
    const t = await createHandTracker({ loadVision: async () => vision })
    expect(t.delegate).toBe('GPU')
    expect(t.fallbackReason).toBeNull()
    expect(t.detectVideo({} as TexImageSource, 1)).toHaveLength(1)
  })

  it('falls back to the CPU when the GPU delegate cannot be created', async () => {
    const { vision, calls } = fakeVision({ gpuCreate: 'fail' })
    const t = await createHandTracker({ loadVision: async () => vision })
    expect(calls.map((c) => c.delegate)).toEqual(['GPU', 'CPU'])
    expect(t.delegate).toBe('CPU')
    expect(t.fallbackReason).toMatch(/GPU unavailable/)
  })

  it('switches to the CPU when GPU detection fails mid-session', async () => {
    const { vision, calls } = fakeVision({ gpuCreate: 'ok', gpuDetect: 'throw' })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const t = await createHandTracker({ loadVision: async () => vision })
    expect(t.detectVideo({} as TexImageSource, 1)).toEqual([]) // frame skipped, not a crash
    await vi.waitFor(() => expect(t.delegate).toBe('CPU'))
    expect(t.fallbackReason).toMatch(/switched to CPU/)
    expect(t.detectVideo({} as TexImageSource, 2)).toHaveLength(1)
    expect(calls.map((c) => c.delegate)).toEqual(['GPU', 'CPU'])
    warn.mockRestore()
  })

  it('"cpu" preference never touches the GPU', async () => {
    const { vision, calls } = fakeVision({})
    const t = await createHandTracker({ loadVision: async () => vision, preference: 'cpu' })
    expect(calls.map((c) => c.delegate)).toEqual(['CPU'])
    expect(t.delegate).toBe('CPU')
  })

  it('the DEV simulateGpuFailure hook forces the fallback path', async () => {
    const { vision } = fakeVision({})
    const t = await createHandTracker({ loadVision: async () => vision, simulateGpuFailure: true })
    expect(t.delegate).toBe('CPU')
  })

  it('reports a clear error when nothing can load', async () => {
    const { vision } = fakeVision({ gpuCreate: 'fail', cpuCreate: 'fail' })
    await expect(createHandTracker({ loadVision: async () => vision })).rejects.toThrow(TrackerLoadError)
    await expect(createHandTracker({ loadVision: async () => Promise.reject(new Error('offline')) })).rejects.toThrow(/runtime could not be loaded/)
  })

  it('maps MediaPipe results to observations', () => {
    const obs = toObservations({ landmarks: [[{ x: 0.1, y: 0.2 }]], handedness: [[{ categoryName: 'Left', score: 0.8 }]] })
    expect(obs).toEqual([{ landmarks: [{ x: 0.1, y: 0.2 }], handedness: 'Left', score: 0.8 }])
  })
})

// ---------------- looks reuse the Phase 3 engine ----------------
describe('try-on looks come from the layering engine', () => {
  const polish: Polish = { id: 'p', brand: '', name: 'Sheer pink', hex: '#F06A9A', finish: 'sheer', opacity: 'sheer', coats: 3, notes: '', favourite: false, isDemo: false, createdAt: 1, updatedAt: 1 }
  it('a polish becomes a one-layer stack with its own coats and finish override', () => {
    const look = lookForPolish(polish, { finish: 'shimmer', topCoat: 'matte' })
    expect(look.topCoat).toBe('matte')
    expect(look.layers[0]).toMatchObject({ finish: 'shimmer', drawn: true })
    expect(look.layers[0].layer.coats).toBe(3)
  })
  it('a combination keeps its layers and top coat; missing polishes are skipped', () => {
    const c: Combination = {
      id: 'c',
      name: 'C',
      favourite: false,
      notes: '',
      topCoat: 'glossy',
      createdAt: 1,
      updatedAt: 1,
      layers: [
        { polishId: 'p', opacity: 1, coats: 2, finish: 'sheer', visible: true },
        { polishId: 'gone', opacity: 1, coats: 1, finish: 'glitter', visible: true },
      ],
    }
    const look = lookForCombination(c, (id) => (id === 'p' ? polish : undefined))
    expect(look.topCoat).toBe('glossy')
    expect(look.layers.map((l) => l.drawn)).toEqual([true, false])
  })
})

// ---------------- preferences (calibration persistence) ----------------
describe('try-on preferences', () => {
  afterEach(() => resetPreferencesForTests())
  it('sanitises untrusted calibration and settings', () => {
    const t = sanitizeTryOn({ shape: 'blob' as never, delegate: 'quantum' as never, calibration: { index: { width: 99, rotation: 'x' } } as never })
    expect(t.shape).toBe('oval')
    expect(t.delegate).toBe('auto')
    expect(t.calibration.index).toEqual({ width: 1.6, length: 1, along: 0, across: 0, rotation: 0 })
    expect(sanitizeCalibration(null)).toEqual(defaultCalibration())
  })
  it('persists calibration in localStorage', () => {
    setPreferences({ tryOn: { ...DEFAULT_PREFERENCES.tryOn, calibration: { ...defaultCalibration(), ring: { width: 1.2, length: 1, along: 0, across: 0, rotation: 5 } } } })
    resetPreferencesForTests()
    const stored = JSON.parse(localStorage.getItem('tt.preferences.v1')!)
    expect(stored.tryOn.calibration.ring).toEqual({ width: 1.2, length: 1, along: 0, across: 0, rotation: 5 })
  })
})
