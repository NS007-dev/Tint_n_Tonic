import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { Link, useBlocker, useNavigate, useParams } from 'react-router'
import { GitCompareArrows, Info, Plus, RotateCcw, Save } from 'lucide-react'
import type { Polish } from '../../data/types'
import { TOP_COATS, TOP_COAT_LABELS } from '../../data/types'
import { useStudioData } from '../../data/StudioDataProvider'
import { usePreferences } from '../../lib/preferences'
import { colorDistance, describeDistance } from '../../lib/color'
import { renderNailToBlob } from '../../lib/layering/render'
import { PageHeader } from '../../app/PageHeader'
import { Button } from '../../components/Button'
import { EmptyState } from '../../components/EmptyState'
import { NailCanvas } from '../../components/NailCanvas'
import { NailSwatch } from '../../components/NailSwatch'
import { useFeedback } from '../../components/Feedback'
import { LayerCard } from './LayerCard'
import { PolishPicker } from './PolishPicker'
import { SaveCombinationDialog, type SaveDetails } from './SaveCombinationDialog'
import { SavedCombinations } from './SavedCombinations'
import { MAX_LAYERS, draftToInput, emptyDraft, labReducer } from './labModel'
import { useResolvedLayers } from './useResolvedLayers'

type PickerMode = { kind: 'add' } | { kind: 'base' } | { kind: 'replace'; key: string } | null

