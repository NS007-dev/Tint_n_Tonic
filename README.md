# Tint&Tonic

*Your nails, your colours, your little studio.*

<p align="center">
  <img
    src="./TintTonic.png"
    alt="Tint&Tonic app overview showing the Studio, My Stash, Try-On Studio, Mani Diary and Layering Lab"
    width="850"
  />
</p>

Tint&Tonic is a nail polish studio that lives in your browser. It keeps track of the polishes I own, lets me test layering ideas before I paint, previews shades on my own hands through the camera, and keeps a diary of the manicures I've actually worn. Everything stays on your device: no accounts, no server, no API keys.

## Quick reminder to self on things to work on: 
* Fix the camera feature, the camera alignment on nails isn't neat or accurate as of yet
* Also fix the scrolling on some pages.

## Why I built it

I paint my own nails roughly every two weeks, and it's one of my favourite hobbies. A lot of the fun happens before the brush even comes out: choosing a colour, wondering whether a sheer pink would look better over white, trying to remember if I already own something close to the shade I just saw online.

For a long time, all of that lived in my head, my camera roll and a slightly chaotic drawer. I wanted one place for the details: the shades I own, the combinations I've tried and the manicures I've done. I also wanted somewhere to experiment before committing to ten nails' worth of a colour.

I'm also a computer science student who really enjoys building things, so this was an easy project to choose. Tint&Tonic puts two of my favourite things, nails and code, into one app. It started as a problem I actually had, which made it a lot more fun to build (and to test).

## Features

### My Stash

The catalogue of every bottle. Each polish has the following:
- a brand and shade name
- a colour
- a finish, from eleven options ranging from creme and jelly to holographic and thermal
- an opacity, and how many coats it needs
- notes and an optional photo. You can tap the photo to sample the bottle's colour instead of guessing a hex code.

You can search the stash, filter it by colour family, finish, favourites or source, and sort it six ways, including around the colour wheel. Each polish page lists its closest relatives in your collection. A first visit isn't empty: a set of sample shades from made-up brands is included. They're always labelled "Sample", and you can hide or remove them in Settings.

### Layering Lab

For "what if I put this over that?" questions.
- Stack up to eight layers from your stash.
- Adjust each layer's opacity, number of coats and finish, and reorder or hide layers.
- Choose a glossy or matte top coat, or none.

The canvas preview updates as you go, along with the closest single bottle you already own. You can save combinations (with a snapshot image), reopen and edit them, and compare two or three side by side.

### Try-On Studio

Preview a polish, or a saved Lab combination, on your own nails: live through the camera, or on a photo. MediaPipe tracks your hand and Tint&Tonic **estimates** where each nail is. The polish is painted there with the camera's own lighting kept, so it reads less like a sticker.

Because those positions are estimates, there are tools to correct them:
- per-finger fit adjustments, which the live camera remembers
- a **Freeze & adjust** mode, where you can drag, rotate, lengthen and widen each nail by hand

You can also:
- change the finish, top coat and colour intensity live
- flip to a before/after view
- download a PNG screenshot, which is only ever saved when you press the button

Camera frames are processed in the browser and never uploaded. The camera stops when you turn it off, leave the page, switch tabs or freeze a frame.

### Mani Diary

A scrapbook of the manicures I've actually worn. Each entry has:
- a date and an optional name
- up to six photos
- the polishes used, linked to your stash
- base and top coat
- how many days it lasted, and notes

Entries are grouped by month. The dashboard shows recent ones, and each polish page links to the entries that used it.

### Colour Playground

The more playful side:

- **Dupe finder.** Start from a colour, a spot you tap on a photo, or a polish you own, and see the closest bottles you have.
  - Results are split into three groups: close matches, close colours with a different finish, and looser approximate matches.
  - When the simulation says two bottles layered together would get closer than any single one, it suggests that too, clearly marked as a simulated estimate.
- **Skittle mani.** A different shade on every finger, chosen by pure chance, close hues, contrast, a light-to-dark gradient or a single colour family. Lock the fingers you like and shuffle the rest.
- **Pick one for me.** For the evenings when I genuinely can't decide.
- **Palettes & moods.** Seasonal and mood palettes, each matched to the closest bottles in your stash.

Results live in the URL, so a skittle hand or a dupe search can be bookmarked and reopened exactly.

### Backup & Restore

Everything is stored in the browser, so backups matter. In Settings you can export:
- a **ZIP**, with your records and your photos as separate files
- a single **JSON** file, with photos embedded by default

Importing always shows a preview first. It lists:
- what will be added and what's already there
- possible duplicates
- any records that failed validation, with the reason

