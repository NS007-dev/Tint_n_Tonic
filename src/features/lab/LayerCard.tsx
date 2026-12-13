import { useId } from 'react'
import { ArrowDown, ArrowUp, Eye, EyeOff, Minus, Plus, Replace, Trash2, TriangleAlert } from 'lucide-react'
import { FINISHES, FINISH_LABELS, MAX_LAYER_COATS, type Finish } from '../../data/types'
import type { ResolvedLayer } from '../../lib/layering/compose'
import { coverageLabel } from '../../lib/layering/compose'
import { NailSwatch } from '../../components/NailSwatch'
import { IconButton } from '../../components/Button'
import type { DraftLayer, LabAction } from './labModel'

interface LayerCardProps {
  layer: DraftLayer
  resolved: ResolvedLayer
  position: number
  total: number
  dispatch: (a: LabAction) => void
  onReplace: () => void
}

export function LayerCard({ layer, resolved, position, total, dispatch, onReplace }: LayerCardProps) {
  const ids = useId()
  const { polish, missing } = resolved
  const isBase = position === 0
  const name = polish?.name ?? 'Missing polish'
  const k = layer.key

  return (
    <li
      aria-label={`${isBase ? 'Base' : `Layer ${position + 1}`}: ${name}`}
      className={`rounded-2xl bg-paper p-3.5 ring-1 transition-opacity sm:p-4 ${missing ? 'ring-[#e9c3c9]' : 'ring-line'} ${layer.visible ? '' : 'opacity-60'}`}
    >
      <div className="flex items-center gap-3">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-cream font-serif text-sm text-ink-soft ring-1 ring-line" aria-hidden>
          {position + 1}
        </span>
        <span className="shrink-0">
          {polish ? (
            <NailSwatch hex={polish.hex} finish={layer.finish} opacity={polish.opacity} secondaryHex={polish.secondaryHex} size={24} />
          ) : (
            <span className="flex h-9 w-6 items-center justify-center rounded-full border-2 border-dashed border-[#d9a3ad] text-[#9e2c3a]">
              <TriangleAlert size={12} />
            </span>
          )}
        </span>
        <div className="min-w-0 flex-1">
          <p className="eyebrow">{isBase ? 'Base' : position === total - 1 ? 'Top layer' : `Layer ${position + 1}`}</p>
          <p className="truncate font-serif text-[1.05rem] leading-tight text-ink">{name}</p>
          {polish ? (
            <p className="truncate text-xs text-ink-faint">
              {polish.brand || 'Unknown brand'}
              {polish.isDemo && ' · Sample'}
            </p>
          ) : (
            <p className="text-xs text-[#9e2c3a]">This polish is no longer in your stash.</p>
          )}
        </div>
        <div className="flex shrink-0 items-center">
          <IconButton label={layer.visible ? `Hide ${name}` : `Show ${name}`} aria-pressed={!layer.visible} onClick={() => dispatch({ type: 'toggle-visible', key: k })}>
            {layer.visible ? <Eye size={17} /> : <EyeOff size={17} />}
          </IconButton>
          <IconButton label={`Apply ${name} earlier`} disabled={position === 0} onClick={() => dispatch({ type: 'move-layer', key: k, direction: -1 })}>
            <ArrowUp size={17} />
          </IconButton>
          <IconButton label={`Apply ${name} later`} disabled={position === total - 1} onClick={() => dispatch({ type: 'move-layer', key: k, direction: 1 })}>
            <ArrowDown size={17} />
          </IconButton>
        </div>
      </div>

      {missing ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className="chip" onClick={onReplace}>
            <Replace size={14} /> Choose a replacement
          </button>
          <button type="button" className="chip" onClick={() => dispatch({ type: 'remove-layer', key: k })}>
            <Trash2 size={14} /> Remove layer
          </button>
        </div>
      ) : (
        <div className="mt-3.5 grid grid-cols-[auto_minmax(0,1fr)] items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
          <div className="col-span-2 sm:col-span-1">
            <div className="mb-1 flex items-baseline justify-between gap-2">
              <label htmlFor={`${ids}-opacity`} className="text-xs font-medium text-ink-soft">
                Opacity
              </label>
              <span className="text-xs text-ink-faint tabular-nums">
                {Math.round(layer.opacity * 100)}% · {coverageLabel(resolved.alpha)}
              </span>
            </div>
            <input
              id={`${ids}-opacity`}
              type="range"
              min={0}
              max={100}
              step={1}
              value={Math.round(layer.opacity * 100)}
              onChange={(e) => dispatch({ type: 'set-opacity', key: k, opacity: Number(e.target.value) / 100 })}
              className="w-full"
            />
          </div>
          <div>
            <span id={`${ids}-coats`} className="mb-1 block text-xs font-medium text-ink-soft">
              Coats
            </span>
            <div className="inline-flex items-center rounded-full border border-line-strong bg-white/80" role="group" aria-labelledby={`${ids}-coats`}>
              <button type="button" className="p-2 text-ink-soft hover:text-cherry disabled:opacity-30" aria-label={`Fewer coats of ${name}`} disabled={layer.coats <= 1} onClick={() => dispatch({ type: 'set-coats', key: k, coats: layer.coats - 1 })}>
                <Minus size={14} />
              </button>
              <output className="w-5 text-center text-sm font-medium tabular-nums" aria-label={`${layer.coats} coats`}>
                {layer.coats}
              </output>
              <button type="button" className="p-2 text-ink-soft hover:text-cherry disabled:opacity-30" aria-label={`More coats of ${name}`} disabled={layer.coats >= MAX_LAYER_COATS} onClick={() => dispatch({ type: 'set-coats', key: k, coats: layer.coats + 1 })}>
                <Plus size={14} />
              </button>
            </div>
          </div>
          <div>
            <label htmlFor={`${ids}-finish`} className="mb-1 block text-xs font-medium text-ink-soft">
              Finish
            </label>
            <select
              id={`${ids}-finish`}
              className="field h-9 w-full cursor-pointer rounded-full py-0 pr-8 text-sm sm:w-auto"
              value={layer.finish}
              onChange={(e) => dispatch({ type: 'set-finish', key: k, finish: e.target.value as Finish })}
            >
              {FINISHES.map((f) => (
                <option key={f} value={f}>
                  {FINISH_LABELS[f]}
                  {polish && f === polish.finish ? ' (bottle)' : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="col-span-2 flex gap-2 sm:col-span-3">
            <button type="button" className="chip text-xs" onClick={onReplace}>
              <Replace size={13} /> Swap polish
            </button>
            <button type="button" className="chip text-xs" onClick={() => dispatch({ type: 'remove-layer', key: k })} aria-label={`Remove ${name}`}>
              <Trash2 size={13} /> Remove
            </button>
          </div>
        </div>
      )}
    </li>
  )
}
