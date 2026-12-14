import { useMemo } from 'react'
import { Link } from 'react-router'
import { ArrowRight, Camera, Plus } from 'lucide-react'
import { useStudioData } from '../../data/StudioDataProvider'
import { usePreferences } from '../../lib/preferences'
import { greeting, relativeDays } from '../../lib/format'
import { NailSwatch } from '../../components/NailSwatch'
import { EmptyState } from '../../components/EmptyState'
import { Button } from '../../components/Button'
import { usePolishEditor } from '../stash/PolishEditorProvider'
import { navItem } from '../../app/navigation'
import { FeaturedPalette } from './FeaturedPalette'
import { CombinationLinkList } from '../lab/CombinationLinkList'
import { ManicureLinkList } from '../diary/ManicureLinkList'

function SectionTitle({ title, to, linkLabel }: { title: string; to?: string; linkLabel?: string }) {
  return (
    <div className="mb-4 flex items-baseline justify-between gap-3">
      <h2 className="text-2xl text-ink">{title}</h2>
      {to && (
        <Link to={to} className="inline-flex items-center gap-1 text-sm text-cherry hover:underline hover:underline-offset-4">
          {linkLabel} <ArrowRight size={14} />
        </Link>
      )}
    </div>
  )
}

export function DashboardPage() {
  const { polishes, combinations, manicures, status } = useStudioData()
  const [prefs] = usePreferences()
  const { openNew } = usePolishEditor()
  const tryOn = navItem('/try-on')
  const lab = navItem('/lab')
  const diary = navItem('/diary')

  const own = polishes.filter((p) => !p.isDemo)
  const pool = prefs.showDemo ? polishes : own
  const recent = useMemo(() => [...pool].sort((a, b) => b.createdAt - a.createdAt).slice(0, 8), [pool])
  const favourites = pool.filter((p) => p.favourite)
  const fan = (favourites.length >= 3 ? favourites : recent).slice(0, 5)
  const finishesOwned = new Set(own.map((p) => p.finish)).size
  const demoCount = polishes.length - own.length
  const favCombos = combinations.filter((c) => c.favourite).slice(0, 4)
  const recentManis = manicures.slice(0, 3)

  return (
    <div className="space-y-10">
      {/* Hero */}
      <section className="grid gap-5 lg:grid-cols-12">
        <div className="card relative overflow-hidden p-6 sm:p-8 lg:col-span-8">
          <div className="pointer-events-none absolute -top-16 -right-10 size-64 rounded-full bg-ballet/40 blur-3xl" aria-hidden />
          <div className="pointer-events-none absolute -bottom-20 left-1/3 size-56 rounded-full bg-butter/50 blur-3xl" aria-hidden />
          <div className="relative grid items-center gap-6 sm:grid-cols-[minmax(0,1fr)_auto]">
            <div>
              <p className="eyebrow">{greeting()} · your little studio</p>
              <h1 className="mt-3 text-[2.6rem] leading-[1.02] text-ink sm:text-6xl">
                Every shade you love, <span className="text-cherry italic">in one</span> <span className="scribble">pretty place</span>.
              </h1>

              <dl className="mt-7 grid grid-cols-3 gap-4 sm:flex sm:flex-wrap sm:gap-x-8 sm:gap-y-4">
                <div>
                  <dt className="eyebrow">Polishes owned</dt>
                  <dd className="font-serif text-4xl text-ink tabular-nums" data-testid="owned-count">
                    {status === 'loading' ? '–' : own.length}
                  </dd>
                  {demoCount > 0 && prefs.showDemo && <dd className="text-xs text-ink-faint">+ {demoCount} sample shades</dd>}
                </div>
                <div>
                  <dt className="eyebrow">Favourites</dt>
                  <dd className="font-serif text-4xl text-ink tabular-nums">{favourites.length}</dd>
                </div>
                <div>
                  <dt className="eyebrow">Finishes owned</dt>
                  <dd className="font-serif text-4xl text-ink tabular-nums">{finishesOwned}</dd>
                </div>
              </dl>
            </div>

            {fan.length > 0 && (
              <div className="hidden h-48 w-56 items-end justify-center sm:flex" aria-hidden>
                {fan.map((p, i) => {
                  const mid = (fan.length - 1) / 2
                  return (
                    <div
                      key={p.id}
                      className="-mx-2.5 origin-bottom transition-transform duration-500 hover:-translate-y-2"
                      style={{ transform: `rotate(${(i - mid) * 11}deg) translateY(${Math.abs(i - mid) * 8}px)` }}
                    >
                      <NailSwatch hex={p.hex} finish={p.finish} opacity={p.opacity} secondaryHex={p.secondaryHex} size={54} />
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        {/* Try-On quick access */}
        <Link
          to={tryOn.to}
          className="group relative flex flex-col justify-between overflow-hidden rounded-[var(--radius-card)] bg-cherry p-6 text-cream shadow-[var(--shadow-lift)] sm:p-7 lg:col-span-4"
        >
          <div className="pointer-events-none absolute -right-8 -bottom-10 opacity-90" aria-hidden>
            <div className="flex rotate-[-18deg] items-end gap-1">
              {['#EBC4D2', '#F5E4A9', '#D9CBE9', '#F3C7B5'].map((c, i) => (
                <NailSwatch key={c} hex={c} finish={i % 2 ? 'pearl' : 'creme'} size={40 + i * 4} />
              ))}
            </div>
          </div>
          <div className="relative">
            <span className="inline-flex size-11 items-center justify-center rounded-2xl bg-cream/15 ring-1 ring-cream/25">
              <Camera size={20} />
            </span>
            <p className="mt-5 text-xs font-semibold tracking-[0.18em] text-ballet uppercase">Signature feature</p>
            <h2 className="mt-1 text-3xl leading-tight">Try-On Studio</h2>
            <p className="mt-2 max-w-[16rem] text-sm text-cream/80">Preview shades from your stash on your own nails through your camera, processed on your device.</p>
          </div>
          <span className="relative mt-6 inline-flex items-center gap-2 text-sm font-medium">
            {tryOn.ready ? 'Open the studio' : 'See what’s coming'}
            <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" />
            {!tryOn.ready && <span className="rounded-full bg-cream/15 px-2 py-0.5 text-[0.68rem] tracking-wide uppercase">In progress</span>}
          </span>
        </Link>
      </section>

      {/* Recently added + palette */}
      <section className="grid gap-5 lg:grid-cols-12">
        <div className="card p-5 sm:p-6 lg:col-span-7">
          <SectionTitle title="Recently added" to="/stash" linkLabel="Open stash" />
          {status === 'loading' ? (
            <div className="flex gap-3">
              {Array.from({ length: 5 }, (_, i) => (
                <div key={i} className="skeleton h-32 w-20" />
              ))}
            </div>
          ) : recent.length ? (
            <ul className="-mx-2 flex snap-x gap-1 overflow-x-auto px-2 pb-2">
              {recent.map((p) => (
                <li key={p.id} className="snap-start">
                  <Link to={`/stash/${p.id}`} className="group flex w-24 flex-col items-center rounded-2xl px-1 pt-2 pb-1 text-center transition-colors hover:bg-cream">
                    <span className="transition-transform duration-300 group-hover:-translate-y-1 group-hover:-rotate-3">
                      <NailSwatch hex={p.hex} finish={p.finish} opacity={p.opacity} secondaryHex={p.secondaryHex} size={40} />
                    </span>
                    <span className="mt-2 line-clamp-2 text-[0.8rem] leading-tight text-ink">{p.name}</span>
                    <span className="mt-0.5 text-[0.68rem] text-ink-faint">{p.isDemo ? 'Sample' : relativeDays(p.createdAt)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              compact
              title="No polishes yet"
              action={
                <Button size="sm" onClick={openNew}>
                  <Plus size={15} /> Add a polish
                </Button>
              }
            >
              Your newest bottles will line up here.
            </EmptyState>
          )}
        </div>

        <div className="lg:col-span-5">
          <FeaturedPalette pool={pool} />
        </div>
      </section>

      {/* Combos + manicures */}
      <section className="grid gap-5 lg:grid-cols-2">
        <div className="card p-5 sm:p-6">
          <SectionTitle title="Favourite combinations" to={lab.ready ? lab.to : undefined} linkLabel="Layering Lab" />
          {favCombos.length ? (
            <CombinationLinkList combinations={favCombos} />
          ) : combinations.length ? (
            <EmptyState compact title="No favourites pinned" tones={['#873D52', '#EBC4D2', '#F5E4A9']}>
              You have {combinations.length} saved combination{combinations.length === 1 ? '' : 's'}. Tap the heart on one in the Lab to pin it here.
            </EmptyState>
          ) : (
            <EmptyState compact title="No saved combinations yet" tones={['#873D52', '#EBC4D2', '#F5E4A9']}>
              {lab.ready
                ? 'Save a layering recipe in Layering Lab and favourite it to pin it here.'
                : 'Layering recipes you save and favourite will be pinned here once Layering Lab opens.'}
            </EmptyState>
          )}
        </div>

        <div className="card p-5 sm:p-6">
          <SectionTitle title="Recent manicures" to={diary.ready ? diary.to : undefined} linkLabel="Mani Diary" />
          {recentManis.length ? (
            <ManicureLinkList manicures={recentManis} />
          ) : (
            <EmptyState
              compact
              title="Your diary is blank"
              tones={['#F3C7B5', '#D9CBE9', '#F3C7B5']}
              action={
                diary.ready ? (
                  <Link to="/diary?new=1" className="text-sm text-cherry underline underline-offset-4">
                    Log a manicure
                  </Link>
                ) : undefined
              }
            >
              {diary.ready
                ? 'Log a manicure with a photo and the shades you used.'
                : 'Manicures you log, with photos and wear notes, will appear here once Mani Diary opens.'}
            </EmptyState>
          )}
        </div>
      </section>
    </div>
  )
}
