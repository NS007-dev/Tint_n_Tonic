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
            <Link to="/diary" className="text-cherry underline underline-offset-4">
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
      <Link to="/diary" className="inline-flex items-center gap-1.5 text-sm text-ink-soft hover:text-cherry">
        <ArrowLeft size={16} /> Mani Diary
      </Link>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-start">
        {/* photos */}
        <section aria-label="Photos" className="min-w-0 space-y-3">
          <div className="relative aspect-[4/5] overflow-hidden rounded-3xl bg-ballet-soft ring-1 ring-line sm:aspect-[4/3] lg:aspect-[4/5]">
            {photoCount ? <MainPhoto id={manicure.imageIds[photoIndex] ?? manicure.imageIds[0]} alt={`${title}, photo ${photoIndex + 1} of ${photoCount}`} /> : <ManicureCover manicure={manicure} />}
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
                    className={`block size-16 overflow-hidden rounded-xl ring-2 transition-shadow sm:size-20 ${i === photoIndex ? 'ring-cherry' : 'ring-transparent hover:ring-line-strong'}`}
                  >
                    <Thumb id={imgId} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* details */}
        <section className="card min-w-0 space-y-5 p-5 sm:p-6" aria-labelledby="mani-title">
          <div>
            <p className="eyebrow flex items-center gap-1.5">
              <CalendarHeart size={14} aria-hidden /> {formatDiaryDate(manicure.date)}
            </p>
            <h1 id="mani-title" className="mt-1 break-words font-serif text-3xl leading-tight text-ink sm:text-4xl">
              {title}
            </h1>
            {wear && (
              <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-butter-soft px-3 py-1 text-sm text-ink-soft">
                <Hourglass size={14} aria-hidden /> {wear}
              </p>
            )}
          </div>

          <div>
            <h2 className="field-label">Polishes</h2>
            {refs.length ? (
              <ul className="space-y-1.5">
                {refs.map(({ id: pid, polish }) => (
                  <li key={pid}>
                    {polish ? (
                      <Link to={`/stash/${polish.id}`} className="flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-ballet-soft/60">
                        <NailSwatch hex={polish.hex} finish={polish.finish} opacity={polish.opacity} secondaryHex={polish.secondaryHex} size={26} />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium text-ink">{polish.name}</span>
                          <span className="block truncate text-xs text-ink-faint">{polish.brand || 'No brand'}</span>
                        </span>
                      </Link>
                    ) : (
                      <span className="flex items-center gap-3 px-2 py-1.5 text-sm text-ink-faint">
                        <span className="size-[26px] shrink-0 rounded-full border-2 border-dashed border-line-strong" aria-hidden />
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
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div className="min-w-0 rounded-xl bg-cream px-3 py-2 ring-1 ring-line">
                <dt className="text-xs text-ink-faint">Base coat</dt>
                <dd className="break-words text-ink">{manicure.baseCoat || '—'}</dd>
              </div>
              <div className="min-w-0 rounded-xl bg-cream px-3 py-2 ring-1 ring-line">
                <dt className="text-xs text-ink-faint">Top coat</dt>
                <dd className="break-words text-ink">{manicure.topCoat || '—'}</dd>
              </div>
            </dl>
          )}

          {manicure.notes && (
            <div>
              <h2 className="field-label">Notes</h2>
              <p className="whitespace-pre-wrap break-words rounded-xl bg-butter-soft/50 px-3 py-2.5 font-serif text-[0.95rem] italic leading-relaxed text-ink-soft">{manicure.notes}</p>
            </div>
          )}

          <div className="flex flex-wrap gap-2 border-t border-line pt-4">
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
