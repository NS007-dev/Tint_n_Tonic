import { useMemo } from 'react'
import type { CombinationLayer } from '../../data/types'
import { useStudioData } from '../../data/StudioDataProvider'
import { compositeColor, resolveLayers, type ResolvedLayer } from '../../lib/layering/compose'
import type { TopCoat } from '../../data/types'

/** Resolves layers against the live stash (deleted polishes become `missing`). */
export function useResolvedLayers(layers: CombinationLayer[], topCoat: TopCoat): { resolved: ResolvedLayer[]; result: string; missingCount: number } {
  const { getPolish } = useStudioData()
  return useMemo(() => {
    const resolved = resolveLayers(layers, getPolish)
    return {
      resolved,
      result: compositeColor(resolved, topCoat),
      missingCount: resolved.filter((r) => r.missing).length,
    }
  }, [layers, topCoat, getPolish])
}
