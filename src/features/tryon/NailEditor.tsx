import { useCallback, useEffect, useId, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Download, Plus, RotateCcw, Save, Trash2 } from 'lucide-react'
import type { NailShape } from '../../lib/preferences'
import { deriveCalibration, type FingerCalibration, type NailRegion } from '../../lib/tryon/calibration'
import { FINGERS, FINGER_LABELS, type Finger, type Handedness } from '../../lib/tryon/landmarks'
import { defaultManualRegions } from '../../lib/tryon/nailGeometry'
import { canvasToPng, drawTryOnFrame, type TryOnLook } from '../../lib/tryon/overlayRender'
import { nailOutline, outlineToSvgPath } from '../../lib/tryon/nailOutline'
import { downloadBlob } from '../../lib/download'
import { Button } from '../../components/Button'
import { useFeedback } from '../../components/Feedback'

export interface EditorInput {
  /** Unmirrored source pixels (a frozen camera frame or a photo) */
  image: HTMLCanvasElement
  mirror: boolean
  regions: Partial<Record<Finger, NailRegion>>
  /** Raw estimates per finger (for "save as calibration") */
  estimates: Partial<Record<Finger, { raw: NailRegion; handedness: Handedness }>>
  /** Why there are no / few estimates (shown to the user) */
  note?: string
  source: 'camera' | 'photo'
}

interface Props {
  input: EditorInput
  look: TryOnLook | null
  strength: number
  shape: NailShape
  showPolish: boolean
  onSaveCalibration: (patch: Partial<Record<Finger, FingerCalibration>>) => void
  onExit: () => void
  exitLabel: string
}

type DragKind = 'move' | 'tip' | 'side'
const PAD_RATIO = 0.018 // handle offset/radius relative to the image's short side

