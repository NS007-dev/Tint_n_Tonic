/**
 * Privacy guard: blocks network requests to hosts that Tint&Tonic never needs.
 *
 * @mediapipe/tasks-vision 1.4.0 contains a usage-metrics logger that POSTs task type,
 * running mode, invocation counts and latencies to odml.pa.googleapis.com every 60 s,
 * with no public option to turn it off (see docs/try-on-research.md). Images are not part
 * of that payload, but Tint&Tonic keeps everything local, so the request is refused before
 * it leaves the page. Production builds additionally ship a CSP with `connect-src 'self'`.
 */

export const BLOCKED_HOSTS = ['odml.pa.googleapis.com']

let installed = false
let blockedCount = 0
const listeners = new Set<(url: string) => void>()

function hostOf(input: RequestInfo | URL): string | null {
  try {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    return new URL(url, typeof location !== 'undefined' ? location.href : 'http://localhost').hostname
  } catch {
    return null
  }
}

export const isBlockedRequest = (input: RequestInfo | URL) => {
  const host = hostOf(input)
  return !!host && BLOCKED_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))
}

/** Wraps fetch and sendBeacon once. Safe to call repeatedly. */
export function installNetworkGuard(): void {
  if (installed || typeof globalThis.fetch !== 'function') return
  installed = true
  const realFetch = globalThis.fetch.bind(globalThis)
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    if (isBlockedRequest(input)) {
      blockedCount++
      const url = String(input instanceof Request ? input.url : input)
      listeners.forEach((l) => l(url))
      return Promise.reject(new TypeError('Blocked by Tint&Tonic privacy guard'))
    }
    return realFetch(input, init)
  }) as typeof fetch
  if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
    const realBeacon = navigator.sendBeacon.bind(navigator)
    navigator.sendBeacon = (url: string | URL, data?: BodyInit | null) => {
      if (isBlockedRequest(url)) {
        blockedCount++
        listeners.forEach((l) => l(String(url)))
        return false
      }
      return realBeacon(url, data)
    }
  }
}

export const blockedRequestCount = () => blockedCount
export function onBlockedRequest(fn: (url: string) => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
