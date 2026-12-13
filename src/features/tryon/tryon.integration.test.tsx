import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp, resetDatabase } from '../../test/utils'
import { createPolish } from '../../data/polishRepo'
import { getPreferences } from '../../lib/preferences'
import { classifyCameraError } from '../../lib/tryon/useCamera'
import rightHands from '../../lib/tryon/__fixtures__/right_hands.json'

// ---- the hand tracker returns real MediaPipe landmarks recorded from a back-of-hand test image ----
const trackerControl = vi.hoisted(() => ({ fail: false, created: 0 }))
vi.mock('../../lib/tryon/handTracker', () => ({
  createHandTracker: vi.fn(async () => {
    trackerControl.created++
    if (trackerControl.fail) throw new Error('Hand tracking could not start on this device.')
    const hands = rightHands.hands.map((h) => ({ ...h, handedness: h.handedness as 'Right' | 'Left' }))
    return { delegate: 'CPU', fallbackReason: null, detectVideo: () => hands, detectImage: () => hands, close: vi.fn() }
  }),
}))
// jsdom can't decode images: return the fixture's dimensions
vi.mock('../../lib/image', async (orig) => ({
  ...(await orig<typeof import('../../lib/image')>()),
  loadImageFromBlob: vi.fn(async () => ({ naturalWidth: rightHands.width, naturalHeight: rightHands.height })),
}))
const downloads = vi.hoisted(() => [] as { name: string }[])
vi.mock('../../lib/download', () => ({ downloadBlob: vi.fn((_b: Blob, name: string) => downloads.push({ name })) }))

// ---- a controllable fake camera ----
function fakeStream() {
  const track = { stop: vi.fn(), addEventListener: vi.fn(), readyState: 'live' }
  track.stop.mockImplementation(() => (track.readyState = 'ended'))
  return { stream: { getTracks: () => [track], getVideoTracks: () => [track] } as unknown as MediaStream, track }
}
let getUserMedia: ReturnType<typeof vi.fn>

beforeEach(async () => {
  await resetDatabase()
  trackerControl.fail = false
  trackerControl.created = 0
  downloads.length = 0
  Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true })
  getUserMedia = vi.fn()
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia, enumerateDevices: vi.fn(async () => [{ kind: 'videoinput' }, { kind: 'videoinput' }]) },
  })
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  HTMLCanvasElement.prototype.toBlob = function (cb: BlobCallback) {
    cb(new Blob(['png'], { type: 'image/png' }))
  }
  await createPolish({ brand: 'Home', name: 'Cherry Jelly', hex: '#B0102A', finish: 'jelly', opacity: 'buildable', coats: 2, notes: '', favourite: false })
})
afterEach(() => vi.restoreAllMocks())

const startCamera = async (user: ReturnType<typeof userEvent.setup>) => user.click(await screen.findByRole('button', { name: /start camera/i }))

