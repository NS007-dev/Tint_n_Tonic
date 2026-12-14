# Tint&Tonic

*Your nails, your colours, your little studio.*

A personal nail polish studio that runs entirely in your browser: catalogue your stash, experiment with layering, try colours on with your camera, keep a manicure diary and play with colour (dupes, skittles, palettes). No accounts, no backend, no API keys. Your data stays on your device.

## Status

| Phase | Scope                                                                                                               | State                          |
| ----- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| 1     | Project setup, design tokens, navigation, dashboard, My Stash                                                       | ✅ Done                         |
| 2     | Backup & restore (JSON / ZIP), validated non-destructive import                                                     | ✅ Done                         |
| 3     | Layering Lab: canvas layering, saved combinations, comparison                                                       | ✅ Done                         |
| 4     | Try-On Studio: live camera + photo, MediaPipe hand tracking, estimated nail regions, calibration, manual adjustment | ✅ Done (4A research, 4B build) |
| 5     | Mani Diary + Colour Playground                                                                                      | ✅ Done                         |
| 6     | Design polish, real-device testing, offline caching, deployment                                                     | Next                           |

All five destinations are built. The honest "arrives in phase N" placeholder (`features/placeholder`) is kept for any future destination, so nothing ever shows pretend controls.

IndexedDB persistence was brought forward into Phase 1, so that the My Stash CRUD actually survives a refresh. Phase 2 added backup and restore on top of it.

## Getting started

Requires Node 20+ (developed on Node 22).

```bash
npm install
npm run dev        # http://localhost:5173 (first run downloads the 7.8 MB hand model, checksum-verified)
```

`npm run dev` and `npm run build` first run `scripts/fetch-tryon-assets.mjs`. It copies the MediaPipe WebAssembly runtime out of `node_modules` and downloads the pinned hand-landmark model into `public/mediapipe/` (git-ignored), verifying a SHA-256 checksum for every file. After that first download it works offline. You can also run it on its own with `npm run assets:tryon`.

| Script              | What it does                                             |
| ------------------- | -------------------------------------------------------- |
| `npm run dev`       | Vite dev server                                          |
| `npm run build`     | Type-check (`tsc -b`) then production build to `dist/`   |
| `npm run preview`   | Serve the production build locally                       |
| `npm run typecheck` | TypeScript only                                          |
| `npm test`          | Vitest unit + integration tests (jsdom + fake-indexeddb) |

## Stack

- **React 19 + TypeScript + Vite**
- **Tailwind CSS v4**: design tokens live in `src/styles/index.css` (`@theme`)
- **React Router 7**: data router (`createBrowserRouter`)
- **idb**: small promise wrapper around IndexedDB
- **@mediapipe/tasks-vision 1.4.0** (Apache-2.0, pinned exactly): Hand Landmarker for Try-On, self-hosted and loaded only on demand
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
    tryon/             Try-On Studio: page, live camera stage, look picker, per-finger fit panel,
                       manual nail editor (freeze-frame or photo), hand-tracker hook
    lab/               Layering Lab: workspace, layer cards, polish picker, save dialog,
                       saved gallery, compare page, pure reducer (labModel.ts)
    diary/             Mani Diary: month-grouped gallery, entry detail, log/edit form (photos,
                       polishes, coats, wear time), link list, pure helpers (diaryModel.ts)
    playground/        Colour Playground: dupe finder, skittles + random pick, palettes & moods,
                       URL-state hook (results live in the address bar)
    placeholder/       Honest "coming in phase N" page (unused while every destination is built)
  hooks/               useStoredImageUrl (IndexedDB blob → object URL)
  lib/                 playground/ (pool.ts: samples rule; dupes.ts: ΔE tiers + simulated layering; generators.ts:
                       seeded random pick, skittle modes, finger locks, URL parsing)
                       tryon/ (landmarks, nailGeometry, nailOutline, calibration, smoothing, relight, overlayRender,
                       handTracker, networkGuard, useCamera)
                       layering/ (compose.ts: coverage + compositing maths; render.ts: Canvas renderer),
                       nailShapes.ts (shared nail outlines), random.ts (seeded PRNG),
                       color.ts (hex/HSL/Lab, CIEDE2000, colour families), image.ts,
                       preferences.ts (localStorage), format.ts, id.ts
  test/                Test setup + render helpers
