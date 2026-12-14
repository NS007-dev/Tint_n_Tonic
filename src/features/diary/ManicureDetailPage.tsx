import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ArrowLeft, CalendarHeart, Hourglass, Pencil, Trash2 } from 'lucide-react'
import { Button } from '../../components/Button'
import { EmptyState } from '../../components/EmptyState'
import { NailSwatch } from '../../components/NailSwatch'
import { useFeedback } from '../../components/Feedback'
import { useStudioData } from '../../data/StudioDataProvider'
import { useStoredImageUrl } from '../../hooks/useStoredImageUrl'
import { ManicureCover } from './ManicureCard'
import { ManicureForm } from './ManicureForm'
import { formatDiaryDate, manicureTitle, resolvePolishRefs, wearLabel } from './diaryModel'

/** /diary/:id — one manicure: photos, polishes, coats, wear time and notes; edit and delete. */
export function ManicureDetailPage() {
  const { id = '' } = useParams()
  const { status, getManicure, getPolish, removeManicure } = useStudioData()
  const { confirm, toast } = useFeedback()
  const navigate = useNavigate()
  const manicure = getManicure(id)
  const [photoIndex, setPhotoIndex] = useState(0)
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const photoCount = manicure?.imageIds.length ?? 0
  useEffect(() => {
    if (photoIndex >= photoCount) setPhotoIndex(0)
  }, [photoIndex, photoCount])

  if (status === 'loading') {
    return (
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]" aria-busy="true">
        <div className="skeleton aspect-[4/5] rounded-3xl" />
        <div className="skeleton h-64 rounded-3xl" />
      </div>
    )
  }

  if (!manicure) {
    return (
      <div className="card">
        <EmptyState
          title="This entry has chipped off"
          action={
            <Link to="/diary" className="text-link">
              Back to your diary
            </Link>
          }
        >
          We couldn't find that diary entry. It may have been deleted.
        </EmptyState>
      </div>
    )
  }

  const title = manicureTitle(manicure)
  const refs = resolvePolishRefs(manicure.polishIds, getPolish)
  const wear = wearLabel(manicure.wearDays)

  const handleDelete = async () => {
    const ok = await confirm({
      title: `Delete ${title}?`,
      message: `This removes the entry${photoCount ? ` and its ${photoCount === 1 ? 'photo' : `${photoCount} photos`}` : ''} from this browser. Your polishes are not affected. It can't be undone unless you have a backup.`,
      confirmLabel: 'Delete entry',
      tone: 'danger',
    })
    if (!ok) return
    setDeleting(true)
    try {
      await removeManicure(manicure.id)
      toast('Diary entry deleted')
      navigate('/diary', { replace: true })
    } catch (err) {
      setDeleting(false)
      toast(err instanceof Error ? `Couldn't delete: ${err.message}` : "Couldn't delete that entry.")
    }
  }

  return (
    <div className="space-y-6">
      <Link to="/diary" className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-soft hover:text-ink">
        <ArrowLeft size={16} /> Mani Diary
      </Link>

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-start lg:gap-14">
        {/* photos */}
        <section aria-label="Photos" className="min-w-0 space-y-5">
          <div className="relative -rotate-1 bg-white p-3 pb-10 shadow-[0_14px_30px_-16px_rgb(31_26_46/0.55)] ring-1 ring-[#1F1A2E]/10">
            <span className="tape -top-3 left-6 -rotate-12" aria-hidden />
            <span className="tape -top-3 right-6 rotate-12" style={{ ['--tape' as string]: 'rgb(169 203 240 / 0.85)' }} aria-hidden />
            <div className="relative aspect-[4/5] overflow-hidden bg-cream sm:aspect-[4/3] lg:aspect-[4/5]">
              {photoCount ? <MainPhoto id={manicure.imageIds[photoIndex] ?? manicure.imageIds[0]} alt={`${title}, photo ${photoIndex + 1} of ${photoCount}`} /> : <ManicureCover manicure={manicure} />}
            </div>
            {photoCount > 1 && (
              <span className="absolute right-4 bottom-2 text-xs font-bold text-[#4E4760]" aria-hidden>
                {photoIndex + 1} / {photoCount}
              </span>
            )}
          </div>
          {photoCount > 1 && (
            <ul className="flex gap-2 overflow-x-auto pb-1" aria-label="Choose a photo">
              {manicure.imageIds.map((imgId, i) => (
                <li key={imgId} className="shrink-0">
                  <button
                    type="button"
                    onClick={() => setPhotoIndex(i)}
                    aria-pressed={i === photoIndex}
                    aria-label={`Show photo ${i + 1}`}
                    className={`block size-16 overflow-hidden bg-white p-1 shadow-[0_4px_10px_-5px_rgb(31_26_46/0.5)] transition-transform sm:size-20 ${i === photoIndex ? '-translate-y-1 -rotate-3 ring-2 ring-cherry' : 'ring-1 ring-ink/15 hover:-translate-y-0.5'}`}
                  >
                    <Thumb id={imgId} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* details */}
        <section className="relative min-w-0 space-y-7" aria-labelledby="mani-title">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-bold text-ink-soft">
              <CalendarHeart size={14} aria-hidden /> {formatDiaryDate(manicure.date)}
            </p>
            <h1 id="mani-title" className="accent mt-2 break-words text-[2.8rem] leading-[0.9] text-ink sm:text-[4.2rem]">
              {title}
            </h1>
            {wear && (
              <p className="mt-4 inline-flex -rotate-3 items-center gap-1.5 rounded-full border-2 border-double border-cherry px-3 py-1.5 text-xs font-bold text-cherry">
                <Hourglass size={13} aria-hidden /> {wear}
              </p>
            )}
          </div>

          <div>
            <h2 className="mb-2 text-xs font-bold text-ink-soft">Polishes</h2>
            {refs.length ? (
              <ul className="flex flex-wrap gap-2.5">
                {refs.map(({ id: pid, polish }) => (
                  <li key={pid}>
                    {polish ? (
                      <Link
                        to={`/stash/${polish.id}`}
                        className="flex items-center gap-2.5 border border-line-strong bg-white py-1.5 pr-3.5 pl-2 shadow-[var(--shadow-soft)] transition-transform hover:-translate-y-0.5 hover:-rotate-1"
                      >
                        <NailSwatch hex={polish.hex} finish={polish.finish} opacity={polish.opacity} secondaryHex={polish.secondaryHex} size={26} />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium text-ink">{polish.name}</span>
                          <span className="block truncate text-xs text-ink-faint">{polish.brand || 'No brand'}</span>
                        </span>
                      </Link>
                    ) : (
                      <span className="flex items-center gap-2.5 border border-dashed border-ink/50 py-1.5 pr-3.5 pl-2 text-sm text-ink-soft">
                        <span className="h-[26px] w-[18px] shrink-0 rounded-t-full border-2 border-dashed border-ink/40" aria-hidden />
                        A polish that has since been deleted
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-faint">No polishes noted.</p>
            )}
          </div>

          {(manicure.baseCoat || manicure.topCoat) && (
            <dl className="grid grid-cols-2 gap-6">
              <div className="min-w-0">
                <dt className="text-xs font-bold text-ink-soft">Base coat</dt>
                <dd className="mt-1 break-words text-base font-semibold text-ink">{manicure.baseCoat || '—'}</dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs font-bold text-ink-soft">Top coat</dt>
                <dd className="mt-1 break-words text-base font-semibold text-ink">{manicure.topCoat || '—'}</dd>
              </div>
            </dl>
          )}

          {manicure.notes && (
            <div>
              <h2 className="mb-1 text-xs font-bold text-ink-soft">Notes</h2>
              <p className="accent relative rotate-[-0.6deg] whitespace-pre-wrap break-words bg-butter px-5 py-4 text-[1.15rem] leading-[1.15] text-[#1F1A2E] shadow-[0_8px_16px_-10px_rgb(31_26_46/0.5)]">{manicure.notes}</p>
            </div>
          )}

          <div className="flex flex-wrap gap-3 pt-2">
            <Button variant="secondary" onClick={() => setEditing(true)}>
              <Pencil size={16} /> Edit
            </Button>
            <Button variant="danger" onClick={() => void handleDelete()} loading={deleting}>
              <Trash2 size={16} /> Delete
            </Button>
          </div>
        </section>
      </div>

      <ManicureForm open={editing} manicure={manicure} onClose={() => setEditing(false)} onSaved={() => setEditing(false)} />
    </div>
  )
}

function MainPhoto({ id, alt }: { id: string; alt: string }) {
  const { url, loading } = useStoredImageUrl(id)
  if (url) return <img src={url} alt={alt} className="size-full object-contain" />
  return loading ? <div className="skeleton size-full" /> : <div className="grid size-full place-items-center text-sm text-ink-faint">This photo is missing from this browser.</div>
}

function Thumb({ id }: { id: string }) {
  const { url } = useStoredImageUrl(id)
  return url ? <img src={url} alt="" className="size-full object-cover" /> : <div className="skeleton size-full" />
}
