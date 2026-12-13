# Tint&Tonic

*Your nails, your colours, your little studio.*

A personal nail polish studio that runs entirely in your browser: catalogue your stash, experiment with layering, try colours on with your camera, and keep a manicure diary. No accounts, no backend, no API keys. Your data stays on your device.

## Status

| Phase | Scope | State |
| --- | --- | --- |
| 1 | Project setup, design tokens, navigation, dashboard, My Stash | ✅ Done |
| 2 | Backup & restore (JSON / ZIP), validated non-destructive import | ✅ Done |
| 3 | Layering Lab: canvas layering, saved combinations, comparison | ✅ Done |
| 4 | Try-On Studio (camera, MediaPipe hand tracking, nail regions) | Next |
| 5 | Mani Diary + Colour Playground | Planned |
| 6 | Design polish, responsiveness, bug fixing | Planned |

Destinations that aren't built yet show an honest "arrives in phase N" page with no pretend controls.

IndexedDB persistence was brought forward into Phase 1, so that the My Stash CRUD actually survives a refresh. Phase 2 added backup and restore on top of it.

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
- **fflate** (MIT): ZIP creation and reading for backups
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
    backup/            Backup format, exporter, reader/validator, import planner, atomic commit
  features/
    dashboard/         Home dashboard + palette of the day
    stash/             List, filters, detail page, add/edit form, global editor provider
    settings/          Preferences, sample data, storage info
    backup/            Backup & Restore section + import preview dialog
    lab/               Layering Lab: workspace, layer cards, polish picker, save dialog,
                       saved gallery, compare page, pure reducer (labModel.ts)
    placeholder/       Honest "coming in phase N" page
  hooks/               useStoredImageUrl (IndexedDB blob → object URL)
  lib/                 layering/ (compose.ts: coverage + compositing maths; render.ts: Canvas renderer),
                       nailShapes.ts (shared nail outlines), random.ts (seeded PRNG),
                       color.ts (hex/HSL/Lab, CIEDE2000, colour families), image.ts,
                       preferences.ts (localStorage), format.ts, id.ts
  test/                Test setup + render helpers
