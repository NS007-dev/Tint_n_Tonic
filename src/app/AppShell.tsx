import { Suspense, useEffect, useState } from 'react'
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

function SideLink({ item, end }: { item: NavItem; end?: boolean }) {
  const Icon = item.icon
  return (
    <NavLink
      to={item.to}
      end={end}
      className={({ isActive }) =>
        `group flex items-center gap-3 rounded-2xl px-3 py-2.5 transition-colors ${
          isActive ? 'bg-paper text-ink shadow-[var(--shadow-soft)] ring-1 ring-line' : 'text-ink-soft hover:bg-paper/60 hover:text-ink'
        }`
      }
    >
      {({ isActive }) => (
        <>
          <span
            className={`inline-flex size-8 items-center justify-center rounded-xl transition-colors ${
              isActive ? 'bg-cherry text-cream' : 'bg-white/60 text-ink-soft group-hover:text-cherry'
            }`}
          >
            <Icon size={16} />
          </span>
          <span className="min-w-0">
            <span className="block text-[0.93rem] leading-tight font-medium">{item.label}</span>
            <span className="block truncate text-xs text-ink-faint">{item.blurb}</span>
          </span>
        </>
      )}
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

  // scroll to top on page change
  useEffect(() => {
    window.scrollTo({ top: 0 })
    setMobileSearch(false)
  }, [location.pathname])

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[17rem_minmax(0,1fr)]">
      <a href="#main" className="sr-only z-50 rounded-full bg-ink px-4 py-2 text-cream focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
        Skip to content
      </a>

      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh flex-col gap-6 border-r border-line/70 bg-cream/60 px-4 py-6 backdrop-blur lg:flex">
        <Link to="/" className="px-2" aria-label="Tint&Tonic home">
          <Logo />
        </Link>
        <Button onClick={openNew} className="mx-1">
          <Plus size={17} /> Quick add polish
        </Button>
        <nav aria-label="Main" className="flex flex-1 flex-col gap-1 overflow-y-auto">
          <SideLink item={HOME} end />
          <div className="my-2 h-px bg-line/70" />
          {MAIN_NAV.map((item) => (
            <SideLink key={item.to} item={item} />
          ))}
          <div className="mt-auto pt-3">
            <SideLink item={SETTINGS} />
          </div>
        </nav>
        <p className="px-3 font-serif text-sm text-ink-faint italic">Your nails, your colours, your little studio.</p>
      </aside>

      <div className="flex min-w-0 flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-30 border-b border-line/60 bg-cream/80 backdrop-blur-md">
          <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-6 lg:px-10">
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
                  `inline-flex size-9 items-center justify-center rounded-full transition-colors lg:hidden ${isActive ? 'bg-ballet-soft text-cherry' : 'text-ink-soft hover:bg-ballet-soft'}`
                }
              >
                <SETTINGS.icon size={19} />
              </NavLink>
            </div>
          </div>
          {mobileSearch && (
            <div className="flex animate-fade-up items-center gap-2 border-t border-line/60 px-4 py-2.5 sm:hidden">
              <GlobalSearch autoFocus onDone={() => setMobileSearch(false)} />
              <IconButton label="Close search" onClick={() => setMobileSearch(false)}>
                <X size={18} />
              </IconButton>
            </div>
          )}
        </header>

        <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 pt-6 pb-28 sm:px-6 sm:pt-8 lg:px-10 lg:pb-16">
          {status === 'error' ? (
            <div className="card">
              <EmptyState
                title="Your studio couldn't open"
                tones={['#873D52', '#EBC4D2', '#873D52']}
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
        </main>
      </div>

      {/* Mobile / tablet bottom navigation */}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line/70 bg-paper/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
      >
        <ul className="mx-auto grid max-w-lg grid-cols-5">
          {MAIN_NAV.map((item) => {
            const Icon = item.icon
            const signature = item.to === '/try-on'
            return (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  className={({ isActive }) =>
                    `flex flex-col items-center gap-0.5 py-2 text-[0.68rem] font-medium transition-colors ${isActive ? 'text-cherry' : 'text-ink-soft'}`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span
                        className={`inline-flex items-center justify-center rounded-full transition-all ${
                          signature
                            ? `size-10 -mt-4 shadow-[var(--shadow-lift)] ${isActive ? 'bg-cherry-deep text-cream' : 'bg-cherry text-cream'}`
                            : `h-7 w-12 ${isActive ? 'bg-ballet-soft' : ''}`
                        }`}
                      >
                        <Icon size={signature ? 19 : 18} />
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
