/** Browser image helpers: downscale uploads before storing and sample colours. */

export interface PreparedImage {
  blob: Blob
  width: number
  height: number
}

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024

export async function loadImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob)
  try {
    const img = new Image()
    img.decoding = 'async'
    img.src = url
    await img.decode()
    return img
  } finally {
    // decode() has finished reading; the element keeps its pixels
    URL.revokeObjectURL(url)
  }
}

/** Resizes to fit within `maxSide` and re-encodes as JPEG (or WebP where supported). */
export async function prepareImage(file: Blob, maxSide = 1400, quality = 0.86): Promise<PreparedImage> {
  if (!file.type.startsWith('image/')) throw new Error('That file is not an image.')
  if (file.size > MAX_UPLOAD_BYTES) throw new Error('That image is over 25 MB — please choose a smaller one.')
  let img: HTMLImageElement
  try {
    img = await loadImageFromBlob(file)
  } catch {
    throw new Error('That image could not be read. Try a JPEG or PNG.')
  }
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight))
  const width = Math.max(1, Math.round(img.naturalWidth * scale))
  const height = Math.max(1, Math.round(img.naturalHeight * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Your browser could not process the image.')
  ctx.drawImage(img, 0, 0, width, height)
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
  if (!blob) throw new Error('Your browser could not process the image.')
  return { blob, width, height }
}

/** Averages a (2r+1)² block of pixels around (x, y) on a canvas. */
export function sampleCanvasColor(ctx: CanvasRenderingContext2D, x: number, y: number, r = 3) {
  const { width, height } = ctx.canvas
  const x0 = Math.max(0, Math.floor(x - r))
  const y0 = Math.max(0, Math.floor(y - r))
  const w = Math.min(width - x0, r * 2 + 1)
  const h = Math.min(height - y0, r * 2 + 1)
  const data = ctx.getImageData(x0, y0, w, h).data
  let R = 0
  let G = 0
  let B = 0
  const n = data.length / 4
  for (let i = 0; i < data.length; i += 4) {
    R += data[i]
    G += data[i + 1]
    B += data[i + 2]
  }
  return { r: R / n, g: G / n, b: B / n }
}
