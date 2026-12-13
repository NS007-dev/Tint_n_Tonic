import type { Combination } from '../../data/types'
import { NailCanvas } from '../../components/NailCanvas'
import { useStoredImageUrl } from '../../hooks/useStoredImageUrl'
import { topCoatOf } from '../../data/combinationRepo'
import { useResolvedLayers } from './useResolvedLayers'

/**
 * Small preview of a saved combination. Renders live from the current stash; if any
 * of its polishes have been deleted and a saved snapshot exists, shows the snapshot instead.
 */
export function CombinationPreview({ combination, size = 56 }: { combination: Combination; size?: number }) {
  const topCoat = topCoatOf(combination)
  const { resolved, missingCount } = useResolvedLayers(combination.layers, topCoat)
  const snapshot = useStoredImageUrl(missingCount ? combination.previewImageId : undefined)

  if (missingCount && snapshot.url) {
    return (
      <img
        src={snapshot.url}
        alt={`Saved snapshot of ${combination.name}`}
        title="Snapshot from when it was saved: some of its polishes are no longer in your stash"
        style={{ width: size, height: size * 1.5 }}
        className="object-contain"
      />
    )
  }
  return <NailCanvas layers={resolved} topCoat={topCoat} size={size} label={`Preview of ${combination.name}`} />
}