Nothing is written until you confirm. Imports only ever add: they never overwrite or delete what you already have. If a record has the same id but different content, you choose whether to keep yours or import theirs as a copy.

## Getting started

You'll need **Node.js 22.12 or newer** (Vite 8 requires it), npm, and an internet connection the first time you run the app.

```bash
git clone https://github.com/NS007-dev/Tint_n_Tonic.git
cd Tint_n_Tonic
npm install
npm run dev
```

Then open http://localhost:5173.

**About the first run.** Try-On needs MediaPipe's runtime and hand model. They are served by the app itself, not loaded from a CDN. Before the dev server starts, `scripts/fetch-tryon-assets.mjs` does two things:
- copies the WebAssembly runtime (about 15 MB) out of `node_modules`
- downloads the 7.8 MB hand-landmark model from Google's MediaPipe storage

Both are checked against pinned SHA-256 checksums and saved to `public/mediapipe/`, which is git-ignored. Later runs reuse them. If a checksum doesn't match, the script stops instead of carrying on with an unexpected file.

The camera only works in a secure context. `localhost` counts, so it works on your own computer. To try it on a phone, use an HTTPS deployment.

## Scripts

| Command                | What it does                                                      |
| ---------------------- | ----------------------------------------------------------------- |
| `npm run dev`          | Prepares the Try-On assets, then starts the Vite dev server       |
| `npm run build`        | Prepares the assets, type-checks (`tsc -b`) and builds to `dist/` |
| `npm run preview`      | Serves the production build locally                               |
| `npm run typecheck`    | Type-checks only                                                  |
| `npm test`             | Runs the unit and integration tests once (Vitest)                 |
| `npm run test:watch`   | Runs the tests in watch mode                                      |
| `npm run assets:tryon` | Prepares the Try-On assets on their own                           |

## Tech stack

- **React 19** and **TypeScript**, built with **Vite**
- **Tailwind CSS v4** for styling
- **React Router** for routing
- **IndexedDB** (through `idb`) and localStorage for storage
- **MediaPipe Tasks Vision** (Hand Landmarker) and the **Canvas 2D API** for Try-On and the layering previews
- **fflate** for ZIP backups
- **lucide-react** for icons; Nunito, Bricolage Grotesque, Fraunces and Martian Mono fonts, self-hosted via Fontsource
- **Vitest**, **Testing Library**, **jsdom** and **fake-indexeddb** for tests

There is no backend.

## How it fits together

Tint&Tonic is a single-page app organised by feature:

```
src/
  app/          shell, routes, navigation, global search
  components/   shared UI (nail swatches, modals, colour pickers, …)
  data/         IndexedDB schema, repositories, backup and restore
  features/     one folder per area: stash, lab, tryon, diary, playground, settings, …
  lib/          pure logic: colour maths, layering model, nail geometry,
                Playground generators (tested without React)
```

The interesting logic, like colour difference, the layering model, nail geometry and the dupe finder, lives in plain TypeScript functions with no UI attached, so it can be tested directly. Components never talk to the database themselves. They go through small repository modules, and a React context loads the collection.

**Your data stays local.** Everything is kept in your browser:
- **IndexedDB** holds your polishes, Lab combinations, diary entries and photos. Photos are resized to at most 1400 px and stored as JPEGs.
- **localStorage** holds a handful of display preferences, such as nail shape, whether samples are shown, reduced motion, and your Try-On fit.

Nothing is sent anywhere, which also means clearing your browser's site data deletes it. That's what Backup & Restore is for. Settings shows how much storage is in use, and can ask the browser to mark it as persistent.

## A few technical details I enjoyed

**Colour difference.** Comparing colours by RGB distance doesn't match how people see them, so Tint&Tonic converts colours to CIELAB and compares them with **CIEDE2000**. The implementation is checked against published reference data (Sharma et al.). That distance (ΔE) is what drives "closest relatives", the dupe finder, palette matching and the Lab's closest-bottle suggestion. The app describes results in plain words like "very close" or "similar", and always as approximate.

**Layering, as a model rather than chemistry.** Each coat covers a fraction of whatever is still showing underneath. That fraction depends on the polish's opacity and finish, so coverage after *n* coats is 1 − (1 − p)ⁿ. Jellies partly *multiply* rather than cover, which is why a jelly over white looks deeper than the bottle suggests. Layers are composited bottom to top on a canvas. It's a simple model, chosen because it's easy to explain and gives believable previews.

