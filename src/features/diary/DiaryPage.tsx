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

const TILTS = [-1.2, 0.8, -0.4, 1.1, -0.9, 0.5]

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
        title={
          <>
            Mani <span className="scribble italic">Diary</span>
          </>
        }
        subtitle="Every manicure you've worn: the photos, the shades and how long it lasted."
        actions={
          <Button onClick={openForm}>
            <Plus size={17} /> Log a manicure
          </Button>
        }
      />

      {status === 'loading' ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4" aria-busy="true" aria-label="Loading your diary">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="skeleton aspect-[4/5] rounded-2xl" />
          ))}
        </div>
      ) : manicures.length === 0 ? (
        <div className="card">
          <EmptyState
            title="Your diary is blank"
            tones={['#F3C7B5', '#D9CBE9', '#EBC4D2']}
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
        <div className="space-y-10">
          {groups.map((g) => (
            <section key={g.key} aria-labelledby={`month-${g.key}`}>
              <div className="mb-4 flex items-baseline gap-3">
                <h2 id={`month-${g.key}`} className="font-serif text-2xl text-ink">
                  {g.label}
                </h2>
                <span className="text-sm text-ink-faint">
                  {g.items.length} manicure{g.items.length > 1 ? 's' : ''}
                </span>
              </div>
              <ul className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-4">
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
