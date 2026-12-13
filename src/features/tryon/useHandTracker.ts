import { useCallback, useEffect, useRef, useState } from 'react'
import type { HandTracker, RunningMode, TrackerConfig } from '../../lib/tryon/handTracker'
import type { TryOnDelegate } from '../../lib/preferences'

export type TrackerStatus = 'idle' | 'loading' | 'ready' | 'error'

/** DEV-only: `?simulateGpuFailure=1` makes every GPU attempt fail (to exercise the CPU fallback). */
const simulateGpuFailure = () => import.meta.env.DEV && new URLSearchParams(window.location.search).has('simulateGpuFailure')

/**
 * Loads the hand tracker on demand (when the camera starts or a photo is chosen), so the
 * MediaPipe chunk, runtime and model are only fetched if Try-On is actually used.
 * The loader module itself is imported dynamically too.
 */
export function useHandTracker(mode: RunningMode, preference: TryOnDelegate) {
  const [status, setStatus] = useState<TrackerStatus>('idle')
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<{ delegate: 'GPU' | 'CPU'; fallbackReason: string | null } | null>(null)
  const trackerRef = useRef<HandTracker | null>(null)
  const loading = useRef<Promise<HandTracker | null> | null>(null)
  const prefRef = useRef(preference)

  const close = useCallback(() => {
    trackerRef.current?.close()
    trackerRef.current = null
    loading.current = null
  }, [])

  const load = useCallback(async (): Promise<HandTracker | null> => {
    if (trackerRef.current) return trackerRef.current
    if (loading.current) return loading.current
    setStatus('loading')
    setError(null)
    loading.current = (async () => {
      try {
        const { createHandTracker } = await import('../../lib/tryon/handTracker')
        const config: TrackerConfig = { mode, preference: prefRef.current, simulateGpuFailure: simulateGpuFailure() }
        const tracker = await createHandTracker(config)
        trackerRef.current = tracker
        setInfo({ delegate: tracker.delegate, fallbackReason: tracker.fallbackReason })
        setStatus('ready')
        return tracker
      } catch (err) {
        console.error(err)
        setError(err instanceof Error ? err.message : 'Hand tracking could not start.')
        setStatus('error')
        loading.current = null
        return null
      }
    })()
    return loading.current
  }, [mode])

  // A different processing preference means a new landmarker
  useEffect(() => {
    if (prefRef.current === preference) return
    prefRef.current = preference
    if (trackerRef.current || loading.current) {
      close()
      setStatus('idle')
      void load()
    }
  }, [preference, close, load])

  useEffect(() => close, [close])

  /** The tracker may switch GPU → CPU mid-session; call to refresh the label. */
  const refreshInfo = useCallback(() => {
    const t = trackerRef.current
    if (t) setInfo((prev) => (prev?.delegate === t.delegate && prev.fallbackReason === t.fallbackReason ? prev : { delegate: t.delegate, fallbackReason: t.fallbackReason }))
  }, [])

  return { status, error, info, load, trackerRef, refreshInfo, close }
}
