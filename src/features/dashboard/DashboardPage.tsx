import { useMemo } from 'react'
import { Link } from 'react-router'
import { ArrowRight, ArrowUpRight, Plus } from 'lucide-react'
import { useStudioData } from '../../data/StudioDataProvider'
import { FINISH_LABELS } from '../../data/types'
import { usePreferences } from '../../lib/preferences'
import { greeting, relativeDays } from '../../lib/format'
import { PolishBottle } from '../../components/PolishBottle'
import { HandIllustration } from '../../components/HandIllustration'
import { EmptyState } from '../../components/EmptyState'
import { Button } from '../../components/Button'
import { usePolishEditor } from '../stash/PolishEditorProvider'
import { navItem } from '../../app/navigation'
import { FeaturedPalette } from './FeaturedPalette'
import { CombinationLinkList } from '../lab/CombinationLinkList'
import { ManicureLinkList } from '../diary/ManicureLinkList'

/** Numbered section title, like a contents line in a small magazine. */
function Kicker({ n, title, to, linkLabel }: { n: string; title: string; to?: string; linkLabel?: string }) {
  return (
    <div className="mb-5 flex items-end justify-between gap-3 border-b border-line-strong pb-2">
      <h2 className="flex items-baseline gap-3 text-[2rem] leading-none text-ink sm:text-[2.4rem]">
        <span className="text-xs font-bold font-normal text-ink-faint">{n}</span>
        {title}
      </h2>
      {to && (
        <Link to={to} className="group inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-ink">
          <span className="underline decoration-[var(--sec)] decoration-2 underline-offset-4 group-hover:decoration-ink">{linkLabel}</span>
          <ArrowUpRight size={15} className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </Link>
      )}
    </div>
  )
}

