/** Triggers a browser download for a generated file. */
export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
  // give the browser time to start the download before revoking
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
}
