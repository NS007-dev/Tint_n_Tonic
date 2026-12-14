import { useId, useMemo } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ArrowLeft, EyeOff, Plus, X } from 'lucide-react'
import type { Combination } from '../../data/types'
import { FINISH_LABELS, TOP_COAT_LABELS } from '../../data/types'
import { useStudioData } from '../../data/StudioDataProvider'
import { topCoatOf } from '../../data/combinationRepo'
import { colorDistance, describeDistance } from '../../lib/color'
import { compositeColor, resolveLayers } from '../../lib/layering/compose'
import { PageHeader } from '../../app/PageHeader'
import { EmptyState } from '../../components/EmptyState'
import { NailCanvas } from '../../components/NailCanvas'
import { NailSwatch } from '../../components/NailSwatch'
import { IconButton } from '../../components/Button'
import { useResolvedLayers } from './useResolvedLayers'
import { MAX_COMPARE } from './SavedCombinations'

const LETTERS = ['A', 'B', 'C']

function Column({
  letter,
  combination,
  options,
  onChange,
  onRemove,
  canRemove,
}: {
  letter: string
  combination: Combination
  options: Combination[]
  onChange: (id: string) => void
  onRemove: () => void
  canRemove: boolean
}) {
  const ids = useId()
  const topCoat = topCoatOf(combination)
  const { resolved, result } = useResolvedLayers(combination.layers, topCoat)

  return (
    <article className="card flex flex-col p-5 shadow-[var(--shadow-soft)]" aria-label={`Combination ${letter}: ${combination.name}`}>
      <div className="flex items-center gap-2">
        <span className="display flex size-9 shrink-0 items-center justify-center rounded-lg bg-pistachio text-[1.6rem] text-[#1F1A2E]">{letter}</span>
        <label htmlFor={`${ids}-pick`} className="sr-only">
          Combination {letter}
        </label>
        <select id={`${ids}-pick`} className="field h-9 min-w-0 flex-1 cursor-pointer py-0 text-sm" value={combination.id} onChange={(e) => onChange(e.target.value)}>
          {options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>
        {canRemove && (
          <IconButton label={`Remove ${combination.name} from comparison`} onClick={onRemove}>
            <X size={16} />
          </IconButton>
        )}
      </div>

      <div className="mx-auto my-5 w-32 sm:w-36">
        <NailCanvas layers={resolved} topCoat={topCoat} label={`Preview of ${combination.name}`} />
      </div>

      <h2 className="text-center text-[2rem] leading-none text-ink">{combination.name}</h2>
      <p className="mt-1 text-center text-xs text-ink-faint">
        {TOP_COAT_LABELS[topCoat]} · {combination.layers.length} layer{combination.layers.length === 1 ? '' : 's'}
      </p>
      <p className="mt-3 flex items-center justify-center gap-2 text-sm text-ink-soft">
        <span className="size-4 rounded-lg border border-line-strong" style={{ background: result }} aria-hidden />
        Approx. <span className="font-mono text-xs">{result}</span>
      </p>
      {combination.notes && <p className="mt-3 text-center text-sm text-ink-soft">“{combination.notes}”</p>}

      <ol className="mt-4 space-y-1.5 border-t border-line-strong pt-4 text-sm" aria-label={`Layers of ${combination.name}`}>
        {resolved.map((r) => (
          <li key={r.index} className={`flex items-center gap-2.5 ${r.layer.visible ? '' : 'opacity-55'}`}>
            <span className="w-4 text-right text-xs text-ink-faint tabular-nums">{r.index + 1}</span>
            {r.polish ? (
              <NailSwatch hex={r.polish.hex} finish={r.finish} opacity={r.polish.opacity} secondaryHex={r.polish.secondaryHex} size={14} />
            ) : (
              <span className="h-5 w-3.5 rounded-full border border-dashed border-danger/60" aria-hidden />
            )}
            <span className="min-w-0 flex-1 truncate">
              {r.polish ? r.polish.name : <span className="text-danger">Missing polish</span>}
              <span className="text-ink-faint">
                {' '}
                · {FINISH_LABELS[r.finish]} · {r.layer.coats}× · {Math.round(r.layer.opacity * 100)}%
              </span>
            </span>
            {!r.layer.visible && <EyeOff size={13} className="shrink-0 text-ink-faint" aria-label="Hidden" />}
          </li>
        ))}
      </ol>
      <Link to={`/lab/${combination.id}`} className="text-link mt-auto pt-5 text-center text-sm">
        Open in the Lab
      </Link>
    </article>
  )
}

/** Side-by-side comparison of 2–3 saved combinations; selection lives in ?ids=a,b,c. */
export function ComparePage() {
  const { combinations, getCombination, getPolish, status } = useStudioData()
  const [params, setParams] = useSearchParams()

  const chosen = useMemo(() => {
    const ids = (params.get('ids') ?? '').split(',').filter(Boolean)
    const valid = [...new Set(ids)].map((id) => getCombination(id)).filter((c): c is Combination => !!c)
    // fill with the most recent combinations so there's always something to compare
    for (const c of combinations) {
      if (valid.length >= 2) break
      if (!valid.some((v) => v.id === c.id)) valid.push(c)
    }
    return valid.slice(0, MAX_COMPARE)
  }, [params, combinations, getCombination])

  const setIds = (ids: string[]) => setParams({ ids: ids.join(',') }, { replace: true })

  const differences = useMemo(() => {
    const out: { label: string; dE: number }[] = []
    const colours = chosen.map((c) => compositeColor(resolveLayers(c.layers, getPolish), topCoatOf(c)))
    for (let i = 0; i < chosen.length; i++)
      for (let j = i + 1; j < chosen.length; j++) out.push({ label: `${LETTERS[i]} vs ${LETTERS[j]}`, dE: colorDistance(colours[i], colours[j]) })
    return out
  }, [chosen, getPolish])

  if (status === 'ready' && combinations.length < 2) {
    return (
      <div className="space-y-6">
        <Link to="/lab" className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-soft hover:text-ink">
          <ArrowLeft size={16} /> Layering Lab
        </Link>
        <div className="rounded-2xl border border-dashed border-ink/50 bg-paper">
          <EmptyState title="Save two combinations to compare" action={<Link to="/lab" className="text-link">Open the Lab</Link>}>
            {combinations.length === 1 ? 'You have one saved combination. Save another to see them side by side.' : 'Build and save a few layering recipes first.'}
          </EmptyState>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <Link to="/lab" className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-soft hover:text-ink">
        <ArrowLeft size={16} /> Layering Lab
      </Link>
      <PageHeader eyebrow="Side by side" title="Compare combinations" subtitle="Previews are visual approximations. Use them to judge direction and contrast, not exact colour." />

      <div className={`grid gap-4 ${chosen.length === 3 ? 'md:grid-cols-3' : 'sm:grid-cols-2'}`}>
        {chosen.map((c, i) => (
          <Column
            key={`${i}-${c.id}`}
            letter={LETTERS[i]}
            combination={c}
            options={combinations.filter((o) => o.id === c.id || !chosen.some((x) => x.id === o.id))}
            onChange={(id) => setIds(chosen.map((x, j) => (j === i ? id : x.id)))}
            onRemove={() => setIds(chosen.filter((_, j) => j !== i).map((x) => x.id))}
            canRemove={chosen.length > 2}
          />
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {differences.map((d) => (
          <p key={d.label} className="rounded-lg border border-line-strong bg-paper px-3 py-1.5 text-sm text-ink-soft">
            <span className="font-medium text-ink">{d.label}:</span> {describeDistance(d.dE)} overall colour (ΔE {d.dE.toFixed(1)})
          </p>
        ))}
        {chosen.length < MAX_COMPARE && combinations.length > chosen.length && (
          <button
            type="button"
            className="chip"
            onClick={() => {
              const next = combinations.find((c) => !chosen.some((x) => x.id === c.id))
              if (next) setIds([...chosen.map((x) => x.id), next.id])
            }}
          >
            <Plus size={14} /> Add a third
          </button>
        )}
      </div>
    </div>
  )
}

