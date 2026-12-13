#!/usr/bin/env node
/**
 * Prepares the self-hosted Try-On assets in public/mediapipe/ (git-ignored):
 *   - copies the MediaPipe WebAssembly runtime + LICENSE/NOTICE from node_modules
 *   - downloads the pinned Hand Landmarker model
 * Every file is verified against a pinned SHA-256. A mismatch aborts (exit 1) rather than
 * shipping something unverified. Already-correct files are left alone, so it works offline
 * after the first run. Runs automatically before `npm run dev` and `npm run build`.
 *
 * To upgrade @mediapipe/tasks-vision or the model, update the version + checksums below
 * (and THIRD_PARTY_NOTICES.md / docs/try-on-research.md).
 */
import { createHash } from 'node:crypto'
import { copyFile, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, 'public', 'mediapipe')
const pkgDir = join(root, 'node_modules', '@mediapipe', 'tasks-vision')

export const TASKS_VISION_VERSION = '1.4.0'

/** Files copied from the npm package. */
const COPIES = [
  { from: 'wasm/vision_wasm_internal.js', to: 'wasm/vision_wasm_internal.js', sha256: '6923fb81cd329cc178bf6431810b075a5318ed82d4727ed0c14b99b4657159bb' },
  { from: 'wasm/vision_wasm_internal.wasm', to: 'wasm/vision_wasm_internal.wasm', sha256: 'f576c8eb51efd419e700b13c5802cfb9df1d150e1ada442a73eb1194bb2683e3' },
  { from: 'LICENSE', to: 'LICENSE' },
  { from: 'NOTICE', to: 'NOTICE' },
]

/** Files downloaded from Google's model storage (pinned version, not "latest"). */
const DOWNLOADS = [
  {
    url: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
    to: 'models/hand_landmarker.task',
    sha256: 'fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1',
  },
]

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex')
const log = (msg) => console.log(`[tryon-assets] ${msg}`)

async function isValid(path, expected) {
  if (!existsSync(path)) return false
  if (!expected) return true
  return sha256(await readFile(path)) === expected
}

async function main() {
  const pkg = JSON.parse(await readFile(join(pkgDir, 'package.json'), 'utf8').catch(() => '{}'))
  if (pkg.version !== TASKS_VISION_VERSION) {
    throw new Error(`@mediapipe/tasks-vision ${pkg.version ?? '(missing)'} is installed but ${TASKS_VISION_VERSION} is pinned. Run npm install, or update the pins.`)
  }

  for (const c of COPIES) {
    const dest = join(out, c.to)
    const src = await readFile(join(pkgDir, c.from))
    if (c.sha256 && sha256(src) !== c.sha256) throw new Error(`Checksum mismatch for ${c.from} in node_modules`)
    if (await isValid(dest, c.sha256 ?? sha256(src))) continue
    await mkdir(dirname(dest), { recursive: true })
    await copyFile(join(pkgDir, c.from), dest)
    log(`copied ${c.to}`)
  }

  for (const d of DOWNLOADS) {
    const dest = join(out, d.to)
    if (await isValid(dest, d.sha256)) continue
    log(`downloading ${d.url}`)
    const res = await fetch(d.url)
    if (!res.ok) throw new Error(`Download failed (${res.status}) for ${d.url}`)
    const buf = Buffer.from(await res.arrayBuffer())
    const got = sha256(buf)
    if (got !== d.sha256) throw new Error(`Checksum mismatch for ${d.to}: expected ${d.sha256}, got ${got}`)
    await mkdir(dirname(dest), { recursive: true })
    const tmp = `${dest}.part`
    await writeFile(tmp, buf)
    await rename(tmp, dest)
    log(`verified ${d.to} (${(buf.length / 1048576).toFixed(1)} MB)`)
  }

  await writeFile(
    join(out, 'manifest.json'),
    JSON.stringify({ tasksVision: TASKS_VISION_VERSION, files: [...COPIES.map((c) => c.to), ...DOWNLOADS.map((d) => d.to)] }, null, 2),
  )
  log('ready')
}

main().catch(async (err) => {
  console.error(`[tryon-assets] ERROR: ${err.message}`)
  // never leave a half-written model behind
  for (const d of DOWNLOADS) await rm(join(out, `${d.to}.part`), { force: true })
  process.exit(1)
})
