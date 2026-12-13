import { useId, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { NAIL_SHAPES, TRYON_DELEGATES, usePreferences, type NailShape, type TryOnDelegate, type TryOnPrefs } from '../../lib/preferences'
import { CALIBRATION_LIMITS, NEUTRAL, isNeutral, type FingerCalibration } from '../../lib/tryon/calibration'
import { FINGERS, FINGER_LABELS, type Finger } from '../../lib/tryon/landmarks'

const FIELDS: { key: keyof FingerCalibration; label: string; format: (v: number) => string }[] = [
  { key: 'width', label: 'Width', format: (v) => `${Math.round(v * 100)}%` },
  { key: 'length', label: 'Length', format: (v) => `${Math.round(v * 100)}%` },
  { key: 'along', label: 'Shift toward tip', format: (v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%` },
  { key: 'across', label: 'Shift sideways', format: (v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%` },
  { key: 'rotation', label: 'Rotation', format: (v) => `${v > 0 ? '+' : ''}${Math.round(v)}°` },
]

const DELEGATE_LABELS: Record<TryOnDelegate, string> = { auto: 'Automatic (GPU, falls back to CPU)', gpu: 'Prefer GPU', cpu: 'CPU only' }

export function useTryOnPrefs(): [TryOnPrefs, (patch: Partial<TryOnPrefs>) => void] {
  const [prefs, setPrefs] = usePreferences()
  return [prefs.tryOn, (patch) => setPrefs({ tryOn: { ...prefs.tryOn, ...patch } })]
}

/** Per-finger fit adjustments + Try-On settings. Changes apply live and are saved locally. */
export function CalibrationPanel() {
  const [tryOn, setTryOn] = useTryOnPrefs()
  const [finger, setFinger] = useState<Finger>('index')
  const ids = useId()
  const cal = tryOn.calibration[finger]

  const setField = (key: keyof FingerCalibration, value: number) =>
    setTryOn({ calibration: { ...tryOn.calibration, [finger]: { ...cal, [key]: value } } })

  return (
    <div className="space-y-5">
      <div>
        <p className="mb-2 text-xs text-ink-soft">
          Adjust each finger’s estimated nail so it sits on your real nail. Changes apply live and are saved in this browser (and in backups).
        </p>
        <div className="flex flex-wrap gap-1" role="tablist" aria-label="Finger">
          {FINGERS.map((f) => (
            <button
              key={f}
              type="button"
              role="tab"
              aria-selected={finger === f}
              onClick={() => setFinger(f)}
              className={`chip px-2.5 py-1 text-xs ${finger === f ? 'border-cherry bg-cherry text-cream hover:text-cream' : ''}`}
            >
              {FINGER_LABELS[f]}
              {!isNeutral(tryOn.calibration[f]) && <span className="size-1.5 rounded-full bg-current" aria-label="(adjusted)" />}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3" role="tabpanel" aria-label={`${FINGER_LABELS[finger]} fit`}>
        {FIELDS.map(({ key, label, format }) => {
          const lim = CALIBRATION_LIMITS[key]
          return (
            <div key={key}>
              <div className="mb-0.5 flex justify-between text-xs">
                <label htmlFor={`${ids}-${key}`} className="font-medium text-ink-soft">
                  {label}
                </label>
                <span className="text-ink-faint tabular-nums">{format(cal[key])}</span>
              </div>
              <input
                id={`${ids}-${key}`}
                type="range"
                min={lim.min}
                max={lim.max}
                step={lim.step}
                value={cal[key]}
                onChange={(e) => setField(key, Number(e.target.value))}
                className="w-full"
              />
            </div>
          )
        })}
        <div className="flex flex-wrap gap-2">
          <button type="button" className="chip text-xs" disabled={isNeutral(cal)} onClick={() => setTryOn({ calibration: { ...tryOn.calibration, [finger]: { ...NEUTRAL } } })}>
            <RotateCcw size={13} /> Reset {FINGER_LABELS[finger].toLowerCase()}
          </button>
          <button
            type="button"
            className="chip text-xs"
            disabled={FINGERS.every((f) => isNeutral(tryOn.calibration[f]))}
            onClick={() => setTryOn({ calibration: Object.fromEntries(FINGERS.map((f) => [f, { ...NEUTRAL }])) as TryOnPrefs['calibration'] })}
          >
            Reset all fingers
          </button>
        </div>
      </div>

      <div className="space-y-3 border-t border-line pt-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor={`${ids}-shape`} className="mb-1 block text-xs font-medium text-ink-soft">
              Nail outline
            </label>
            <select id={`${ids}-shape`} className="field h-9 cursor-pointer rounded-full py-0 text-sm capitalize" value={tryOn.shape} onChange={(e) => setTryOn({ shape: e.target.value as NailShape })}>
              {NAIL_SHAPES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={`${ids}-delegate`} className="mb-1 block text-xs font-medium text-ink-soft">
              Processing
            </label>
            <select id={`${ids}-delegate`} className="field h-9 cursor-pointer rounded-full py-0 text-sm" value={tryOn.delegate} onChange={(e) => setTryOn({ delegate: e.target.value as TryOnDelegate })}>
              {TRYON_DELEGATES.map((d) => (
                <option key={d} value={d}>
                  {DELEGATE_LABELS[d]}
                </option>
              ))}
            </select>
          </div>
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-ink-soft">
          <input type="checkbox" className="size-4 accent-[var(--color-cherry)]" checked={tryOn.showOutlines} onChange={(e) => setTryOn({ showOutlines: e.target.checked })} />
          Show estimated outlines
        </label>
        <label className="flex cursor-pointer items-start gap-2 text-sm text-ink-soft">
          <input type="checkbox" className="mt-0.5 size-4 accent-[var(--color-cherry)]" checked={tryOn.ignoreFacing} onChange={(e) => setTryOn({ ignoreFacing: e.target.checked })} />
          <span>Paint even when my palm seems to face the camera (if the orientation check gets it wrong)</span>
        </label>
      </div>
    </div>
  )
}