describe('Try-On Studio', () => {
  it('is honest about estimation and never starts the camera by itself', async () => {
    renderApp('/try-on')
    expect(await screen.findByTestId('estimate-notice')).toHaveTextContent(/nail areas are estimated, not detected/i)
    expect(screen.getByRole('button', { name: /start camera/i })).toBeInTheDocument()
    expect(getUserMedia).not.toHaveBeenCalled()
    expect(trackerControl.created).toBe(0) // hand tracking isn't loaded until needed
    expect(await screen.findByText(/trying on/i)).toHaveTextContent('Cherry Jelly') // the user's own polish
  })

  it('explains a denied permission and recovers on retry', async () => {
    const user = userEvent.setup()
    getUserMedia.mockRejectedValueOnce(Object.assign(new Error('denied'), { name: 'NotAllowedError' }))
    renderApp('/try-on')
    await startCamera(user)
    expect(await screen.findByRole('alert')).toHaveTextContent(/camera permission was blocked/i)
    const { stream } = fakeStream()
    getUserMedia.mockResolvedValueOnce(stream)
    await user.click(screen.getByRole('button', { name: /try again/i }))
    expect(await screen.findByRole('button', { name: /camera off/i })).toBeInTheDocument()
    expect(getUserMedia).toHaveBeenLastCalledWith(expect.objectContaining({ audio: false, video: expect.objectContaining({ facingMode: { ideal: 'user' } }) }))
    await waitFor(() => expect(trackerControl.created).toBe(1)) // tracker loads once the camera is live
  })

  it('refuses gracefully without a secure context', async () => {
    const user = userEvent.setup()
    Object.defineProperty(window, 'isSecureContext', { value: false, configurable: true })
    renderApp('/try-on')
    await startCamera(user)
    expect(await screen.findByRole('alert')).toHaveTextContent(/needs a secure connection/i)
    expect(getUserMedia).not.toHaveBeenCalled()
  })

  it('maps camera errors to clear kinds', () => {
    expect(classifyCameraError({ name: 'NotAllowedError' })).toBe('denied')
    expect(classifyCameraError({ name: 'NotFoundError' })).toBe('not-found')
    expect(classifyCameraError({ name: 'OverconstrainedError' })).toBe('not-found')
    expect(classifyCameraError({ name: 'NotReadableError' })).toBe('in-use')
    expect(classifyCameraError(new Error('?'))).toBe('unknown')
  })

  it('stops the camera when turned off, when the page is hidden, and when leaving Try-On', async () => {
    const user = userEvent.setup()
    const a = fakeStream()
    getUserMedia.mockResolvedValueOnce(a.stream)
    renderApp('/try-on')
    await startCamera(user)
    await user.click(await screen.findByRole('button', { name: /camera off/i }))
    expect(a.track.stop).toHaveBeenCalled()

    const b = fakeStream()
    getUserMedia.mockResolvedValueOnce(b.stream)
    await user.click(screen.getByRole('button', { name: /camera on/i }))
    await screen.findByRole('button', { name: /camera off/i })
    Object.defineProperty(document, 'hidden', { value: true, configurable: true })
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    Object.defineProperty(document, 'hidden', { value: false, configurable: true })
    expect(b.track.stop).toHaveBeenCalled()
    expect(await screen.findByText(/camera paused/i)).toBeInTheDocument()

    const c = fakeStream()
    getUserMedia.mockResolvedValueOnce(c.stream)
    await user.click(screen.getByRole('button', { name: /resume camera/i }))
    await screen.findByRole('button', { name: /camera off/i })
    await user.click(screen.getAllByRole('link', { name: /my stash/i })[0])
    await screen.findByRole('heading', { level: 1, name: 'My Stash' })
    expect(c.track.stop).toHaveBeenCalled()
  })

  it('stops a stream that arrives after the user already left', async () => {
    const user = userEvent.setup()
    const late = fakeStream()
    let resolve!: (s: MediaStream) => void
    getUserMedia.mockReturnValueOnce(new Promise<MediaStream>((r) => (resolve = r)))
    renderApp('/try-on')
    await startCamera(user)
    await screen.findByText(/waiting for camera permission/i)
    await user.click(screen.getAllByRole('link', { name: /my stash/i })[0])
    await screen.findByRole('heading', { level: 1, name: 'My Stash' })
    await act(async () => resolve(late.stream))
    expect(late.track.stop).toHaveBeenCalled()
  })

  it('photo fallback: estimates nails, adjusts them by hand, saves a per-finger fit and downloads only on request', async () => {
    const user = userEvent.setup()
    renderApp('/try-on')
    await user.upload(await screen.findByLabelText(/choose a photo of your hand/i), new File(['x'], 'hand.jpg', { type: 'image/jpeg' }))
    const editor = await screen.findByTestId('nail-editor')
    expect(within(editor).queryByText(/placed for you/i)).not.toBeInTheDocument() // estimates were found
    const tabs = within(editor).getByRole('tablist', { name: /nail to adjust/i })
    expect(within(tabs).getAllByRole('tab').map((t) => t.textContent)).toEqual(['Thumb', 'Index', 'Middle', 'Ring', 'Little'])

    // adjust the middle nail: wider, rotated, nudged
    await user.click(within(tabs).getByRole('tab', { name: 'Middle' }))
    const panel = within(editor).getByRole('tabpanel', { name: /middle nail/i })
    const width = within(panel).getByLabelText('Width') as HTMLInputElement
    const before = Number(width.value)
    fireEvent.change(width, { target: { value: String(before + 6) } })
    expect(within(panel).getByText(`${before + 6}px`)).toBeInTheDocument()
    await user.click(within(panel).getByRole('button', { name: 'Move up' }))

    // turn a nail off and back on
    await user.click(within(tabs).getByRole('tab', { name: 'Thumb' }))
    await user.click(within(editor).getByRole('button', { name: /no polish on this nail/i }))
    expect(within(tabs).getByRole('tab', { name: /thumb \(off\)/i })).toBeInTheDocument()
    await user.click(within(editor).getByRole('button', { name: /place this nail/i }))
    expect(within(tabs).getByRole('tab', { name: 'Thumb' })).toBeInTheDocument()

    // save as calibration: only the adjusted finger changes
    await user.click(within(editor).getByRole('button', { name: /use these fits for the live camera/i }))
    const cal = getPreferences().tryOn.calibration
    expect(cal.middle.width).toBeGreaterThan(1)
    expect(cal.middle.along).not.toBe(0)
    expect(cal.index).toEqual({ width: 1, length: 1, along: 0, across: 0, rotation: 0 })
    expect(await screen.findByText(/saved the fit for/i)).toBeInTheDocument()

    // screenshots only on an explicit action
    expect(downloads).toEqual([])
    await user.click(within(editor).getByRole('button', { name: /download screenshot/i }))
    await waitFor(() => expect(downloads).toHaveLength(1))
    expect(downloads[0].name).toMatch(/^tint-and-tonic-try-on-\d{4}-\d{2}-\d{2}-\d{2}-\d{2}\.png$/)

    await user.click(within(editor).getByRole('button', { name: /close photo/i }))
    expect(screen.queryByTestId('nail-editor')).not.toBeInTheDocument()
  })

  it('photo fallback still works when hand tracking cannot load: manual placement', async () => {
    const user = userEvent.setup()
    trackerControl.fail = true
    vi.spyOn(console, 'error').mockImplementation(() => {})
    renderApp('/try-on')
    await user.upload(await screen.findByLabelText(/choose a photo of your hand/i), new File(['x'], 'hand.jpg', { type: 'image/jpeg' }))
    const editor = await screen.findByTestId('nail-editor')
    expect(editor).toHaveTextContent(/hand tracking isn’t available, so outlines were placed for you/i)
    expect(within(editor).getAllByRole('tab')).toHaveLength(5)
    // no estimates → nothing to derive a calibration from
    expect(within(editor).queryByRole('button', { name: /use these fits/i })).not.toBeInTheDocument()
  })

  it('per-finger fit sliders change only that finger and persist', async () => {
    const user = userEvent.setup()
    renderApp('/try-on')
    await user.click(await screen.findByRole('tab', { name: 'Fit' }))
    await user.click(screen.getByRole('tab', { name: 'Ring' }))
    fireEvent.change(screen.getByLabelText('Rotation'), { target: { value: '12' } })
    expect(getPreferences().tryOn.calibration.ring.rotation).toBe(12)
    expect(getPreferences().tryOn.calibration.middle.rotation).toBe(0)
    expect(JSON.parse(localStorage.getItem('tt.preferences.v1')!).tryOn.calibration.ring.rotation).toBe(12)
    await user.click(screen.getByRole('button', { name: /reset ring/i }))
    expect(getPreferences().tryOn.calibration.ring.rotation).toBe(0)
  })
})