```

### Data

| Where | What |
| --- | --- |
| IndexedDB `tint-and-tonic` | `polishes`, `images` (photo Blobs), `combinations`, `manicures`, `meta` (sample-seed flag, last backup/import) |
| localStorage `tt.preferences.v1` | Nail shape, show samples, stash sort, reduce motion |

- Photos are downscaled (max 1400 px) and re-encoded as JPEG before storage.
- Replacing or deleting a polish also deletes its photo.
- **Sample shades** use fictional brands and are flagged `isDemo`. They're labelled "Sample", never counted as "owned", can be hidden or removed in Settings, and are not re-seeded after removal.

### Colour maths

`lib/color.ts` implements sRGB → CIELAB (D65) and **CIEDE2000**, verified against the Sharma et al. reference data in the tests. It drives "close relatives", the palette-of-the-day matching and, later, the dupe finder. The UI always calls matches *approximate*.

## Layering Lab

Open **Layering Lab** (`/lab`). Pick a base polish from your stash, then add layers on top (up to 8). Each layer has:

- **Opacity** (0–100%), **coats** (1–5) and **finish** (defaults to the bottle's finish and can be changed to try, say, a creme as a "sheer").
- **Visibility** toggle, **apply earlier / later** to reorder, **swap polish**, **remove**.

Choose a **top coat** (none, glossy or matte). The preview updates live, with an *approximate result* colour and the closest single bottle in your stash.

Save a stack with a name, an optional description and a favourite flag. It's stored with every layer setting, the top coat, and a PNG snapshot. Saved combinations can be opened (`/lab/:id`), edited ("Save changes" or "Save as new"), duplicated and deleted. Favourites are pinned on the dashboard, and each polish's page lists the combinations that use it. Leaving the Lab with unsaved changes asks for confirmation first.

**Compare** (`/lab/compare?ids=a,b,c`): tick 2–3 combinations in the saved gallery. Columns sit side by side on wide screens and stack on phones. Each column can be switched to another combination, and the approximate colour difference between them is shown.

**Your polishes only:** the picker lists your own polishes first. Sample shades appear in a separate, labelled group, and only if samples are shown in Settings. With no polishes, the Lab links to My Stash.

### How the preview is calculated (an approximation)

- **Per-coat coverage** comes from the bottle's opacity level (sheer 0.30, semi-sheer 0.45, buildable 0.62, opaque 0.86), capped by finish: sheer 0.30, jelly 0.60, glitter 0.06 (a glitter topper's base is almost clear).
- **Coverage after *n* coats** is `1 − (1 − p)ⁿ`. Layer alpha is that coverage multiplied by the opacity slider.
- Layers are painted bottom to top on a Canvas with alpha compositing, so sheers and jellies let what's underneath show through, and glitter under a jelly gets tinted (a jelly sandwich). Jellies also use a partial *multiply* pass, so they deepen colour as real jellies do.
- **Finish effects:** shimmer particles; glitter flakes (more with more coats or opacity); pearl sheen; metallic and chrome banding; holographic rainbow; magnetic band; thermal gradient.
- **Lighting:** curvature shading, then the top coat. Glossy gives a strong highlight and reflection, no top coat gives a softer natural shine, and matte gives a flat haze with no highlight.

**This is a visual approximation, not a prediction.** Real results depend on the formula, application, lighting and your screen, and the app says so in the Lab and on the Compare page.

### Data and backups

A combination is `{ id, name, notes, favourite, layers[{ polishId, opacity 0–1, coats 1–5, finish, visible }], topCoat?, previewImageId?, createdAt, updatedAt }`, and `layers[0]` is the base.

`topCoat` was added in Phase 3 as an **optional** field. Records and backups without it read as `'none'`. No database migration was needed, and the backup format stays at **version 1**; the importer now accepts and validates `topCoat`. Combinations and their preview PNGs are included in JSON and ZIP backups, with the same duplicate rules as polishes.

If a polish used by a combination is deleted, the combination keeps the reference. The Lab shows that layer as **missing** (replace it or remove it before saving), and saved cards show the snapshot from when the combination was saved.

## Backup & restore

Open **Settings → Backup & restore**.

### Export

| Option | File | Contains |
| --- | --- | --- |
| **ZIP** (recommended) | `tint-and-tonic-backup-YYYY-MM-DD.zip` | Everything, with each photo stored as its own file |
| **JSON with photos** | `tint-and-tonic-backup-YYYY-MM-DD.json` | Everything, with photos embedded as base64 (bigger file) |
| **JSON without photos** | same | Records and photo *references* only; photos can't be restored from it |

A backup includes your own polishes, combinations (with their top coat and preview snapshot), manicures, the photos they use, and your display preferences. **Sample shades are never included.** If a combination or manicure uses a sample, its id is listed under `referencedSampleIds`, and the import says so.

ZIP layout:

```
manifest.json            the backup manifest (format below)
images/<imageId>.<ext>   one file per photo, named by its stable image id
README.txt               a short human-readable description
```

Manifest (format version 1):

```jsonc
{
  "app": "tint-and-tonic",
  "format": "tint-and-tonic-backup",
  "formatVersion": 1,
  "exportedAt": "2026-12-12T18:30:00.000Z",
  "appVersion": "0.2.0",
  "dbVersion": 1,
  "imageMode": "zip" | "embedded" | "references",
  "data": {
    "polishes": [ /* Polish records */ ],
    "combinations": [ /* Combination records */ ],
    "manicures": [ /* Manicure records */ ],
    "images": [ { "id", "type", "width", "height", "createdAt", "size", "file"?, "data"? } ]
  },
  "preferences": { "nailShape", "showDemo", "stashSort", "reduceMotion" },
  "referencedSampleIds": []
}
```

Records point to photos by id (`Polish.imageId`, `Combination.previewImageId`, `Manicure.imageIds`).

### Import

1. **Read and validate.** The app works out whether the file is ZIP or JSON from its first bytes. A file it can't use at all is rejected, with a reason, and nothing is changed: not JSON, not a Tint&Tonic backup, an unsupported or newer format version, a missing data section, a damaged ZIP, or no manifest.
2. **Check each record.** Records with invalid fields (colour, finish, opacity, name, date and so on), sample shades, and ids repeated inside the backup are listed as "can't be imported", with reasons. Everything else can still be imported.
3. **Check each photo.** Missing files, damaged data (checked by the file signature), truncated files (size mismatch) and unsafe paths are reported. The record is imported without that photo.
4. **Preview.** You see counts of polishes, photos, combinations and manicures, what will be added, records already in your studio, duplicates, rejected records and warnings, followed by a plain-language summary of what will happen.
5. **Confirm.** Everything is written in **one IndexedDB transaction**. If anything fails, nothing from the import is kept.

### Duplicates and data safety

- **Importing only adds records. It never overwrites or deletes anything.** Records are written with IndexedDB `add`, which refuses an existing key.
- If a record has the same id and identical content as one you have, it's treated as already in your studio and skipped. Importing the same backup twice adds nothing.
- If a record has the same id but different content, you choose: **keep mine, skip theirs** (the default) or **import theirs as copies**, which adds them under new ids.
- An imported photo whose id already exists locally gets a new id, so your existing photo is untouched.
- When an imported record gets a new id, links to it from combinations and manicures are updated to match.
- Polishes with the same brand and name as one you have, but a different id, are flagged as possible duplicates and still imported.
- Restoring display preferences is optional (a checkbox in the preview).

### Versioning

`formatVersion` is an integer that increases with any breaking change to the manifest. The importer accepts every version listed in `SUPPORTED_FORMAT_VERSIONS` and rejects newer files with a "made by a newer Tint&Tonic" message. Older formats will be upgraded during validation when a new version is introduced.

### Limitations

- ZIPs are built and read in the main thread (fflate's synchronous API), so very large backups (hundreds of MB) can pause the page for a moment. Progress is shown between steps.
- Limits: 1 GB per backup file, 30 MB per photo, 2 GB uncompressed for a ZIP.
- Photos are checked by file signature and size, not fully decoded, so an image with a valid header but corrupt pixel data would still be imported.
- The "last backup" status means the file was generated and handed to the browser; the app can't tell whether you kept the downloaded file.
- Deleted records can't be detected, so "changed since last backup" counts additions and edits only.

### Layering Lab limitations

- The preview is an illustrative model, not colour science: there is no physical pigment mixing, and no modelling of a polish's tint on a coloured base beyond alpha and multiply blending.
- Glitter and shimmer use generic particle shapes (squares and dots), not the actual glitter in a bottle.
- The PNG snapshot is rendered at save time; later edits to a polish's colour change the live preview but not the stored snapshot until you save again.
- Reordering uses up and down buttons; there's no drag-and-drop.
- An unsaved experiment is lost if the tab is closed (the browser asks first) or the page is reloaded.

## Deployment (static)

`npm run build` produces a static `dist/` folder. The app uses browser history routing, so the host must serve `index.html` for unknown paths:

- **Netlify**: add `public/_redirects` with `/*  /index.html  200`
- **Vercel**: works out of the box for Vite SPAs
- **Cloudflare Pages**: SPA fallback is automatic when there's no `404.html`

(Offline caching and full deployment notes will be added in later phases.)

## Licence

MIT. See [LICENSE](LICENSE).
