import { useMemo } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ArrowLeft, Copy, Heart, Pencil, Trash2 } from 'lucide-react'
import { useStudioData } from '../../data/StudioDataProvider'
import { FINISH_LABELS, OPACITY_LABELS } from '../../data/types'
import { COLOR_FAMILIES, colorDistance, colorFamily, describeDistance } from '../../lib/color'
import { NailSwatch } from '../../components/NailSwatch'
import { Button } from '../../components/Button'
import { EmptyState } from '../../components/EmptyState'
import { useFeedback } from '../../components/Feedback'
import { useStoredImageUrl } from '../../hooks/useStoredImageUrl'
import { formatDate } from '../../lib/format'
import { DemoBadge } from './DemoBadge'
import { CombinationLinkList } from '../lab/CombinationLinkList'
import { ManicureLinkList } from '../diary/ManicureLinkList'
import { usePolishEditor } from './PolishEditorProvider'

export function PolishDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { status, getPolish, polishes, combinations, manicures, toggleFavourite, removePolish } = useStudioData()
  const { openEdit } = usePolishEditor()
  const { confirm, toast } = useFeedback()
  const polish = getPolish(id)
  const photo = useStoredImageUrl(polish?.imageId)

  const similar = useMemo(() => {
    if (!polish) return []
    return polishes
      .filter((p) => p.id !== polish.id)
      .map((p) => ({ polish: p, dE: colorDistance(polish.hex, p.hex) }))
      .sort((a, b) => a.dE - b.dE)
      .slice(0, 4)
  }, [polish, polishes])

  const relatedCombos = useMemo(() => combinations.filter((c) => c.layers.some((l) => l.polishId === id)), [combinations, id])
  const relatedManis = useMemo(() => manicures.filter((m) => m.polishIds.includes(id)), [manicures, id])

  if (status === 'loading') {
    return (
      <div className="grid gap-6 md:grid-cols-[320px_1fr]">
        <div className="skeleton h-96" />
        <div className="skeleton h-96" />
      </div>
    )
  }

  if (!polish) {
    return (
      <div className="card">
        <EmptyState
          title="This shade isn't in your stash"
          action={
            <Link to="/stash" className="text-cherry underline underline-offset-4">
              Back to My Stash
            </Link>
          }
        >
          It may have been deleted, or the link is from another browser.
        </EmptyState>
      </div>
    )
  }

  const family = COLOR_FAMILIES.find((f) => f.id === colorFamily(polish.hex))

  const handleDelete = async () => {
    const usage = [
      relatedCombos.length && `${relatedCombos.length} saved combination${relatedCombos.length > 1 ? 's' : ''}`,
      relatedManis.length && `${relatedManis.length} diary entr${relatedManis.length > 1 ? 'ies' : 'y'}`,
    ].filter(Boolean)
    const ok = await confirm({
      title: `Delete ${polish.name}?`,
      message: (
        <>
          This removes the polish{polish.imageId ? ' and its photo' : ''} from this browser. It can't be undone unless you have a backup.
          {usage.length > 0 && <> It's used in {usage.join(' and ')}, which will keep a placeholder.</>}
        </>
      ),
      confirmLabel: 'Delete polish',
      tone: 'danger',
    })
    if (!ok) return
    try {
      await removePolish(polish.id)
      toast(`${polish.name} deleted`)
      navigate('/stash', { replace: true })
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not delete that polish.', 'error')
    }
  }

  const copyHex = async () => {
    try {
      await navigator.clipboard.writeText(polish.hex)
      toast(`Copied ${polish.hex}`)
    } catch {
      toast('Clipboard is not available here.', 'error')
    }
  }

  return (
    <div className="space-y-8">
      <Link to="/stash" className="inline-flex items-center gap-1.5 text-sm text-ink-soft hover:text-cherry">
        <ArrowLeft size={16} /> My Stash
      </Link>

      <section className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        {/* visual */}
        <div className="card relative overflow-hidden">
          <div
            className="flex min-h-80 items-center justify-center gap-6 p-8"
            style={{ background: `radial-gradient(circle at 50% 40%, ${polish.hex}33, transparent 65%)` }}
          >
            <NailSwatch hex={polish.hex} finish={polish.finish} opacity={polish.opacity} secondaryHex={polish.secondaryHex} size={130} tilt={-6} title={`${polish.name} swatch`} />
            {photo.url && (
              <img src={photo.url} alt={`Bottle of ${polish.name}`} className="max-h-72 w-2/5 rotate-3 rounded-2xl bg-white object-cover p-1.5 shadow-[var(--shadow-lift)]" />
            )}
          </div>
          {photo.loading && <div className="skeleton absolute right-6 bottom-6 size-24" />}
        </div>

        {/* metadata */}
        <div className="space-y-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="eyebrow">{polish.brand || 'Unknown brand'}</p>
              {polish.isDemo && <DemoBadge />}
            </div>
            <h1 className="mt-1 text-4xl leading-tight text-ink sm:text-5xl">{polish.name}</h1>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button variant={polish.favourite ? 'primary' : 'secondary'} onClick={() => void toggleFavourite(polish.id)} aria-pressed={polish.favourite}>
              <Heart size={16} fill={polish.favourite ? 'currentColor' : 'none'} /> {polish.favourite ? 'Favourite' : 'Add to favourites'}
            </Button>
            <Button variant="secondary" onClick={() => openEdit(polish)}>
              <Pencil size={16} /> Edit
            </Button>
            <Button variant="ghost" onClick={() => void handleDelete()} className="text-[#9e2c3a] hover:bg-[#f8e1e4] hover:text-[#82222f]">
              <Trash2 size={16} /> Delete
            </Button>
          </div>

          <dl className="card grid grid-cols-2 gap-x-6 gap-y-4 p-5 sm:grid-cols-3">
            <div>
              <dt className="eyebrow">Colour</dt>
              <dd className="mt-1 flex items-center gap-2">
                <span className="size-4 rounded-full shadow-[inset_0_0_0_1px_rgb(0_0_0/0.15)]" style={{ background: polish.hex }} />
                <button type="button" onClick={() => void copyHex()} className="inline-flex items-center gap-1 font-mono text-sm hover:text-cherry" title="Copy hex">
                  {polish.hex} <Copy size={12} />
                </button>
              </dd>
            </div>
            {polish.secondaryHex && (
              <div>
                <dt className="eyebrow">{polish.finish === 'thermal' ? 'Warm state' : 'Shift colour'}</dt>
                <dd className="mt-1 flex items-center gap-2 font-mono text-sm">
                  <span className="size-4 rounded-full shadow-[inset_0_0_0_1px_rgb(0_0_0/0.15)]" style={{ background: polish.secondaryHex }} />
                  {polish.secondaryHex}
                </dd>
              </div>
            )}
            <div>
              <dt className="eyebrow">Finish</dt>
              <dd className="mt-1">{FINISH_LABELS[polish.finish]}</dd>
            </div>
            <div>
              <dt className="eyebrow">Opacity</dt>
              <dd className="mt-1">{OPACITY_LABELS[polish.opacity]}</dd>
            </div>
            <div>
              <dt className="eyebrow">Coats</dt>
              <dd className="mt-1">
                {polish.coats} coat{polish.coats > 1 ? 's' : ''}
              </dd>
            </div>
            <div>
              <dt className="eyebrow">Family</dt>
              <dd className="mt-1">{family?.label ?? '—'}</dd>
            </div>
            <div>
              <dt className="eyebrow">Added</dt>
              <dd className="mt-1">{formatDate(polish.createdAt)}</dd>
            </div>
          </dl>

          {polish.notes && (
            <blockquote className="relative rounded-2xl bg-butter-soft/70 px-5 py-4 font-serif text-lg leading-relaxed text-ink italic ring-1 ring-butter">
              “{polish.notes}”
            </blockquote>
          )}
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="card p-5">
          <h2 className="text-2xl">Saved combinations</h2>
          <p className="mt-1 text-sm text-ink-soft">Layering Lab recipes that use this shade.</p>
          {relatedCombos.length ? (
            <div className="mt-4">
              <CombinationLinkList combinations={relatedCombos} />
            </div>
          ) : (
            <EmptyState
              compact
              title="No combinations yet"
              tones={[polish.hex, '#FFF8EE', polish.hex]}
              action={
                <Link to="/lab" className="text-sm text-cherry underline underline-offset-4">
                  Experiment in the Layering Lab
                </Link>
              }
            >
              Combinations you save with this polish will show up here.
            </EmptyState>
          )}
          {relatedManis.length > 0 && (
            <div className="mt-5 border-t border-line pt-4">
              <h3 className="font-serif text-xl">Worn in your diary</h3>
              <div className="mt-2">
                <ManicureLinkList manicures={relatedManis} />
              </div>
            </div>
          )}
        </div>

        <div className="card p-5">
          <h2 className="text-2xl">Close relatives</h2>
          <p className="mt-1 text-sm text-ink-soft">Nearest colours in your stash by colour distance (ΔE). Approximate: finish and photos matter too.</p>
          {similar.length ? (
            <ul className="mt-4 space-y-1">
              {similar.map(({ polish: p, dE }) => (
                <li key={p.id}>
                  <Link to={`/stash/${p.id}`} className="flex items-center gap-3 rounded-xl px-2 py-1.5 transition-colors hover:bg-cream">
                    <NailSwatch hex={p.hex} finish={p.finish} opacity={p.opacity} secondaryHex={p.secondaryHex} size={22} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[0.95rem]">{p.name}</span>
                      <span className="block truncate text-xs text-ink-faint">{p.brand}</span>
                    </span>
                    <span className="text-right text-xs text-ink-soft">
                      {describeDistance(dE)}
                      <span className="block text-ink-faint tabular-nums">ΔE {dE.toFixed(1)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState compact title="Nothing to compare yet">
              Add more polishes and the nearest shades will appear here.
            </EmptyState>
          )}
        </div>
      </section>
    </div>
  )
}
