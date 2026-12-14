# Third-party notices

Tint&Tonic is MIT-licensed (see `LICENSE`). It bundles or downloads the following third-party components. This file lists only components whose files are **redistributed with the deployed app** or that need specific attribution. npm dependencies bundled into the JavaScript keep their licence headers in `node_modules/` (all MIT, Apache-2.0 or OFL; see `package-lock.json`).

## MediaPipe Tasks Vision (`@mediapipe/tasks-vision` 1.4.0)

- **Licence:** Apache License 2.0. Copyright Google LLC and the MediaPipe authors.
- **Source:** https://github.com/google-ai-edge/mediapipe, npm `@mediapipe/tasks-vision`.
- **Redistributed files:** `public/mediapipe/wasm/vision_wasm_internal.{js,wasm}` (copied from the npm package by `scripts/fetch-tryon-assets.mjs`, unmodified).
- The package's `LICENSE` and `NOTICE` (which contains the licences of third-party code compiled into the WebAssembly runtime) are copied alongside it, to `public/mediapipe/LICENSE` and `public/mediapipe/NOTICE`, so they ship with every deployment.
- **Modification notice:** the runtime files are unmodified. Tint&Tonic prevents MediaPipe's usage-metrics requests (to `odml.pa.googleapis.com`) at the application level, with a fetch guard and, in production, a Content-Security-Policy. See `docs/try-on-research.md`.

## MediaPipe Hand Landmarker model (`hand_landmarker.task`, float16, version 1)

- **Licence:** Apache License 2.0, as stated in the Google model card: "LICENSED UNDER Apache License, Version 2.0".
- **Model card:** https://storage.googleapis.com/mediapipe-assets/Model%20Card%20Hand%20Tracking%20(Lite_Full)%20with%20Fairness%20Oct%202021.pdf
- **Download URL (pinned):** https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task
- **SHA-256:** `fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1`
- **Redistributed as:** `public/mediapipe/models/hand_landmarker.task` (unmodified).
- **Intended use (model card):** predicting hand landmarks in smartphone camera images for mobile AR. Surveillance and identity recognition are explicitly out of scope.

## Fonts

- **Nunito**, **Bricolage Grotesque**, **Fraunces** and **Martian Mono** via Fontsource (`@fontsource-variable/*`). SIL Open Font License 1.1.

## Test fixtures

`src/lib/tryon/__fixtures__/` contains hand-landmark coordinates produced by running the Hand Landmarker on MediaPipe's own Apache-2.0 test images (`right_hands.jpg`, `left_hands.jpg`, `pointing_up.jpg`, `victory.jpg`, `fist.jpg`, from https://storage.googleapis.com/mediapipe-assets/). The images themselves are not included in this repository.
