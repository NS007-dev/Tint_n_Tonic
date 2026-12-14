import { useCallback, useRef } from 'react'
import { useSearchParams } from 'react-router'

type Patch = Record<string, string | null | undefined>

/**
 * Reads and writes Playground state in the URL so every result can be bookmarked or shared.
 *
 * Writes are computed from the LATEST params, not the ones captured at the last render:
 * React Router's functional updater is not queued, so two quick updates in a row (e.g.
 * locking two fingers with fast taps) would otherwise lose the first one.
 */
export function useUrlState() {
  const [params, setParams] = useSearchParams()
  const latest = useRef(params)
  const lastSeen = useRef(params)
  if (lastSeen.current !== params) {
    // the URL changed (our own write landed, or Back/Forward): resync
    lastSeen.current = params
    latest.current = params
  }

  const get = useCallback((k: string) => params.get(k), [params])

  const set = useCallback(
    (patch: Patch | ((current: URLSearchParams) => Patch), opts: { replace?: boolean } = {}) => {
      const next = new URLSearchParams(latest.current)
      const values = typeof patch === 'function' ? patch(new URLSearchParams(latest.current)) : patch
      for (const [k, v] of Object.entries(values)) {
        if (v === null || v === undefined || v === '') next.delete(k)
        else next.set(k, v)
      }
      latest.current = next
      setParams(next, { replace: opts.replace ?? false })
    },
    [setParams],
  )
  return { get, set }
}