**Try-On without nail segmentation.** MediaPipe's Hand Landmarker gives 21 joint positions per hand. It does not give nail outlines, and I couldn't find a nail-segmentation model with a licence and format I could use. So each nail is *estimated*:
- **Size and position** come from the last segment of each finger and the size of the hand. The proportions were measured against MediaPipe's own test photos.
- **Shape** is a natural nail outline, with an arched cuticle and a free edge that follows your chosen nail shape.
- **Hand direction:** nails are only drawn when the back of the hand faces the camera. That's worked out from the winding of three palm landmarks combined with which hand it is.
- **Steadiness:** positions are smoothed over time, so the overlay doesn't jitter.
- **Painting:** the polish comes from the same renderer as the Layering Lab. It's then shaded with the camera's smoothed lighting, a simple curvature model and a highlight that depends on the finish.
- **Speed:** detection runs on the GPU when it can, and falls back to the CPU when it can't.

**Keeping MediaPipe local.** The pinned MediaPipe version (1.4.0) includes a logger that sends usage statistics (task type, counts and timings, not images) to a Google endpoint. Tint&Tonic blocks that request in the app, and production builds add a Content-Security-Policy that only allows connections to the site itself. The runtime and model are self-hosted for the same reason.

**Backups that don't surprise you.**
- **Two levels of checking.** A file that can't be read at all is rejected as a whole. A single bad record is skipped, with the reason shown, so the rest can still be imported.
- **Careful ZIP reading.** Only the manifest and the photos it references are unpacked, with size limits along the way, and photos are checked by their file signature.
- **One transaction.** The import is written in a single IndexedDB transaction that only adds records, so if anything fails, nothing changes.
- **References follow copies.** A record imported as a copy gets a new id, and anything that pointed to it is updated to match.

**Reproducible randomness.** The Playground's generators use a seeded random number generator, so the same input always gives the same result. That makes them easy to test. Skittle links store the actual bottles chosen, so a link still opens the same hand later.

## Limitations

- **Try-On estimates; it doesn't detect.** Nail positions come from hand landmarks, not from finding the edges of your nails. Expect imperfect cuticle and side edges, especially with long nails or extensions, steep angles, low light, motion blur or overlapping fingers. The thumb is the least reliable. That's why the fit and Freeze & adjust tools exist. When your palm faces the camera, nothing is drawn (there's an override in the Fit panel).
- **The hand model has its own limits.** Its model card describes it as meant for experimental use, and notes that accuracy varies with lighting, motion blur and skin tone.
- **Colour matches are approximate.** CIEDE2000 compares two colour values well, but a hex code on a screen isn't the same as lacquer on a nail. One colour value can't capture shimmer, glitter or metallic finishes, and colours sampled from photos depend on the lighting.
- **Layering previews are simulations.** The Lab and the Playground's layering suggestions use the model described above, not real pigment mixing. Real polish depends on the formula, the thickness of each coat and how it's applied. Sparkle and lighting aren't part of the computed colour.
- **One browser, one device.** There's no sync. Data lives in the browser profile you use, so back it up.
- **Photos are resized.** They're re-encoded at up to 1400 px, so original full-size files aren't kept.
- **No offline mode yet.** Try-On downloads about 23 MB from the site the first time you start it (the browser caches it after that), and there's no service worker.
- **Mostly tested in Chrome.** Camera support and performance differ between mobile browsers.
- **Playground palettes can't be saved.** Bookmark the URL instead.

## Deployment

`npm run build` produces a static `dist/` folder that can go on any static host.

- **Try-On files are included.** The build copies `dist/mediapipe/` (runtime, model, `LICENSE` and `NOTICE`) into the output. The machine running the build needs internet access once, to download the model; the deployed site never contacts Google for it.
- **Serve it over HTTPS.** Browsers only allow camera access on secure origins.
- **Add an SPA fallback.** The app uses browser history routing, so the host has to serve `index.html` for paths it doesn't recognise (for example `/diary/…`). On Netlify, a `public/_redirects` file containing `/*  /index.html  200` does this. Other hosts have their own rewrite settings.
- **The security policy is strict.** The production `index.html` includes a Content-Security-Policy that only allows connections back to the site itself. If you add something that talks to another origin, update `CONTENT_SECURITY_POLICY` in `vite.config.ts`.

## Licence and credits

Tint&Tonic is released under the [MIT licence](LICENSE).

It uses MediaPipe Tasks Vision and the MediaPipe Hand Landmarker model by Google (both Apache-2.0), and the Nunito, Bricolage Grotesque, Fraunces and Martian Mono fonts (SIL Open Font License). Details, sources and checksums are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). The brands in the sample shades are fictional.
