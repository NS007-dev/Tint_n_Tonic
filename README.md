# Tint&Tonic

*Your nails, your colours, your little studio.*

A personal nail polish studio that runs entirely in your browser: catalogue your stash, experiment with layering, try colours on with your camera, and keep a manicure diary. No accounts, no backend, no API keys. Your data stays on your device.

## Status

| Phase | Scope | State |
| --- | --- | --- |
| 1 | Project setup, design tokens, navigation, dashboard, My Stash | ✅ Done |
| 2 | Backup & restore (JSON / ZIP), import validation | Next |
| 3 | Layering Lab + canvas rendering | Planned |
| 4 | Try-On Studio (camera, MediaPipe hand tracking, nail regions) | Planned |
| 5 | Mani Diary + Colour Playground | Planned |
| 6 | Design polish, responsiveness, bug fixing | Planned |

Destinations that aren't built yet show an honest "arrives in phase N" page with no pretend controls.

IndexedDB persistence was brought forward into Phase 1, so that the My Stash CRUD actually survives a refresh. Phase 2 covers backup/restore on top of it.

## Getting started

Requires Node 20+ (developed on Node 22).

```bash
npm install
npm run dev        # http://localhost:5173
```

| Script | What it does |
| --- | --- |
| `npm run dev` | Vite dev server |
| `npm run build` | Type-check (`tsc -b`) then production build to `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run typecheck` | TypeScript only |
| `npm test` | Vitest unit + integration tests (jsdom + fake-indexeddb) |

## Stack

- **React 19 + TypeScript + Vite**
- **Tailwind CSS v4**: design tokens live in `src/styles/index.css` (`@theme`)
- **React Router 7**: data router (`createBrowserRouter`)
- **idb**: small promise wrapper around IndexedDB
- **lucide-react** icons; **Fraunces** (editorial serif) + **DM Sans** self-hosted through Fontsource, so they work offline
- **Vitest + Testing Library + fake-indexeddb** for tests

## Architecture

```
src/
  app/                 Shell, routes, navigation, global search, page header
  components/          Reusable UI: NailSwatch, Modal, Button, Feedback (confirm + toasts),
                       ColorField, ImageColorPicker, EmptyState
  data/                Domain types, IndexedDB schema (db.ts), repositories,
                       demo data, curated palettes, StudioDataProvider (React context)
  features/
    dashboard/         Home dashboard + palette of the day
    stash/             List, filters, detail page, add/edit form, global editor provider
    settings/          Preferences, sample data, storage info
    placeholder/       Honest "coming in phase N" page
  hooks/               useStoredImageUrl (IndexedDB blob → object URL)
  lib/                 color.ts (hex/HSL/Lab, CIEDE2000, colour families), image.ts,
                       preferences.ts (localStorage), format.ts, id.ts
  test/                Test setup + render helpers
```

### Data

| Where | What |
| --- | --- |
| IndexedDB `tint-and-tonic` | `polishes`, `images` (photo Blobs), `combinations`, `manicures`, `meta` |
| localStorage `tt.preferences.v1` | Nail shape, show samples, stash sort, reduce motion |

- Photos are downscaled (max 1400 px) and re-encoded as JPEG before storage.
- Replacing or deleting a polish also deletes its photo.
- **Sample shades** use fictional brands and are flagged `isDemo`. They're labelled "Sample", never counted as "owned", can be hidden or removed in Settings, and are not re-seeded after removal.

### Colour maths

`lib/color.ts` implements sRGB → CIELAB (D65) and **CIEDE2000**, verified against the Sharma et al. reference data in the tests. It drives "close relatives", the palette-of-the-day matching and, later, the dupe finder. The UI always calls matches *approximate*.

## Deployment (static)

`npm run build` produces a static `dist/` folder. The app uses browser history routing, so the host must serve `index.html` for unknown paths:

- **Netlify**: add `public/_redirects` with `/*  /index.html  200`
- **Vercel**: works out of the box for Vite SPAs
- **Cloudflare Pages**: SPA fallback is automatic when there's no `404.html`

(Offline caching and full deployment notes will be added in later phases.)

## Licence

MIT. See [LICENSE](LICENSE).
