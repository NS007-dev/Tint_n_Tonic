import { useEffect, useState } from 'react'
import { getImage } from '../data/imageRepo'

/** Resolves an IndexedDB image id to an object URL; revokes it on change/unmount. */
export function useStoredImageUrl(imageId: string | undefined): { url: string | null; loading: boolean } {
  const [state, setState] = useState<{ url: string | null; loading: boolean }>({ url: null, loading: !!imageId })

  useEffect(() => {
    if (!imageId) {
      setState({ url: null, loading: false })
      return
    }
    let cancelled = false
    let url: string | null = null
    setState({ url: null, loading: true })
    getImage(imageId)
      .then((rec) => {
        if (cancelled) return
        if (rec) url = URL.createObjectURL(rec.blob)
        setState({ url, loading: false })
      })
      .catch(() => !cancelled && setState({ url: null, loading: false }))
    return () => {
      cancelled = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [imageId])

  return state
}