export function NailEditor({ input, look, strength, shape, showPolish, onSaveCalibration, onExit, exitLabel }: Props) {
  const { image, mirror } = input
  const W = image.width
  const H = image.height
  const pad = Math.min(W, H) * PAD_RATIO
  const ids = useId()
  const { toast } = useFeedback()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const groupRef = useRef<SVGGElement>(null)
  const drag = useRef<{ finger: Finger; kind: DragKind; start: { x: number; y: number }; region: NailRegion } | null>(null)
  const defaults = useMemo(() => defaultManualRegions(W, H), [W, H])

  const [regions, setRegions] = useState<Record<Finger, NailRegion | null>>(
    () => Object.fromEntries(FINGERS.map((f) => [f, input.regions[f] ?? null])) as Record<Finger, NailRegion | null>,
  )
  const [selected, setSelected] = useState<Finger>(() => FINGERS.find((f) => input.regions[f]) ?? 'index')
  const [outlines, setOutlines] = useState(true)
  const sel = regions[selected]

  const list = useMemo(() => FINGERS.flatMap((f) => (regions[f] ? [{ ...regions[f]!, key: f }] : [])), [regions])

  const redraw = useCallback(
    (withOutlines: boolean) => {
      const ctx = canvasRef.current?.getContext('2d')
      if (!ctx || typeof Path2D === 'undefined') return
      drawTryOnFrame(ctx, image, list, look, { mirror, showPolish, strength, shape, outlines: withOutlines, selectedKey: selected })
    },
    [image, list, look, mirror, showPolish, strength, shape, selected],
  )
  useEffect(() => redraw(outlines), [redraw, outlines])

  const update = (f: Finger, patch: Partial<NailRegion>) => setRegions((r) => (r[f] ? { ...r, [f]: { ...r[f]!, ...patch } } : r))

  // ---------- pointer editing (in image coordinates, mirroring handled by the group CTM) ----------
  const toImage = (e: ReactPointerEvent) => {
    const g = groupRef.current
    const svg = g?.ownerSVGElement
    const ctm = g?.getScreenCTM?.()
    if (!g || !svg || !ctm) return null
    const pt = svg.createSVGPoint()
    pt.x = e.clientX
    pt.y = e.clientY
    const p = pt.matrixTransform(ctm.inverse())
    return { x: p.x, y: p.y }
  }

  const beginDrag = (e: ReactPointerEvent, finger: Finger, kind: DragKind) => {
    const r = regions[finger]
    const p = toImage(e)
    if (!r || !p) return
    e.preventDefault()
    e.stopPropagation()
    ;(e.currentTarget as SVGElement).ownerSVGElement?.setPointerCapture?.(e.pointerId)
    setSelected(finger)
    drag.current = { finger, kind, start: p, region: r }
  }

  const onMove = (e: ReactPointerEvent) => {
    const d = drag.current
    if (!d) return
    const p = toImage(e)
    if (!p) return
    const r = d.region
    if (d.kind === 'move') {
      update(d.finger, { cx: r.cx + p.x - d.start.x, cy: r.cy + p.y - d.start.y })
    } else if (d.kind === 'tip') {
      const dx = p.x - r.cx
      const dy = p.y - r.cy
      update(d.finger, { angle: Math.atan2(dy, dx), length: Math.max(pad, 2 * (Math.hypot(dx, dy) - pad)) })
    } else {
      const px = -Math.sin(r.angle)
      const py = Math.cos(r.angle)
      const proj = Math.abs((p.x - r.cx) * px + (p.y - r.cy) * py)
      update(d.finger, { width: Math.max(pad, 2 * (proj - pad)) })
    }
  }
  const endDrag = () => {
    drag.current = null
  }

  // ---------- actions ----------
  const nudge = (dx: number, dy: number) => sel && update(selected, { cx: sel.cx + dx * (mirror ? -1 : 1), cy: sel.cy + dy })
  const step = Math.max(1, Math.min(W, H) * 0.004)

  const saveCalibration = () => {
    const patch: Partial<Record<Finger, FingerCalibration>> = {}
    for (const f of FINGERS) {
      const est = input.estimates[f]
      const r = regions[f]
      if (est && r) patch[f] = deriveCalibration(est.raw, r, est.handedness)
    }
    const n = Object.keys(patch).length
    if (!n) return
    onSaveCalibration(patch)
    toast(`Saved the fit for ${n} finger${n === 1 ? '' : 's'}: the live camera uses it now`)
  }

  const screenshot = async () => {
    const canvas = canvasRef.current
    if (!canvas) return
    redraw(false) // never include editing outlines in the picture
    try {
      const blob = await canvasToPng(canvas)
      const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')
      downloadBlob(blob, `tint-and-tonic-try-on-${stamp}.png`)
      toast('Screenshot downloaded')
    } catch {
      toast('The screenshot could not be created.', 'error')
    } finally {
      redraw(outlines)
    }
  }

  const canCalibrate = FINGERS.some((f) => input.estimates[f] && regions[f])
  const deg = (r: NailRegion) => ((r.angle + Math.PI / 2) * 180) / Math.PI
  const sizeMax = Math.round(Math.min(W, H) / 3)

  return (
    <div className="space-y-4" data-testid="nail-editor">
      {input.note && <p className="rounded-xl bg-butter-soft/70 px-3 py-2 text-sm text-ink-soft ring-1 ring-butter">{input.note}</p>}

      <div className="relative mx-auto w-full overflow-hidden rounded-2xl bg-[#0D0A12] ring-1 ring-[#3a3247]" style={{ aspectRatio: `${W} / ${H}`, maxHeight: '70vh', maxWidth: `calc(70vh * ${W / H})` }}>
        <canvas ref={canvasRef} width={W} height={H} className="absolute inset-0 h-full w-full" role="img" aria-label="Your hand with polish on the adjusted nails" />
        <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 h-full w-full touch-none select-none" onPointerMove={onMove} onPointerUp={endDrag} onPointerCancel={endDrag} aria-hidden>
          <g ref={groupRef} transform={mirror ? `translate(${W} 0) scale(-1 1)` : undefined}>
            {FINGERS.map((f) => {
              const r = regions[f]
              if (!r) return null
              const ux = Math.cos(r.angle)
              const uy = Math.sin(r.angle)
              return (
                <g key={f}>
                  <path d={outlineToSvgPath(nailOutline(r, shape))} fill="transparent" stroke="none" pointerEvents="all" className="cursor-move" onPointerDown={(e) => beginDrag(e, f, 'move')} />
                  {selected === f && (
                    <>
                      <circle
                        cx={r.cx + ux * (r.length / 2 + pad)}
                        cy={r.cy + uy * (r.length / 2 + pad)}
                        r={pad}
                        fill="#D81E3A"
                        stroke="#FFFCF5"
                        strokeWidth={pad * 0.25}
                        className="cursor-grab"
                        onPointerDown={(e) => beginDrag(e, f, 'tip')}
                      />
                      <circle
                        cx={r.cx - uy * (r.width / 2 + pad)}
                        cy={r.cy + ux * (r.width / 2 + pad)}
                        r={pad * 0.8}
                        fill="#FFFCF5"
                        stroke="#D81E3A"
                        strokeWidth={pad * 0.25}
                        className="cursor-ew-resize"
                        onPointerDown={(e) => beginDrag(e, f, 'side')}
                      />
                    </>
                  )}
                </g>
              )
            })}
          </g>
        </svg>
      </div>
      <p className="text-center text-xs text-ink-faint">
        Drag a nail to move it · drag the dark dot to rotate and lengthen · drag the light dot to widen. These are estimated outlines; fit them to your real nails.
      </p>

      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Nail to adjust">
        {FINGERS.map((f) => (
          <button
            key={f}
            type="button"
            role="tab"
            aria-selected={selected === f}
            onClick={() => setSelected(f)}
            className={`chip px-3 py-1 text-xs ${selected === f ? 'border-butter bg-butter text-[#1F1A2E] hover:text-[#1F1A2E]' : ''} ${regions[f] ? '' : 'border-dashed'}`}
          >
            {FINGER_LABELS[f]}
            {!regions[f] && ' (off)'}
          </button>
        ))}
      </div>

      <div className="rounded-2xl border border-ink/30 bg-paper p-4" role="tabpanel" aria-label={`${FINGER_LABELS[selected]} nail`}>
        {sel ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Slider id={`${ids}-w`} label="Width" value={Math.round(sel.width)} min={3} max={sizeMax} onChange={(v) => update(selected, { width: v })} suffix="px" />
            <Slider id={`${ids}-l`} label="Length" value={Math.round(sel.length)} min={3} max={sizeMax} onChange={(v) => update(selected, { length: v })} suffix="px" />
            <Slider
              id={`${ids}-r`}
              label="Rotation"
              value={Math.round(((deg(sel) + 540) % 360) - 180)}
              min={-180}
              max={180}
              onChange={(v) => update(selected, { angle: (v * Math.PI) / 180 - Math.PI / 2 })}
              suffix="°"
            />
            <div>
              <span className="mb-1 block text-xs font-medium text-ink-soft">Position</span>
              <div className="flex gap-1">
                <IconNudge label="Move left" onClick={() => nudge(-step, 0)} icon={<ArrowLeft size={15} />} />
                <IconNudge label="Move up" onClick={() => nudge(0, -step)} icon={<ArrowUp size={15} />} />
                <IconNudge label="Move down" onClick={() => nudge(0, step)} icon={<ArrowDown size={15} />} />
                <IconNudge label="Move right" onClick={() => nudge(step, 0)} icon={<ArrowRight size={15} />} />
              </div>
            </div>
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              {input.estimates[selected] && (
                <button type="button" className="chip text-xs" onClick={() => update(selected, input.regions[selected] ?? input.estimates[selected]!.raw)}>
                  <RotateCcw size={13} /> Reset to estimate
                </button>
              )}
              <button type="button" className="chip text-xs" onClick={() => setRegions((r) => ({ ...r, [selected]: null }))}>
                <Trash2 size={13} /> No polish on this nail
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm text-ink-soft">No outline for the {FINGER_LABELS[selected].toLowerCase()} nail.</p>
            <button
              type="button"
              className="chip text-xs"
              onClick={() => setRegions((r) => ({ ...r, [selected]: input.regions[selected] ?? input.estimates[selected]?.raw ?? defaults.find((d) => d.finger === selected)! }))}
            >
              <Plus size={13} /> Place this nail
            </button>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => void screenshot()} disabled={!list.length}>
          <Download size={16} /> Download screenshot
        </Button>
        {canCalibrate && (
          <Button variant="secondary" onClick={saveCalibration}>
            <Save size={16} /> Use these fits for the live camera
          </Button>
        )}
        <label className="ml-1 inline-flex cursor-pointer items-center gap-2 text-sm text-ink-soft">
          <input type="checkbox" className="size-4 accent-[var(--color-cherry)]" checked={outlines} onChange={(e) => setOutlines(e.target.checked)} />
          Show outlines
        </label>
        <Button variant="ghost" className="ml-auto" onClick={onExit}>
          {exitLabel}
        </Button>
      </div>
    </div>
  )
}

function Slider({ id, label, value, min, max, onChange, suffix }: { id: string; label: string; value: number; min: number; max: number; onChange: (v: number) => void; suffix: string }) {
  return (
    <div>
      <div className="mb-0.5 flex justify-between text-xs">
        <label htmlFor={id} className="font-medium text-ink-soft">
          {label}
        </label>
        <span className="text-ink-faint tabular-nums">
          {value}
          {suffix}
        </span>
      </div>
      <input id={id} type="range" min={min} max={max} value={Math.max(min, Math.min(max, value))} onChange={(e) => onChange(Number(e.target.value))} className="w-full" />
    </div>
  )
}

function IconNudge({ label, onClick, icon }: { label: string; onClick: () => void; icon: ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className="inline-flex size-9 items-center justify-center rounded-lg border border-ink/50 bg-paper/80 text-ink-soft hover:border-cherry-soft hover:text-cherry">
      {icon}
    </button>
  )
}