/** ISO week number, used as the "issue" on the cover. */
function weekOfYear(d = new Date()) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
  const day = t.getUTCDay() || 7
  t.setUTCDate(t.getUTCDate() + 4 - day)
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1))
  return Math.ceil(((t.getTime() - yearStart.getTime()) / 86400000 + 1) / 7)
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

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
  const star = favourites[0] ?? recent[0]
  const handNails = (favourites.length >= 3 ? favourites : recent).slice(0, 5).map((p) => p.hex)
  const finishesOwned = new Set(own.map((p) => p.finish)).size
  const demoCount = polishes.length - own.length
  const favCombos = combinations.filter((c) => c.favourite).slice(0, 4)
  const recentManis = manicures.slice(0, 3)
  const today = new Date()

  return (
    <div className="space-y-16 sm:space-y-20">
      {/* ── The cover ─────────────────────────────────────────── */}
      <section className="grid gap-8 lg:grid-cols-12 lg:gap-6" aria-label="Cover">
        <div className="lg:col-span-7">
          <p className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-line-strong pb-2 text-xs font-bold text-ink-soft">
            <span>Issue Nº {weekOfYear(today)}</span>
            <span>{today.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
            <span className="accent ml-auto text-[1rem] font-normal text-cherry">{greeting()}</span>
          </p>

          <h1 className="display mt-6 text-[3.9rem] text-ink sm:text-[5.6rem] xl:text-[6.6rem]">
            <span className="text-cherry tabular-nums" data-testid="owned-count">
              {status === 'loading' ? '–' : own.length}
            </span>{' '}
            {own.length === 1 ? 'bottle' : 'bottles'}
            <span className="accent mt-1 block text-[0.52em] text-cherry">in the drawer.</span>
          </h1>

          <p className="mt-7 max-w-xl text-xs font-semibold leading-[1.9] text-ink-soft">
            <span className="mr-2 bg-ink px-1.5 py-0.5 text-cream">Contents</span>
            {plural(favourites.length, 'favourite')}, {plural(finishesOwned, 'finish', 'finishes')}, {plural(combinations.length, 'layering recipe')} and{' '}
            {plural(manicures.length, 'manicure')} in the diary.
          </p>
          {demoCount > 0 && prefs.showDemo && <p className="mt-1 text-xs font-semibold text-ink-faint">+ {demoCount} sample shades</p>}

          <div className="mt-8 flex flex-wrap gap-3">
            <Button size="lg" onClick={openNew}>
              <Plus size={18} /> Add a polish
            </Button>
            <Link
              to="/stash"
              className="inline-flex h-12 items-center gap-2 rounded-lg border border-line-strong bg-paper px-5 font-semibold shadow-[var(--shadow-soft)] transition-[transform,box-shadow] hover:-translate-y-px hover:shadow-[var(--shadow-lift)]"
            >
              Open My Stash <ArrowRight size={17} />
            </Link>
          </div>
        </div>

        {/* cover star: the polish colour is the picture */}
        <div className="lg:col-span-5">
          {star ? (
            <Link
              to={`/stash/${star.id}`}
              className="group relative flex h-full min-h-[22rem] items-end justify-center overflow-hidden rounded-2xl border border-line-strong"
              style={{ background: star.hex }}
            >
              <span className="absolute top-3 left-3 z-10 bg-paper px-2 py-1 text-xs font-bold text-ink ring-1 ring-ink">
                {star.favourite ? 'Cover star · a favourite' : 'Cover star · newest'}
              </span>
              {/* spotlight disc so the bottle reads against its own colour */}
              <span className="absolute top-12 right-[-3rem] size-72 rounded-full border border-line-strong bg-cream sm:right-[-2rem]" aria-hidden />
              <span className="absolute top-20 right-10 rotate-[8deg] transition-transform duration-500 ease-[var(--ease-pop)] group-hover:rotate-[-2deg] sm:right-16">
                <PolishBottle hex={star.hex} finish={star.finish} opacity={star.opacity} secondaryHex={star.secondaryHex} height={200} />
              </span>
              <span className="relative z-10 m-4 mr-auto max-w-[70%] -rotate-2 border border-line-strong bg-paper px-4 py-3 shadow-[var(--shadow-soft)]">
                <span className="display block text-[2.2rem] text-ink">{star.name}</span>
                <span className="mt-1 block text-sm text-ink-soft">{star.brand || 'Unknown brand'}</span>
                <span className="mono mt-2 block text-[0.62rem] text-ink-soft">
                  {star.hex} · {FINISH_LABELS[star.finish]}
                </span>
              </span>
            </Link>
          ) : (
            <div className="flex h-full min-h-[22rem] items-center justify-center rounded-2xl border border-dashed border-ink/50">
              <EmptyState compact title="No cover star yet">
                Add a polish and it gets the cover.
              </EmptyState>
            </div>
          )}
        </div>
      </section>

      {/* ── The shelf ─────────────────────────────────────────── */}
      <section>
        <Kicker n="01" title="Recently added" to="/stash" linkLabel="Open stash" />
        {status === 'loading' ? (
          <div className="flex gap-4">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="skeleton h-36 w-20" />
            ))}
          </div>
        ) : recent.length ? (
          <ul className="-mx-4 flex snap-x items-start overflow-x-auto px-4 pt-3 sm:mx-0 sm:px-0">
            {recent.map((p, i) => (
              <li key={p.id} className="snap-start">
                <Link to={`/stash/${p.id}`} className="group flex w-[7rem] flex-col items-center text-center">
                  <span className="flex h-[7.25rem] items-end transition-transform duration-300 ease-[var(--ease-pop)] group-hover:-translate-y-2 group-hover:-rotate-6">
                    <PolishBottle hex={p.hex} finish={p.finish} opacity={p.opacity} secondaryHex={p.secondaryHex} height={i % 3 === 0 ? 112 : 96} />
                  </span>
                  {/* the shelf plank */}
                  <span className="mt-0 block h-[5px] w-full bg-ink" aria-hidden />
                  <span className="mt-2 line-clamp-2 px-1 text-[0.85rem] leading-tight font-semibold text-ink">{p.name}</span>
                  <span className="mt-1 text-xs font-semibold text-ink-faint">{p.isDemo ? 'Sample' : relativeDays(p.createdAt)}</span>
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
      </section>

      {/* ── Vanity invitation + palette ───────────────────────── */}
      <section className="grid gap-6 lg:grid-cols-12">
        <Link
          to={tryOn.to}
          className="group relative flex items-center overflow-hidden rounded-2xl border border-line-strong bg-[radial-gradient(ellipse_at_30%_20%,#6b2f4a,#2a1520_70%)] text-[#FFF3EA] lg:col-span-7"
        >
          <span className="vanity-bulbs absolute inset-x-2 top-0 h-10" aria-hidden />
          <span className="vanity-bulbs absolute inset-x-2 bottom-0 h-10" aria-hidden />
          <div className="relative grid w-full items-center gap-4 px-6 py-12 sm:grid-cols-[1fr_auto] sm:px-9">
            <div>
              <p className="text-xs font-bold text-[#FFE27A]">02 · Signature feature</p>
              <h2 className="display mt-3 text-[3.4rem] text-[#F8F1E6] sm:text-[4.4rem]">Try-On Studio</h2>
              <p className="mt-3 max-w-sm text-[0.95rem] leading-snug text-[#CFC5D8]">
                Preview shades from your stash on your own nails through your camera, processed on your device.
              </p>
              <span className="mt-6 inline-flex items-center gap-2 border-b-2 border-[#FFE27A] pb-0.5 font-semibold">
                {tryOn.ready ? 'Step into the vanity' : 'See what’s coming'}
                <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" />
              </span>
            </div>
            <div className="hidden justify-self-center transition-transform duration-500 ease-[var(--ease-pop)] group-hover:-rotate-3 sm:block">
              <HandIllustration nails={handNails.length ? handNails : ['#D81E3A']} width={170} />
            </div>
          </div>
        </Link>

        <div className="lg:col-span-5">
          <FeaturedPalette pool={pool} />
        </div>
      </section>

      {/* ── Recipes + diary ───────────────────────────────────── */}
      <section className="grid gap-12 lg:grid-cols-12 lg:gap-8">
        <div className="lg:col-span-7">
          <Kicker n="03" title="Favourite combinations" to={lab.ready ? lab.to : undefined} linkLabel="Layering Lab" />
          {favCombos.length ? (
            <CombinationLinkList combinations={favCombos} />
          ) : combinations.length ? (
            <EmptyState compact title="No favourites pinned" tones={['#BFE3A5', '#FFB3CB', '#FFE27A']}>
              You have {combinations.length} saved combination{combinations.length === 1 ? '' : 's'}. Tap the heart on one in the Lab to pin it here.
            </EmptyState>
          ) : (
            <EmptyState compact title="No saved combinations yet" tones={['#BFE3A5', '#FFB3CB', '#FFE27A']}>
              {lab.ready
                ? 'Save a layering recipe in Layering Lab and favourite it to pin it here.'
                : 'Layering recipes you save and favourite will be pinned here once Layering Lab opens.'}
            </EmptyState>
          )}
        </div>

        <div className="lg:col-span-5">
          <Kicker n="04" title="Recent manicures" to={diary.ready ? diary.to : undefined} linkLabel="Mani Diary" />
          {recentManis.length ? (
            <ManicureLinkList manicures={recentManis} />
          ) : (
            <EmptyState
              compact
              title="Your diary is blank"
              tones={['#FFB48F', '#FFE27A', '#C9B6F2']}
              action={
                diary.ready ? (
                  <Link to="/diary?new=1" className="font-semibold text-ink underline decoration-[#FFE27A] decoration-[3px] underline-offset-4">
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