```

### Data

| Where                            | What                                                                                                                                              |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| IndexedDB `tint-and-tonic`       | `polishes`, `images` (photo Blobs), `combinations`, `manicures`, `meta` (sample-seed flag, last backup/import)                                    |
| localStorage `tt.preferences.v1` | Nail shape, show samples, stash sort, reduce motion, Try-On settings (per-finger calibration, outline shape, processing, outlines, palm override) |

- Photos are downscaled (max 1400 px) and re-encoded as JPEG before storage.
- Replacing or deleting a polish also deletes its photo.
- Diary photos are only deleted when no other record (polish, combination or diary entry) refers to them.
- **Sample shades** use fictional brands and are flagged `isDemo`. They're labelled "Sample", never counted as "owned", can be hidden or removed in Settings, and are not re-seeded after removal.

### Colour maths

`lib/color.ts` implements sRGB → CIELAB (D65) and **CIEDE2000**, verified against the Sharma et al. reference data in the tests. It drives "close relatives", the palette-of-the-day matching, the Lab's closest bottle and the Colour Playground. The UI always calls matches *approximate*.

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

## Try-On Studio

Open **Try-On Studio** (`/try-on`). Full research, licences and rationale are in [`docs/try-on-research.md`](docs/try-on-research.md).

**What it does**
- **Live camera:** the camera starts only when you press **Start camera**. MediaPipe Hand Landmarker tracks up to two hands, an **estimated** nail region is placed on each finger, and the chosen polish or saved Lab combination is painted into those regions, following your hand.
- **Look:** pick a polish (your own first, then samples if shown) or a saved Lab combination. You can also change the finish, top coat (none, glossy or matte) and colour intensity.
- **Fit (per-finger calibration):** width, length, shift towards the tip, sideways shift and rotation for each finger. You can also choose the outline shape, processing (automatic, GPU or CPU), whether outlines are shown, and an override for when the orientation check is wrong. Saved locally and included in backups.
- **Freeze & adjust:** captures the current frame, stops the camera and opens the **manual nail editor**:
  - drag a nail to move it
  - drag the dark handle to rotate and lengthen it, and the light handle to widen it
  - or use the width, length and rotation sliders and the move buttons
  - turn individual nails off or on, or reset one to its estimate
  - **"Use these fits for the live camera"** turns your adjustments into per-finger calibration
- **Photo fallback:** "Use a photo" works with no camera at all. Nails are estimated from the photo when possible; otherwise outlines are placed for you to position by hand, and the same editor is used.
- **Before/after**, camera on/off, front/rear switch (when more than one camera exists), and a status line: what's being detected, GPU or CPU, and frames per second.
- **Screenshot:** downloads a PNG, **only when you press the button**, and never includes the editing outlines. Saving to the Mani Diary comes in Phase 5.

**Estimated, not detected.** Hand tracking finds finger joints, not nail edges. Each nail is placed from the last finger segment and the hand's scale, using proportions measured on MediaPipe's own test photos: the finger is about 0.27 × the knuckle span wide, a nail plate about 80% of that, and the free edge sits *past* MediaPipe's fingertip landmark, which lies inside the fingertip. Regions stay slightly conservative (a 94% inset). Nails are only drawn when the back of the hand faces the camera; the orientation check was verified against real MediaPipe output. The page says this plainly.

**Nail shape.** Each nail is a natural silhouette (`nailOutline.ts`), not a rounded rectangle: an arched cuticle, sidewalls that widen gently from the cuticle, and a free edge in the chosen shape (oval, almond, squoval, square, coffin or stiletto). Proportions differ per finger (the thumb is broader with a flatter cuticle, the little finger narrower). Fingers tilted towards the camera get shorter nails (perspective). The same outline is used for painting, the dashed guides and the editor's drag area.

**Rendering reuses the Layering Lab engine.** `resolveLayers` and the coverage model decide colour and build-up, and `paintLayerStack` paints the layers and finish effects over the real nail pixels (so sheers still show the nail through). `shadeNail` (in `relight.ts`) then lights it:
- **the camera's broad lighting, smoothed:** which side is lit and the shadow towards the knuckle are kept, but the nail's own texture (lunula, white tip, ridges, noise) isn't copied, which is what made the earlier overlay blotchy
- **curvature:** the plate falls into shade towards the sidewalls and slightly at the cuticle
- **finish:** glossy gets a sharp highlight strip on the lit side and lets real camera glints through; no top coat gets a softer one; matte gets no highlight, less contrast and a light haze
- **edges:** feathered inwards only, so the overlay never extends past the outline (in browser tests, every changed pixel was inside it or on its anti-aliased edge, within 1.5 px)

**Privacy**
- Camera frames and photos are processed in the browser and never uploaded.
- The camera stops when you turn it off, freeze a frame, hide the page or leave Try-On.
- The MediaPipe runtime and model are **self-hosted**, so there are no CDN requests.
- `@mediapipe/tasks-vision` contains a usage-metrics logger (it sends task type, counts and latencies to `odml.pa.googleapis.com`). Tint&Tonic **blocks** it with a fetch guard, and production builds add a **Content-Security-Policy** with `connect-src 'self'`.

**Performance:** the first start downloads about 23 MB (14.8 MB WebAssembly runtime plus 7.8 MB model) from this site, and the browser caches it after that. The Try-On page and MediaPipe's JavaScript are separate lazy chunks, so the main bundle doesn't change. The GPU is tried first, with automatic fallback to the CPU if GPU creation or detection fails.

### Try-On limitations
- Nail regions are estimates: expect imperfect cuticle and side edges. Default proportions come from one set of test photos (two hands, one skin tone, short natural nails); MediaPipe's joint points sometimes sit off-centre on a finger, which shifts the nail sideways (use **across** in Fit). Expect more error especially with long nails or extensions, nail art, steep angles, fingers hiding each other, motion blur and low light. The thumb, seen from the side, is the least reliable.
- Model-card limitations apply: "meant for experimental usage"; not tested "in-the-wild" in low light or with motion blur; error varies somewhat across skin tones.
- A palm facing the camera shows no polish, by design. If the orientation check gets it wrong, an override is available in Fit.
- Long sessions use battery and may slow down as the phone warms.
- Glitter and shimmer particles are drawn at the nail's own scale, so on small, distant nails they can be too small to see. Bring your hand closer.
- The lighting is approximate: highlight placement is inferred from which half of the nail is brighter, and the curvature is a generic model, not your nail's real shape.
- Calibration saved before this change still applies, but it was tuned against the old, smaller estimate; if nails now look too big or too far out, use **Reset all fingers** in Fit.
- Freeze & adjust edits one hand (the one with the most nails in view); the other hand isn't painted in that still.
- Fully verified only in desktop Chrome with a simulated camera. **iPhone Safari and Android Chrome have not yet been tested on a real device.** See the checklist at the end of [`docs/try-on-research.md`](docs/try-on-research.md).

## Mani Diary

Open **Mani Diary** (`/diary`) and press **Log a manicure**. Only the date is required (it defaults to today). An entry can hold:
- up to **6 photos**: the first is the cover, and you can make any photo the cover
- the **polishes** you wore, picked from your stash (your own bottles first, then labelled samples)
- **base coat** and **top coat** (free text, for example "Orly Bonder")
- **wear time** in days (half days allowed, up to 60)
- a **name** (optional; a blank name shows as "Manicure · 8 Dec 2026") and **notes**

The gallery groups entries by month, newest first, as scrapbook cards with the cover photo, or a fan of the polishes when there's no photo. Each entry has its own page (`/diary/:id`) with a photo viewer, polishes (linked to My Stash), coats, wear time and notes, plus **Edit** and **Delete** (with confirmation). The dashboard's "Recent manicures" and each polish's page ("Worn in your diary") link to entries.

**Data and backups.** Entries use the `Manicure` record and `manicures` store that existed since Phase 1, unchanged, so the backup format and validation are unchanged too. Entries and their photos are in every JSON and ZIP backup, and restoring brings them back with their photos (tested in the unit suite and in Chrome).
- Writes go through `data/manicureRepo.ts`. New photos are stored first and removed again if saving fails.
- Removing a photo from an entry, or deleting an entry, deletes a photo only if no other record uses it, checked inside the same transaction.
- If a polish is deleted from the stash, entries keep it as "a polish that has since been deleted" and are never changed automatically.

### Mani Diary limitations
- Photos are re-encoded as JPEG (max 1400 px), so original full-resolution files are not kept.
- No search or filtering inside the diary yet, and photos can't be reordered beyond choosing the cover.
- Try-On screenshots still download as PNG; saving them straight into a diary entry is not built yet.
- Verified in desktop Chrome and at a 390 px phone viewport, not yet on a physical phone.

## Colour Playground

Open **Colour Playground** (`/playground`). Every tool starts from a colour, a mood or chance, and ends at bottles in your stash. Every result lives in the URL, so it can be bookmarked or shared and reopens exactly.

**Dupe finder.** Choose what to match: **a colour** (hex code or picker), **a photo** (tap the colour you want; the photo is never stored) or **one of your polishes**. Results are grouped:
- **Close matches**: ΔE under 5 and the same finish (finish is unknown for a typed or sampled colour)
- **Close colour, different finish**: the colour is close, but the look won't be (for example a shimmer against a creme)
- **Approximate matches**: ΔE 5–15, in the same direction but visibly different
- **Layering ideas**, marked **Simulated estimate**: a base plus a jelly, sheer, shimmer or glitter topper from your stash, using the Layering Lab's compositing model. They're shown only when they beat the best single bottle and land within ΔE 10, with a canvas preview from the Lab renderer. These are estimates, never exact matches.

**Skittles & random.**
- **Skittle mani**: five different shades, one per finger, in five styles: *Pure chance*, *Close hues*, *Contrast* (each shade as different as possible from the others by ΔE), *Gradient* (light to dark within one colour story) and *Monochrome* (one colour family).
- **Lock** any finger and **Shuffle** the rest: locked fingers never change.
- **Pick one for me** chooses a single bottle, with optional colour family, finish and favourites filters.

**Palettes & moods.** Eight new seasonal palettes plus the seven featured ones, filterable by season and mood (cosy, romantic, fresh, bold, dreamy, classic), each matched to the closest bottles you own. **Surprise me** picks one. The dashboard's palette list, and so the palette of the day, is unchanged; the seasonal palettes and tags live separately in `data/playgroundPalettes.ts`.

**Samples** follow the "Show samples" setting everywhere in the Playground. When shown, every sample carries the **Sample** label; when hidden, they're never used. Empty states explain when the stash is empty, or when there are too few bottles for a skittle (5).

**How it's built.** All colour maths lives in pure, tested functions under `lib/playground/`: CIEDE2000 from `lib/color.ts`, compositing from `lib/layering/compose.ts`, and seeded randomness from `lib/random.ts`, so the same seed always gives the same result. Nothing is persisted: no new IndexedDB store, and no change to the backup format.

### Colour Playground limitations
- A bottle's hex code isn't its on-nail colour, one hex can't capture shimmer or glitter, and photo samples depend on the lighting. All matches are approximate.
- Layering ideas use the Lab's simplified model (no sparkle or lighting) and only try two-layer stacks (base plus one topper, 1–2 coats).
- Colour harmony is a heuristic on hue, lightness and ΔE. Greys, black and white have no reliable hue, so "Close hues" treats them separately.
- Palettes can't be saved yet; bookmark the URL instead. Saving would need a new store and a backup-format change, which was deliberately deferred.
- Layering ideas can't yet be opened in the Layering Lab.

## Backup & restore

Open **Settings → Backup & restore**.

### Export

| Option                  | File                                    | Contains                                                              |
| ----------------------- | --------------------------------------- | --------------------------------------------------------------------- |
| **ZIP** (recommended)   | `tint-and-tonic-backup-YYYY-MM-DD.zip`  | Everything, with each photo stored as its own file                    |
| **JSON with photos**    | `tint-and-tonic-backup-YYYY-MM-DD.json` | Everything, with photos embedded as base64 (bigger file)              |
| **JSON without photos** | same                                    | Records and photo *references* only; photos can't be restored from it |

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

The build output includes `dist/mediapipe/` (runtime, model, LICENSE, NOTICE). The asset script runs as part of `npm run build`, so a host that runs the build needs outbound HTTPS to `storage.googleapis.com` once, to fetch the pinned model. The deployed site itself never contacts it. The production `index.html` carries a strict Content-Security-Policy; if you add a feature that talks to another origin, update `CONTENT_SECURITY_POLICY` in `vite.config.ts`.


`npm run build` produces a static `dist/` folder. The app uses browser history routing, so the host must serve `index.html` for unknown paths:

- **Netlify**: add `public/_redirects` with `/*  /index.html  200`
- **Vercel**: works out of the box for Vite SPAs
- **Cloudflare Pages**: SPA fallback is automatic when there's no `404.html`

(Offline caching and full deployment notes will be added in later phases.)

## Licence

MIT. See [LICENSE](LICENSE). Third-party components (MediaPipe runtime and hand model, Apache-2.0; fonts, OFL) are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
