import { useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { Plus } from 'lucide-react'
import { PageHeader } from '../../app/PageHeader'
import { Button } from '../../components/Button'
import { EmptyState } from '../../components/EmptyState'
import { useStudioData } from '../../data/StudioDataProvider'
import { ManicureCard } from './ManicureCard'
import { ManicureForm } from './ManicureForm'
import { groupByMonth } from './diaryModel'

const TILTS = [-2.4, 1.6, -0.8, 2.2, -1.8, 1]

/** /diary — a month-by-month scrapbook of logged manicures. `?new=1` opens the log form. */
export function DiaryPage() {
  const { status, manicures } = useStudioData()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  // wait for the studio data so the form isn't mounted twice (which would reset what was typed)
  const formOpen = params.get('new') === '1' && status === 'ready'
  const groups = useMemo(() => groupByMonth(manicures), [manicures])

  const openForm = () => setParams((p) => (p.set('new', '1'), p))
  const closeForm = () => setParams((p) => (p.delete('new'), p), { replace: true })

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Your journal"
        title="Mani Diary"
        subtitle="Every manicure you've worn: the photos, the shades and how long it lasted."
        art={
          <p className="accent relative mb-6 -rotate-6 text-[1.35rem] text-cherry" aria-hidden>
            fresh set every
            <br />
            two weeks ♡
            <svg viewBox="0 0 60 30" className="absolute -bottom-6 -left-12 w-14 text-cherry" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <path d="M58 4 C40 6 22 12 6 24 M6 24 l3 -10 M6 24 l10 -2" />
            </svg>
          </p>
        }
        actions={
          <Button onClick={openForm}>
            <Plus size={17} /> Log a manicure
          </Button>
        }
      />

      {status === 'loading' ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4" aria-busy="true" aria-label="Loading your diary">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="skeleton aspect-[4/5]" />
          ))}
        </div>
      ) : manicures.length === 0 ? (
        <div className="relative mx-auto max-w-lg rotate-[-1deg] bg-white px-6 py-2 shadow-[0_10px_24px_-14px_rgb(31_26_46/0.5)] ring-1 ring-ink/10">
          <span className="tape -top-3 left-8 -rotate-6" aria-hidden />
          <span className="tape -top-3 right-8 rotate-6" style={{ ['--tape' as string]: 'rgb(191 227 165 / 0.85)' }} aria-hidden />
          <EmptyState
            title="Your diary is blank"
            tones={['#FFB48F', '#C9B6F2', '#FFB3CB']}
            action={
              <Button onClick={openForm}>
                <Plus size={17} /> Log your first manicure
              </Button>
            }
          >
            Add a photo of your nails, the shades you used and how long it lasted. Everything stays in this browser.
          </EmptyState>
        </div>
      ) : (
        <div className="space-y-14">
          {groups.map((g) => (
            <section key={g.key} aria-labelledby={`month-${g.key}`}>
              <div className="mb-7 flex items-center gap-4">
                <h2 id={`month-${g.key}`} className="accent text-[2.2rem] leading-none text-ink">
                  {g.label}
                </h2>
                <span className="-rotate-3 rounded-full border border-cherry px-2.5 py-1 text-xs font-bold text-cherry">
                  {g.items.length} manicure{g.items.length > 1 ? 's' : ''}
                </span>
                <span className="h-px flex-1 bg-ink/20" aria-hidden />
              </div>
              <ul className="grid grid-cols-2 gap-x-4 gap-y-9 sm:grid-cols-3 sm:gap-x-7 lg:grid-cols-4">
                {g.items.map((m, i) => (
                  <li key={m.id} className="min-w-0">
                    <ManicureCard manicure={m} tilt={TILTS[i % TILTS.length]} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      <ManicureForm open={formOpen} manicure={null} onClose={closeForm} onSaved={(m) => navigate(`/diary/${m.id}`, { replace: true })} />
    </div>
  )
}
