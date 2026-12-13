import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'

/**
 * Camera lifecycle for Try-On.
 * - Starts only on an explicit call (a button press), never on page load.
 * - Stops on: stop(), unmount, the page becoming hidden, or the track ending.
 * - Errors are mapped to a small set of kinds with user-facing explanations.
 * Frames never leave the device: the stream is only attached to a local <video>.
 */

export type Facing = 'user' | 'environment'
export type CameraErrorKind = 'insecure' | 'unsupported' | 'denied' | 'not-found' | 'in-use' | 'ended' | 'unknown'
export type CameraStatus = 'idle' | 'starting' | 'live' | 'paused-hidden' | 'error'

export interface CameraState {
  status: CameraStatus
  error: CameraErrorKind | null
  facing: Facing
  canFlip: boolean
}

export const CAMERA_ERROR_TEXT: Record<CameraErrorKind, { title: string; body: string }> = {
  insecure: { title: 'The camera needs a secure connection', body: 'Browsers only allow camera access on HTTPS (or localhost). Open Tint&Tonic over https:// to use the live camera.' },
  unsupported: { title: 'This browser can’t share a camera', body: 'Camera access isn’t available here. Try a current Safari, Chrome, Edge or Firefox, or use a photo instead.' },
  denied: { title: 'Camera permission was blocked', body: 'Allow camera access for this site in your browser’s settings (the camera icon in the address bar, or Settings → Safari → Camera on iPhone), then try again.' },
  'not-found': { title: 'No camera found', body: 'No camera matching the request is connected. Plug one in, or use a photo instead.' },
  'in-use': { title: 'The camera is busy', body: 'Another app or tab may be using it. Close it and try again.' },
  ended: { title: 'The camera stopped', body: 'The camera was disconnected or access was revoked.' },
  unknown: { title: 'The camera couldn’t start', body: 'Something went wrong starting the camera. Try again, or use a photo instead.' },
}

export function classifyCameraError(err: unknown): CameraErrorKind {
  const name = (err as { name?: string })?.name ?? ''
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') return 'denied'
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError') return 'not-found'
  if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') return 'in-use'
  return 'unknown'
}

export function useCamera(videoRef: RefObject<HTMLVideoElement | null>) {
  const [state, setState] = useState<CameraState>({ status: 'idle', error: null, facing: 'user', canFlip: false })
  const streamRef = useRef<MediaStream | null>(null)
  const requestId = useRef(0)
  const mounted = useRef(true)

  const release = useCallback(() => {
    requestId.current++ // invalidates any getUserMedia still in flight
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    const v = videoRef.current
    if (v) {
      v.pause()
      v.srcObject = null
    }
  }, [videoRef])

  const stop = useCallback(() => {
    release()
    if (mounted.current) setState((s) => ({ ...s, status: 'idle', error: null }))
  }, [release])

  const start = useCallback(
    async (facing: Facing = state.facing) => {
      release()
      const id = ++requestId.current
      if (typeof window !== 'undefined' && window.isSecureContext === false) {
        setState((s) => ({ ...s, status: 'error', error: 'insecure' }))
        return
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        setState((s) => ({ ...s, status: 'error', error: 'unsupported' }))
        return
      }
      setState((s) => ({ ...s, status: 'starting', error: null, facing }))
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 } },
        })
        if (id !== requestId.current || !mounted.current) {
          // the user left or pressed stop while the permission prompt was open
          stream.getTracks().forEach((t) => t.stop())
          return
        }
        streamRef.current = stream
        stream.getVideoTracks()[0]?.addEventListener('ended', () => {
          if (streamRef.current === stream && mounted.current) {
            release()
            setState((s) => ({ ...s, status: 'error', error: 'ended' }))
          }
        })
        const v = videoRef.current
        if (v) {
          v.muted = true
          v.playsInline = true
          v.srcObject = stream
          await v.play().catch(() => {})
        }
        let canFlip = false
        try {
          const devices = await navigator.mediaDevices.enumerateDevices()
          canFlip = devices.filter((d) => d.kind === 'videoinput').length > 1
        } catch {
          /* not fatal */
        }
        if (id === requestId.current && mounted.current) setState({ status: 'live', error: null, facing, canFlip })
      } catch (err) {
        if (id !== requestId.current || !mounted.current) return
        setState((s) => ({ ...s, status: 'error', error: classifyCameraError(err) }))
      }
    },
    [release, state.facing, videoRef],
  )

  const flip = useCallback(() => start(state.facing === 'user' ? 'environment' : 'user'), [start, state.facing])

  // Stop when the page is hidden (tab switch, phone locked); resume needs a deliberate tap.
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden && streamRef.current) {
        release()
        setState((s) => ({ ...s, status: 'paused-hidden' }))
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [release])

  // Always stop on unmount (leaving Try-On)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      release()
    }
  }, [release])

  return { ...state, start, stop, flip, stream: () => streamRef.current }
}
