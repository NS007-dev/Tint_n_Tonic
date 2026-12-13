import { BookHeart, Camera, FlaskConical, House, Palette, Settings, Sparkles, type LucideIcon } from 'lucide-react'

export interface NavItem {
  to: string
  label: string
  short: string
  icon: LucideIcon
  blurb: string
  /** Phase in which the feature is built; false until it is genuinely usable. */
  ready: boolean
  phase?: number
}

export const HOME: NavItem = { to: '/', label: 'Studio', short: 'Home', icon: House, blurb: 'Your dashboard', ready: true }

export const MAIN_NAV: NavItem[] = [
  { to: '/stash', label: 'My Stash', short: 'Stash', icon: Palette, blurb: 'Every bottle you own', ready: true },
  { to: '/lab', label: 'Layering Lab', short: 'Lab', icon: FlaskConical, blurb: 'Stack, sandwich & compare', ready: false, phase: 3 },
  { to: '/try-on', label: 'Try-On Studio', short: 'Try-On', icon: Camera, blurb: 'Live colour on your nails', ready: false, phase: 4 },
  { to: '/diary', label: 'Mani Diary', short: 'Diary', icon: BookHeart, blurb: 'Your manicure journal', ready: false, phase: 5 },
  { to: '/playground', label: 'Colour Playground', short: 'Play', icon: Sparkles, blurb: 'Randomise, match & dream', ready: false, phase: 5 },
]

export const SETTINGS: NavItem = { to: '/settings', label: 'Settings & backup', short: 'Settings', icon: Settings, blurb: 'Preferences & data', ready: true }

export const navItem = (to: string) => [HOME, ...MAIN_NAV, SETTINGS].find((n) => n.to === to)!
