import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Copy, GitCompareArrows, Heart, Trash2 } from 'lucide-react'
import type { Combination } from '../../data/types'
import { TOP_COAT_LABELS } from '../../data/types'
import { useStudioData } from '../../data/StudioDataProvider'
import { topCoatOf } from '../../data/combinationRepo'
import { relativeDays } from '../../lib/format'
import { Button, IconButton } from '../../components/Button'
import { EmptyState } from '../../components/EmptyState'
import { useFeedback } from '../../components/Feedback'
import { CombinationPreview } from './CombinationPreview'

export const MAX_COMPARE = 3

/** Gallery of saved combinations with open / duplicate / delete / favourite and compare selection. */
export function SavedCombinations({ activeId }: { activeId: string | null }) {
  const { combinations, getPolish, removeCombination, duplicateCombination, toggleCombinationFavourite } = useStudioData()
  const { confirm, toast } = useFeedback()
  const navigate = useNavigate()
  const [selected, setSelected] = useState<string[]>([])

  const toggleSelect = (id: string) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length >= MAX_COMPARE ? s : [...s, id]))

  const remove = async (c: Combination) => {
    const ok = await confirm({
      title: `Delete “${c.name}”?`,
      message: 'This removes the combination and its snapshot from this browser. The polishes in your stash are not affected.',
      confirmLabel: 'Delete combination',
      tone: 'danger',
    })
    if (!ok) return
    try {
      await removeCombination(c.id)
      setSelected((s) => s.filter((x) => x !== c.id))
      toast(`Deleted “${c.name}”`)
      if (activeId === c.id) navigate('/lab', { replace: true })
    } catch {
      toast('Could not delete that combination.', 'error')
    }
  }

  const duplicate = async (c: Combination) => {
    try {
      const copy = await duplicateCombination(c.id)
      toast(`Created “${copy.name}”`)
    } catch {
      toast('Could not duplicate that combination.', 'error')
    }
  }

  return (
    <section aria-labelledby="saved-heading" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line-strong pb-3">
        <div>
          <h2 id="saved-heading" className="text-[2.4rem] leading-none text-ink">
            Saved combinations
          </h2>
          <p className="mt-1 text-sm text-ink-soft">
            {combinations.length ? `Tick up to ${MAX_COMPARE} to compare them side by side.` : 'Recipes you save will appear here.'}
          </p>
        </div>
        {combinations.length > 1 && (
          <Button variant="secondary" disabled={selected.length < 2} onClick={() => navigate(`/lab/compare?ids=${selected.join(',')}`)}>
            <GitCompareArrows size={16} /> Compare{selected.length ? ` (${selected.length})` : ''}
          </Button>
        )}
      </div>

      {combinations.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-ink/50 bg-paper">
          <EmptyState compact title="No saved combinations yet" tones={['#BFE3A5', '#FFB3CB', '#FFE27A']}>
            Build a stack above and press Save. It stays in this browser and is included in your backups.
          </EmptyState>
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label="Saved combinations">
          {combinations.map((c, i) => {
            const isSelected = selected.includes(c.id)
            const missing = c.layers.filter((l) => !getPolish(l.polishId)).length
            return (
              <li
                key={c.id}
                className={`card relative flex gap-4 border-t-4 border-t-pistachio p-4 pt-7 transition-shadow ${activeId === c.id ? 'shadow-[var(--shadow-soft)]' : ''}`}
                aria-current={activeId === c.id ? 'true' : undefined}
              >
                <span className="absolute top-1.5 left-4 text-xs font-bold text-ink-soft" aria-hidden>
                  Recipe Nº {String(combinations.length - i).padStart(2, '0')}
                  {activeId === c.id ? ' · on the bench' : ''}
                </span>
                <Link to={`/lab/${c.id}`} className="shrink-0" aria-label={`Open ${c.name}`} tabIndex={-1}>
                  <CombinationPreview combination={c} size={54} />
                </Link>
                <div className="min-w-0 flex-1">
                  <Link to={`/lab/${c.id}`} className="line-clamp-2 text-[1.3rem] leading-[1.05] font-bold text-ink [font-stretch:82%] hover:underline hover:decoration-pistachio hover:decoration-[3px]">
                    {c.name}
                  </Link>
                  <p className="mt-1 text-xs font-semibold text-ink-soft">
                    {c.layers.length} layer{c.layers.length === 1 ? '' : 's'} · {TOP_COAT_LABELS[topCoatOf(c)]} · {relativeDays(c.updatedAt)}
                  </p>
                  {missing > 0 && (
                    <p className="mt-1 text-xs text-danger">
                      {missing} polish{missing === 1 ? '' : 'es'} no longer in your stash
                    </p>
                  )}
                  <div className="mt-2 flex items-center gap-0.5">
                    <label className="mr-1 inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-ink-soft hover:bg-ink/5">
                      <input
                        type="checkbox"
                        className="size-3.5"
                        checked={isSelected}
                        disabled={!isSelected && selected.length >= MAX_COMPARE}
                        onChange={() => toggleSelect(c.id)}
                        aria-label={`Select ${c.name} to compare`}
                      />
                      Compare
                    </label>
                    <IconButton label={c.favourite ? `Unfavourite ${c.name}` : `Favourite ${c.name}`} aria-pressed={c.favourite} onClick={() => void toggleCombinationFavourite(c.id)} className={c.favourite ? 'text-cherry' : ''}>
                      <Heart size={16} fill={c.favourite ? 'currentColor' : 'none'} />
                    </IconButton>
                    <IconButton label={`Duplicate ${c.name}`} onClick={() => void duplicate(c)}>
                      <Copy size={16} />
                    </IconButton>
                    <IconButton label={`Delete ${c.name}`} onClick={() => void remove(c)}>
                      <Trash2 size={16} />
                    </IconButton>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