export function LabPage() {
  const { id: routeId } = useParams()
  const navigate = useNavigate()
  const { status, polishes, getCombination, saveCombination } = useStudioData()
  const { confirm, toast } = useFeedback()
  const [prefs] = usePreferences()
  const [draft, dispatch] = useReducer(labReducer, undefined, emptyDraft)
  const [picker, setPicker] = useState<PickerMode>(null)
  const [saveOpen, setSaveOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [pendingNav, setPendingNav] = useState<string | null>(null)

  const routeCombination = routeId ? getCombination(routeId) : undefined
  const notFound = status === 'ready' && !!routeId && !routeCombination

  // Load the combination named in the URL (once per id)
  useEffect(() => {
    if (status !== 'ready') return
    if (routeId && routeCombination && draft.id !== routeId) dispatch({ type: 'load', combination: routeCombination })
    if (!routeId && draft.id) dispatch({ type: 'reset' })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to the URL / data becoming available
  }, [routeId, status, routeCombination?.id])

  // Protect unsaved experiments
  const blocker = useBlocker(({ currentLocation, nextLocation }) => draft.dirty && currentLocation.pathname !== nextLocation.pathname)
  const blockerRef = useRef(blocker)
  blockerRef.current = blocker
  useEffect(() => {
    if (blocker.state !== 'blocked') return
    void confirm({
      title: 'Leave without saving?',
      message: 'Your current layering experiment has unsaved changes.',
      confirmLabel: 'Discard changes',
      cancelLabel: 'Keep editing',
      tone: 'danger',
    }).then((ok) => (ok ? blockerRef.current.proceed?.() : blockerRef.current.reset?.()))
  }, [blocker.state, confirm])
  // Navigate after a save, once the draft is no longer dirty. This effect must be declared
  // AFTER useBlocker: effects run in order, and the blocker's own effect has to pick up the
  // new (not-dirty) predicate before we navigate, or the save would trigger "Leave without saving?".
  useEffect(() => {
    if (pendingNav && !draft.dirty) {
      navigate(pendingNav, { replace: true })
      setPendingNav(null)
    }
  }, [pendingNav, draft.dirty, navigate])

  useEffect(() => {
    if (!draft.dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [draft.dirty])

  const { resolved, result, missingCount } = useResolvedLayers(draft.layers, draft.topCoat)
  const usable = polishes.filter((p) => !p.isDemo || prefs.showDemo)

  const closest = useMemo(() => {
    if (!resolved.some((r) => r.drawn)) return null
    let best: { polish: Polish; dE: number } | null = null
    for (const p of usable) {
      const dE = colorDistance(result, p.hex)
      if (!best || dE < best.dE) best = { polish: p, dE }
    }
    return best
  }, [result, resolved, usable])

  const handlePick = (polish: Polish) => {
    if (!picker) return
    if (picker.kind === 'add') dispatch({ type: 'add-layer', polish })
    else if (picker.kind === 'base') dispatch({ type: 'set-base', polish })
    else dispatch({ type: 'replace-polish', key: picker.key, polish })
    setPicker(null)
  }

  const startNew = async () => {
    if (draft.dirty) {
      const ok = await confirm({ title: 'Start a new combination?', message: 'Your current experiment has unsaved changes that will be discarded.', confirmLabel: 'Discard and start new', tone: 'danger' })
      if (!ok) return
    }
    dispatch({ type: 'reset' })
    if (routeId) setPendingNav('/lab')
  }

  const save = async ({ name, notes, favourite, asNew }: SaveDetails) => {
    setSaving(true)
    setSaveError(null)
    try {
      const input = { ...draftToInput(draft), name, notes, favourite }
      const preview = await renderNailToBlob(resolved, draft.topCoat, prefs.nailShape).catch(() => null)
      const saved = await saveCombination(asNew ? null : draft.id, input, preview)
      dispatch({ type: 'load', combination: saved })
      setSaveOpen(false)
      toast(asNew || !draft.id ? `Saved “${saved.name}”` : `Saved changes to “${saved.name}”`)
      if (routeId !== saved.id) setPendingNav(`/lab/${saved.id}`)
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'The combination could not be saved.')
    } finally {
      setSaving(false)
    }
  }

  if (notFound) {
    return (
      <div className="card">
        <EmptyState title="This combination isn’t here" action={<Link to="/lab" className="text-link">Back to the Lab</Link>}>
          It may have been deleted, or the link is from another browser.
        </EmptyState>
      </div>
    )
  }

  const hasLayers = draft.layers.length > 0
  const noPolishes = status === 'ready' && usable.length === 0

  return (
    <div className="space-y-10">
      <PageHeader
        eyebrow={draft.id ? 'Editing a saved recipe' : 'Experiment'}
        title={draft.id ? draft.name || 'Layering Lab' : 'Layering Lab'}
        subtitle="Stack polishes from your stash and see roughly how they build up. Sheers and jellies let the layers underneath show through."
        actions={
          <>
            <Button variant="ghost" onClick={() => void startNew()} disabled={!hasLayers && !draft.id}>
              <RotateCcw size={16} /> New
            </Button>
            <Link to="/lab/compare" className="btn-link">
              <GitCompareArrows size={16} /> Compare
            </Link>
          </>
        }
      />

      {noPolishes ? (
        <div className="rounded-2xl border border-dashed border-ink/50 bg-paper">
          <EmptyState
            title="Nothing to layer yet"
            action={
              <Link to="/stash" className="btn-link-primary">
                Go to My Stash
              </Link>
            }
          >
            The Lab only uses polishes from your stash. Add a few bottles, or turn sample shades back on in Settings, then come back to experiment.
          </EmptyState>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start">
          {/* ---------- preview ---------- */}
          <section aria-label="Preview" className="card overflow-hidden shadow-[var(--shadow-soft)] lg:sticky lg:top-24">
            <div className="relative flex justify-center border-b border-line-strong bg-pistachio-soft px-6 pt-10 pb-7">
              <span className="absolute top-3 left-3 text-xs font-bold text-ink-soft" aria-hidden>
                Specimen · {draft.layers.length} layer{draft.layers.length === 1 ? '' : 's'}
              </span>
              <span className="mono absolute top-3 right-3 text-[0.6rem] text-ink-soft" aria-hidden>
                {result}
              </span>
              {/* measuring marks on the bench */}
              <span
                className="absolute inset-x-6 bottom-3 h-2 bg-[repeating-linear-gradient(90deg,var(--color-ink)_0_1.5px,transparent_1.5px_12px)] opacity-40"
                aria-hidden
              />
              <div className="w-32 sm:w-48">
                <NailCanvas layers={resolved} topCoat={draft.topCoat} label={hasLayers ? `Preview of ${draft.layers.length} layer combination` : 'Bare nail'} />
              </div>
            </div>
            <div className="space-y-4 p-5">
              <fieldset>
                <legend className="eyebrow mb-2">Top coat</legend>
                <div className="segmented grid-cols-3" role="radiogroup" aria-label="Top coat">
                  {TOP_COATS.map((t) => (
                    <button
                      key={t}
                      type="button"
                      role="radio"
                      aria-checked={draft.topCoat === t}
                      onClick={() => dispatch({ type: 'set-top-coat', topCoat: t })}
                      className="seg"
                    >
                      {t === 'none' ? 'None' : TOP_COAT_LABELS[t]}
                    </button>
                  ))}
                </div>
              </fieldset>

              {resolved.some((r) => r.drawn) && (
                <div className="flex items-center gap-3 text-sm" data-testid="approx-result">
                  <span className="size-9 shrink-0 rounded-lg border border-line-strong" style={{ background: result }} aria-hidden />
                  <div className="min-w-0">
                    <p className="text-ink">
                      Approximate result <span className="font-mono text-xs text-ink-soft">{result}</span>
                    </p>
                    {closest && (
                      <p className="truncate text-xs text-ink-soft">
                        Closest single bottle: {closest.polish.name} ({describeDistance(closest.dE).toLowerCase()}, ΔE {closest.dE.toFixed(1)})
                      </p>
                    )}
                  </div>
                </div>
              )}

              <p className="flex gap-2 border-l-4 border-pistachio bg-cream px-3 py-2 text-xs leading-relaxed text-ink-soft">
                <Info size={14} className="mt-0.5 shrink-0 text-ink-soft" />
                A visual approximation, not a prediction. Real results depend on the formula, application, lighting and your screen.
              </p>

              <Button className="w-full" onClick={() => setSaveOpen(true)} disabled={!hasLayers || missingCount > 0}>
                <Save size={16} /> {draft.id ? 'Save changes…' : 'Save combination…'}
              </Button>
              {draft.id && !draft.dirty && <p className="text-center text-xs text-ink-faint">All changes saved</p>}
              {missingCount > 0 && <p className="text-center text-xs text-danger">Replace or remove missing polishes before saving.</p>}
            </div>
          </section>

          {/* ---------- layer stack ---------- */}
          <section aria-labelledby="stack-heading" className="space-y-4">
            <div className="flex items-baseline justify-between gap-3">
              <h2 id="stack-heading" className="text-[2.2rem] leading-none text-ink">
                Your stack
              </h2>
              <p className="text-xs font-bold text-ink-soft">Painted in this order, base first</p>
            </div>

            {hasLayers && (
              // On small screens the main preview scrolls away while editing layers: keep a mini one in view
              <div className="sticky top-[4.4rem] z-20 -mx-1 flex items-center gap-3 rounded-2xl border border-line-strong bg-paper px-3 py-2 shadow-[var(--shadow-soft)] lg:hidden" data-testid="mini-preview">
                <NailCanvas layers={resolved} topCoat={draft.topCoat} size={26} label="Mini preview" />
                <span className="size-5 shrink-0 rounded-lg border border-line-strong" style={{ background: result }} aria-hidden />
                <p className="min-w-0 flex-1 truncate text-xs text-ink-soft">
                  {draft.layers.length} layer{draft.layers.length === 1 ? '' : 's'} · {TOP_COAT_LABELS[draft.topCoat]} · approx. <span className="font-mono">{result}</span>
                </p>
              </div>
            )}

            {!hasLayers ? (
              <div className="flex flex-col items-center gap-4 rounded-2xl border border-dashed border-ink/50 bg-paper px-6 py-10 text-center">
                <div className="flex items-end gap-1" aria-hidden>
                  <NailSwatch hex="#FFE4EE" finish="sheer" opacity="sheer" size={26} tilt={-10} />
                  <NailSwatch hex="#D81E3A" finish="jelly" opacity="buildable" size={32} />
                  <NailSwatch hex="#FFE27A" finish="glitter" opacity="sheer" secondaryHex="#C9A24B" size={26} tilt={10} />
                </div>
                <div>
                  <h3 className="text-xl text-ink">Start with a base</h3>
                  <p className="mt-1 max-w-sm text-sm text-ink-soft">Pick the first polish you’d paint on, then add toppers, jellies or glitter over it.</p>
                </div>
                <Button onClick={() => setPicker({ kind: 'base' })}>
                  <Plus size={16} /> Choose a base polish
                </Button>
              </div>
            ) : (
              <>
                <ol className="space-y-3" aria-label="Layers">
                  {draft.layers.map((layer, i) => (
                    <LayerCard
                      key={layer.key}
                      layer={layer}
                      resolved={resolved[i]}
                      position={i}
                      total={draft.layers.length}
                      dispatch={dispatch}
                      onReplace={() => setPicker(i === 0 ? { kind: 'base' } : { kind: 'replace', key: layer.key })}
                    />
                  ))}
                </ol>
                <Button variant="secondary" className="w-full" onClick={() => setPicker({ kind: 'add' })} disabled={draft.layers.length >= MAX_LAYERS}>
                  <Plus size={16} /> {draft.layers.length >= MAX_LAYERS ? `Up to ${MAX_LAYERS} layers` : 'Add a layer on top'}
                </Button>
              </>
            )}
          </section>
        </div>
      )}

      <SavedCombinations activeId={draft.id} />

      <PolishPicker
        open={!!picker}
        onClose={() => setPicker(null)}
        onPick={handlePick}
        title={picker?.kind === 'add' ? 'Add a layer' : picker?.kind === 'base' ? 'Choose a base polish' : 'Swap polish'}
        description={picker?.kind === 'add' ? 'It will be painted on top of your current stack.' : undefined}
      />
      <SaveCombinationDialog
        open={saveOpen}
        editing={!!draft.id}
        initial={{ name: draft.name, notes: draft.notes, favourite: draft.favourite }}
        saving={saving}
        error={saveError}
        onClose={() => setSaveOpen(false)}
        onSave={(d) => void save(d)}
      />
    </div>
  )
}
