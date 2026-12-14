# Try-On Studio: technology research (Phase 4A) and selected architecture (Phase 4B)

_Researched 2026-12-13. Licences and browser support change, so re-check before relying on any of this commercially._

## Summary

- **No suitable pretrained nail-segmentation model was found.** Every candidate failed on licence, format or provenance (see below).
- **Selected approach (approved, "Approach A"):**
  - MediaPipe **Hand Landmarker** for tracking.
  - **Estimated** nail regions computed from finger geometry, kept deliberately conservative.
  - Per-finger calibration and a manual freeze-and-adjust mode.
  - A photo fallback with manual adjustment.
  - Rendering reuses the Phase 3 layering engine.
- **Estimated nail regions are not nail segmentation**, and the app never presents them as such.
- **Approved decisions:** screenshots are downloaded as PNG files (Mani Diary integration comes in Phase 5); MediaPipe runtime and model are self-hosted and verified by checksum; MagicTouch / Interactive Segmenter is deferred.

## Licence findings

| Component | Licence | Verified from |
|---|---|---|
| MediaPipe framework | Apache-2.0 | [LICENSE](https://github.com/google-ai-edge/mediapipe/blob/master/LICENSE) |
| `@mediapipe/tasks-vision` **1.4.0** (pinned exactly) | Apache-2.0 | `node_modules/@mediapipe/tasks-vision/LICENSE` and `NOTICE` (the NOTICE bundles the licences of included third-party code) |
| Hand Landmarker model `hand_landmarker.task` (float16, version 1) | Apache-2.0 | Google model card PDF: "LICENSED UNDER Apache License, Version 2.0" ([PDF](https://storage.googleapis.com/mediapipe-assets/Model%20Card%20Hand%20Tracking%20(Lite_Full)%20with%20Fairness%20Oct%202021.pdf); mirror: [Hugging Face](https://huggingface.co/litert-community/MediaPipe-HandLandmarker-Full)) |
| MagicTouch / Interactive Segmenter | Apache-2.0 per its model card ([mirror](https://huggingface.co/litert-community/MediaPipe-InteractiveSegmenter-MagicTouch)) | **Not used** (deferred) |

Attribution and the full notices are kept in [`THIRD_PARTY_NOTICES.md`](../THIRD_PARTY_NOTICES.md). The asset script also copies `LICENSE` and `NOTICE` next to the self-hosted runtime, so deployments carry them.

### Model card: intended use and limitations (quoted)

- **Intended:** "Predicting landmarks within the crop of prominently displayed hands in images or videos captured by a smartphone camera." Domain: "Mobile AR (augmented reality) applications".
- **Out of scope:**
  - "Any form of surveillance or identity recognition"
  - hands "with gloves or occlusions", including "decoration on the hand including jewelry, tattoo and henna"
- **Limitations:**
  - "trained on limited datasets and is meant for experimental usage"
  - "has not been tested in 'in-the-wild' smartphone camera conditions, including low-end devices, low light, motion blur"
- **Fairness:** the model card reports somewhat different errors across skin tones and regions. On the Full model, normalised error is 5.08% ± 0.72% across 6 Fitzpatrick skin-tone types, against a human baseline of 3.8%.

### Candidates rejected

| Candidate | Reason |
|---|---|
| [mnemic/nails_seg_yolov8](https://huggingface.co/mnemic/nails_seg_yolov8) | Ultralytics YOLOv8 `.pt` file. [Ultralytics licence](https://www.ultralytics.com/license): "All Ultralytics YOLO trained models fall under the AGPL-3.0 License by default"; commercial use needs an Enterprise licence. No browser format. |
| [111flower111/nail-segmentation](https://github.com/111flower111/nail-segmentation) | Nail *disease* model; data is "for academic research only". Based on SegFormer, whose [licence](https://github.com/NVlabs/SegFormer/blob/master/LICENSE) is "for research or evaluation purposes only". |
| [nngeek195/nail-segmentation-v1](https://huggingface.co/nngeek195/nail-segmentation-v1) | MIT, but PyTorch only, training-data provenance not stated, no accuracy figures. |
| [Chahat08/PearlHacks2021](https://github.com/Chahat08/PearlHacks2021) | No licence file. |
| Roboflow Universe hosted models (e.g. [nail-segmentation](https://universe.roboflow.com/fatima-wmkf6/nail-segmentation-jrprm)) | Inference runs on Roboflow's hosted service, i.e. in the cloud. Datasets are often CC BY 4.0 and could be useful for a future custom model. |
| [ModiFace "Nail Polish Try-On"](https://arxiv.org/abs/1906.02222) | Research reference only; no weights. Related patents exist (e.g. [US 11410314](https://patents.justia.com/patent/11410314)). Their claims haven't been analysed; get legal review before a commercial launch. |

**A possible future path:** a custom segmentation model trained on CC0 data (e.g. [vpapenko/nails-segmentation-dataset](https://github.com/vpapenko/nails-segmentation-dataset)), run with ONNX Runtime Web (MIT). The nail-geometry module is designed to be replaceable by such a model.

## Privacy finding: MediaPipe usage metrics

The 1.4.0 package's `NOTICE` opens with a privacy notice:

> "processing of the input data (e.g. images, video, text) takes place on device ... MediaPipe Tasks APIs send metrics about the performance and utilization of the APIs in your app to Google."

Reading `vision_bundle.mjs` confirms how this works:

- **When it runs:** every task creates a logger. It POSTs to `https://odml.pa.googleapis.com/v1/log` every 60 seconds and when the task closes, using an API key embedded in the WebAssembly.
- **What it sends:** the task type, running mode, CPU/GPU invocation counts, latencies and error codes. No images appear in that payload.
- **Disabling it:** there is no public option to turn it off. If a send fails, the logger stops permanently.

**Mitigation in Tint&Tonic:**

1. **A network guard** (`src/lib/tryon/networkGuard.ts`) is installed before MediaPipe loads. It rejects any `fetch` to the logging host, in development and production.
2. **The production build adds a Content-Security-Policy** with `connect-src 'self'`, so the browser itself refuses any connection to another origin, whatever a library attempts.

Because metrics are never sent, the notice's consent requirement doesn't apply. Both mitigations are checked in the real-browser walkthrough by recording every network request.

## Browser and device compatibility

- **Camera** ([MDN getUserMedia](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)):
  - needs a secure context (HTTPS or `localhost`)
  - front/rear camera via `facingMode`; stop the current camera before switching
  - distinct errors: `NotAllowedError`, `NotFoundError`, `NotReadableError`, `OverconstrainedError`
- **iOS:** `<video playsinline muted>` ([WebKit](https://webkit.org/blog/6784/new-video-policies-for-ios/)).
- **MediaPipe web** ([setup guide](https://developers.google.com/edge/mediapipe/solutions/setup_web)):
  - WebAssembly-capable browsers; the default delegate is the CPU, and the GPU is opt-in
  - an iOS Safari GPU bug ([#6142](https://github.com/google-ai-edge/mediapipe/issues/6142)) was reported fixed in 1.2.3
  - Tint&Tonic tries the GPU, then falls back to the CPU on any failure, and offers a manual setting
- **WebGPU:** not required ([caniuse](https://caniuse.com/webgpu)).
- **SIMD:** 1.4.0 ships a single WebAssembly build, so WebAssembly SIMD is likely required (Safari 16.4+, Chrome 91+).

## Performance and size

| Asset | Size |
|---|---|
| `vision_wasm_internal.wasm` | 14.75 MB |
| `vision_wasm_internal.js` | 0.34 MB |
| `hand_landmarker.task` | 7.82 MB (SHA-256 `fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1`) |

- **Loading:** all of this loads only when Try-On opens. The Try-On route and the `@mediapipe/tasks-vision` JavaScript are separate lazy chunks, so the main bundle doesn't grow.
- **Speed:**
  - Google lists 17 ms (CPU) and 12 ms (GPU) per frame on a Pixel 6 ([overview](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker)).
  - A native iOS report (iPhone 12) suggests about 35 ms and thermal throttling after about 8 minutes ([write-up](https://dev.to/diyoraharshit52/mediapipe-on-ios-what-the-docs-leave-out-22bl)).
  - Expect roughly 15–30 fps on mid-range phones.

## Selected architecture (Phase 4B)

```
scripts/fetch-tryon-assets.mjs    copies the MediaPipe wasm + LICENSE/NOTICE from node_modules and downloads the
                                  pinned model, verifying SHA-256 checksums; runs before dev and build;
                                  output in public/mediapipe/ (git-ignored)
src/lib/tryon/
  networkGuard.ts                 blocks MediaPipe's metrics endpoint
  handTracker.ts                  lazy import of tasks-vision; self-hosted files; GPU → CPU fallback
  landmarks.ts, nailGeometry.ts   PURE: landmarks → conservative estimated nail regions + "nails facing camera" check
  calibration.ts                  PURE: per-finger width/length/shift/rotation adjustments (stored with preferences)
  smoothing.ts                    PURE: jitter smoothing and dropout hold/fade
  overlayRender.ts                draws the polish into each region using the Phase 3 layering engine
  useCamera.ts                    camera lifecycle: start/stop/flip, typed errors, stops when hidden or closed
src/features/tryon/               Try-On page, controls, manual nail editor, photo fallback
```

## Known limitations

- **Estimated regions, not detected nail edges.** Accuracy at the cuticle and side walls is approximate. Regions are deliberately undersized and feathered, and calibration and manual adjustment let you correct them.
- **Harder cases:** long nails or extensions, nail art, palm-facing poses, steep angles, fingers hiding each other, motion blur, low light, the thumb, and the mirrored front camera.
- **Model:** model-card limitations apply (see above).
- **Battery and heat:** long sessions drain the battery and may slow down as the device warms.

## Testing plan

- **Automated:**
  - unit tests for geometry (using landmarks produced by MediaPipe on its own Apache-2.0 test images), calibration, smoothing, overlay drawing and the GPU → CPU fallback
  - camera-hook tests with a simulated camera, including every error type
  - UI integration tests for every state
  - real Chrome with a fake camera, using a video built from a MediaPipe test image (back-of-hand), plus network recording
- **Needs a physical phone:** iPhone Safari and Android Chrome over HTTPS on the local network. See the checklist in the Phase 4B report.

## Phase 4B realism pass (after the first iPhone 14 Plus test)

**What the phone test showed:** overlays looked like small rounded rectangles sitting in the middle of each nail, and the polish looked flat and blotchy.

**Causes found** (measured, not guessed):
- **Too small.** The region width was already about the full finger width (0.265 × the index–little knuckle span; measured finger width ≈ 0.27 × span), but the painted shape was then shrunk three times: a 0.86 inset, a swatch path (`lib/nailShapes`) that fills only 73% of its box's width, and a blur feather. Visible polish was ~55–60% of the finger width; a real plate is ~80%.
- **Too far towards the knuckle.** On MediaPipe's test photos (white background, so finger edges can be measured exactly), the fingertip ends 1.2–1.45 × DIP→TIP from the DIP: MediaPipe's TIP landmark is *inside* the fingertip. The old regions were centred at 0.68 and ended at 0.98.
- **Rounded rectangles.** The default "oval" swatch path has parallel sides and square-ish cuticle corners.
- **Blotchy.** Relighting multiplied the polish by the raw camera luminance per pixel (clamped ±45%), copying the lunula, white free edge, ridges and noise into the colour. Nothing modelled curvature.
- **Coordinates were not the cause.** Canvas = video pixel size, landmarks normalised to the same frame, nails drawn inside the same mirror transform, `object-contain` keeps the aspect.

**Changes:** measured proportions and a free-edge anchor at 1.2 × DIP→TIP (`nailGeometry.ts`, inset 0.94); a natural per-finger silhouette (`nailOutline.ts`); smoothed lighting + curvature + per-finish highlights + inward-only feather (`shadeNail` in `relight.ts`). Measurements are kept as a test fixture (`__fixtures__/finger_measurements.json`).

**Results:** on the two back-of-hand test photos, 98.6% of the oval outlines' pixels fall on the finger (the worst nails, ~8–9% off, are ones where MediaPipe's joints sit off-centre on the finger). In Chrome, no pixel changed further than 1.5 px outside an outline for 7 looks × 2 photos × mirrored/unmirrored. Renderer cost +4–6% per frame; live frame rate on the production build 28–29 fps (27 before).

**Still needs the phone:** whether the free-edge anchor and widths hold on real hands at phone resolution, other skin tones, and long or shaped nails.

## Phase 4B: real-device test checklist (needs a physical phone)

Automated tests and desktop Chrome with a fake camera can't stand in for a real phone camera, real hands, Safari's media stack, or a phone heating up. To serve the app over HTTPS, use a static deploy or a dev server with a trusted local certificate, then check on an **iPhone (Safari)** and an **Android phone (Chrome)**:

1. **Permission:** the first "Start camera" shows the browser prompt. Deny it → "Camera permission was blocked" with instructions. Re-allow it in settings → "Try again" works.
2. **First load:** about 23 MB downloads once, with the "Loading hand tracking…" status. A second visit starts noticeably faster (cached).
3. **Front and rear cameras:** the switch button appears only when there are two or more cameras. The front view is mirrored and the rear view isn't, and nails stay aligned in both.
4. **Tracking:** the back of the hand shows "Estimating 5 nails"; the palm shows "Turn your hand…"; edge-on shows "Turn your hand flatter…". Two hands are tracked together. Note how often nails flicker or disappear.
5. **Fit per finger:** index, middle, ring, little, then the **thumb** (expected to be the weakest). Note whether polish touches skin at the cuticle or sides, and use Fit to correct it.
6. **Freeze & adjust:** dragging handles with a finger works (no page scroll while dragging). "Use these fits for the live camera" improves the live view.
7. **Looks:** a solid creme, a **sheer** (should let the nail show through), a jelly, a glitter (sparkle may be tiny when the hand is far away), a saved Lab combination, glossy vs matte, and the intensity slider.
8. **Lighting and skin:** bright daylight, dim indoor and warm lamp light. If possible, people with different skin tones.
9. **Lifecycle:** switch apps or lock the phone, come back → "Camera paused", and Resume works. Leave Try-On → the camera indicator (the green or orange dot on iOS) turns off.
10. **Endurance:** 5 minutes continuous; note the fps in the status chip at the start and end, and whether the phone gets hot.
11. **Screenshot:** nothing downloads until you press the button; the PNG has no outlines.
12. **Photo fallback:** use a photo of the back of your hand from the camera roll; the nails are estimated and can be adjusted.

Please note your device model, OS and browser versions, the fps, and screenshots of any misalignment.
