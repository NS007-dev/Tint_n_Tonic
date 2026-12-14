import { Suspense, useEffect, useLayoutEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { Plus, Search, X } from 'lucide-react'
import { useStudioData } from '../data/StudioDataProvider'
import { usePolishEditor } from '../features/stash/PolishEditorProvider'
import { usePreferences } from '../lib/preferences'
import { Button, IconButton } from '../components/Button'
import { EmptyState } from '../components/EmptyState'
import { GlobalSearch } from './GlobalSearch'
import { Logo } from './Logo'
import { HOME, MAIN_NAV, SETTINGS, type NavItem } from './navigation'

/** Cap colour for each destination: the range on the shelf. */
const TONE: Record<string, string> = {
  '/': '#1F1A2E',
  '/stash': '#F7C5D5',
  '/lab': '#BFE3A5',
  '/try-on': '#FFE27A',
  '/diary': '#FFE27A',
  '/playground': '#C9B6F2',
  '/settings': '#A9CBF0',
}

/** Which identity the current route wears (see [data-section] in index.css). */
export function sectionOf(pathname: string): string {
  const first = pathname.split('/')[1]
  return first ? first : 'home'
}

function SideLink({ item, end, index }: { item: NavItem; end?: boolean; index?: number }) {
  const tone = TONE[item.to]
  return (
    <NavLink
      to={item.to}
      end={end}
      title={item.blurb}
      className={({ isActive }) =>
        `group relative flex items-center gap-2.5 rounded-xl px-3 py-2 transition-[background,transform,box-shadow] duration-200 ${
          isActive ? 'text-[#3B2734] shadow-[var(--shadow-soft)]' : 'text-ink-soft hover:translate-x-0.5 hover:bg-ballet-soft hover:text-ink'
        }`
      }
      style={({ isActive }) => (isActive ? { background: item.to === '/' ? '#FFFFFF' : `color-mix(in oklab, ${tone} 55%, white)` } : undefined)}
    >
      <span
        className="size-3.5 shrink-0 rounded-full shadow-[inset_0_-2px_3px_rgb(0_0_0/0.12),inset_0_2px_2px_rgb(255_255_255/0.6)] transition-transform group-hover:scale-125"
        data-index={index}
        style={{ background: item.to === '/' ? 'conic-gradient(#C8264F 0 25%, #FFE27A 0 50%, #BFE3A5 0 75%, #C9B6F2 0)' : item.to === '/stash' ? '#C8264F' : tone }}
        aria-hidden
      />
      <span className="min-w-0 flex-1 truncate text-[1rem] font-bold">{item.label}</span>
    </NavLink>
  )
}

export function AppShell() {
  const { status, error, reload } = useStudioData()
  const { openNew } = usePolishEditor()
  const [prefs] = usePreferences()
  const location = useLocation()
  const [mobileSearch, setMobileSearch] = useState(false)

  useEffect(() => {
    document.documentElement.dataset.reduceMotion = String(prefs.reduceMotion)
  }, [prefs.reduceMotion])

  // Each destination wears its own identity; on <html> so dialogs (portals) match too.
  const section = sectionOf(location.pathname)
  useLayoutEffect(() => {
    document.documentElement.dataset.section = section
  }, [section])

  // scroll to top on page change
  useEffect(() => {
    window.scrollTo({ top: 0 })
    setMobileSearch(false)
  }, [location.pathname])

  return (
    <div data-section={section} className="min-h-dvh bg-cream lg:grid lg:grid-cols-[16.5rem_minmax(0,1fr)]">
      <a href="#main" className="sr-only z-50 rounded-2xl bg-ink px-4 py-2 text-cream focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
        Skip to content
      </a>

      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh flex-col gap-5 border-r border-line-strong bg-cream px-4 pt-0 pb-5 lg:flex">
        <div className="range-stripe -mx-4 h-2 shrink-0" aria-hidden />
        <Link to="/" className="px-1 pt-2" aria-label="Tint&Tonic home">
          <Logo stacked />
        </Link>
        <Button onClick={openNew} className="mr-1">
          <Plus size={17} /> Quick add polish
        </Button>
        <nav aria-label="Main" className="-mx-1 flex flex-1 flex-col gap-1 overflow-y-auto px-1 py-1">
          <SideLink item={HOME} end />
          <p className="mt-3 mb-1 px-3 text-xs font-bold text-cherry-soft">the studio</p>
          {MAIN_NAV.map((item, i) => (
            <SideLink key={item.to} item={item} index={i + 1} />
          ))}
          <div className="mt-auto pt-3">
            <SideLink item={SETTINGS} />
          </div>
        </nav>
        <p className="accent px-1 text-[1.05rem] leading-tight text-cherry">
          Your nails, your colours,
          <br />
          your little studio.
        </p>
      </aside>

      <div className="section-surface flex min-w-0 flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-30 border-b border-line-strong bg-cream">
          <div className="range-stripe h-1.5 lg:hidden" aria-hidden />
          <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4 sm:h-16 sm:px-6 lg:px-10">
            <Link to="/" className="lg:hidden" aria-label="Tint&Tonic home">
              <Logo compact />
            </Link>
            <div className="hidden max-w-md flex-1 sm:block">
              <GlobalSearch />
            </div>
            <div className="ml-auto flex items-center gap-1">
              <IconButton label="Search" className="sm:hidden" onClick={() => setMobileSearch(true)}>
                <Search size={19} />
              </IconButton>
              <Button size="sm" onClick={openNew} className="lg:hidden" aria-label="Quick add polish">
                <Plus size={16} /> <span className="hidden min-[400px]:inline">Add</span>
              </Button>
              <NavLink
                to={SETTINGS.to}
                aria-label="Settings"
                title="Settings"
                className={({ isActive }) =>
                  `inline-flex size-9 items-center justify-center rounded-xl transition-colors lg:hidden ${isActive ? 'bg-powder-soft text-[#3B2734]' : 'text-ink-soft hover:bg-ballet-soft'}`
                }
              >
                <SETTINGS.icon size={19} />
              </NavLink>
            </div>
          </div>
          {mobileSearch && (
            <div className="flex animate-fade-up items-center gap-2 border-t border-ink/15 px-4 py-2.5 sm:hidden">
              <GlobalSearch autoFocus onDone={() => setMobileSearch(false)} />
              <IconButton label="Close search" onClick={() => setMobileSearch(false)}>
                <X size={18} />
              </IconButton>
            </div>
          )}
        </header>

        <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 pt-7 pb-32 sm:px-6 sm:pt-10 lg:px-10 lg:pb-16">
          {status === 'error' ? (
            <div className="card">
              <EmptyState
                title="Your studio couldn't open"
                tones={['#D81E3A', '#FFB3CB', '#D81E3A']}
                action={<Button onClick={() => void reload()}>Try again</Button>}
              >
                {error} Tint&amp;Tonic stores everything in this browser (IndexedDB). Private or incognito windows, or strict storage
                settings, can block it.
              </EmptyState>
            </div>
          ) : (
            <div key={location.pathname} className="animate-fade-up">
              <Suspense
                fallback={
                  <div className="space-y-4" aria-busy="true" aria-label="Loading">
                    <div className="skeleton h-14 w-64" />
                    <div className="skeleton h-80" />
                  </div>
                }
              >
                <Outlet />
              </Suspense>
            </div>
          )}

          {/* creator footer: shared by every page */}
          <footer className="mt-20 border-t border-line pt-8 pb-2 text-center">
            <span className="mx-auto mb-4 block h-1 w-10 rounded-full bg-cherry-soft/70" aria-hidden />
            <p className="display text-[1rem] tracking-[-0.01em] text-ink">
              An independent project by <span className="text-cherry">Noorin Sakhi</span>.
            </p>
            <p className="mt-2 text-xs text-ink-faint">A little space for all things nails.</p>
            <p className="mt-3 text-[0.7rem] font-semibold tracking-wide text-ink-faint">© 2026 Noorin Sakhi · Tint&amp;Tonic</p>
          </footer>
        </main>
      </div>

      {/* Mobile / tablet bottom navigation: a row of caps */}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line-strong bg-cream pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        <ul className="mx-auto grid max-w-lg grid-cols-5">
          {MAIN_NAV.map((item) => {
            const Icon = item.icon
            const signature = item.to === '/try-on'
            const tone = TONE[item.to]
            return (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  className={({ isActive }) =>
                    `relative flex flex-col items-center gap-1 pt-2 pb-1.5 text-[0.7rem] font-semibold transition-colors ${isActive ? 'text-ink' : 'text-ink-soft'}`
                  }
                >
                  {({ isActive }) => (
                    <>
                      
                      <span
                        className={`inline-flex items-center justify-center transition-transform ${
                          signature
                            ? `-mt-5 size-12 rounded-2xl bg-cherry text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.3),0_10px_20px_-8px_rgb(200_38_79/0.8)] ${isActive ? 'ring-4 ring-ballet' : ''}`
                            : `h-7 w-11 rounded-xl ${isActive ? 'text-[#3B2734]' : ''}`
                        }`}
                        style={isActive && !signature ? { background: `color-mix(in oklab, ${tone} 55%, white)` } : undefined}
                      >
                        <Icon size={signature ? 21 : 18} />
                      </span>
                      {item.short}
                    </>
                  )}
                </NavLink>
              </li>
            )
          })}
        </ul>
      </nav>
    </div>
  )
}
