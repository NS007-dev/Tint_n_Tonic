import { useEffect, useId, useState } from 'react'
import { normalizeHex } from '../lib/color'

interface ColorFieldProps {
  label: string
  value: string
  onChange: (hex: string) => void
  hint?: string
}

/** Native colour picker + editable hex text, kept in sync. */
export function ColorField({ label, value, onChange, hint }: ColorFieldProps) {
  const id = useId()
  const [text, setText] = useState(value)
  const [invalid, setInvalid] = useState(false)

  useEffect(() => {
    setText(value)
    setInvalid(false)
  }, [value])

  const commit = (raw: string) => {
    const n = normalizeHex(raw)
    if (n) {
      setInvalid(false)
      onChange(n)
    } else {
      setInvalid(raw.trim().length > 0)
    }
  }

  return (
    <div>
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <div className="flex items-center gap-2">
        <label
          className="relative size-11 shrink-0 cursor-pointer overflow-hidden rounded-xl shadow-[inset_0_0_0_1px_rgb(0_0_0/0.1)]"
          style={{ background: value }}
        >
          <span className="sr-only">Open colour picker for {label}</span>
          <input
            type="color"
            value={value.toLowerCase()}
            onChange={(e) => onChange(e.target.value.toUpperCase())}
            className="absolute inset-0 cursor-pointer opacity-0"
          />
        </label>
        <input
          id={id}
          className={`field font-mono uppercase ${invalid ? 'border-[#b3243a]' : ''}`}
          value={text}
          maxLength={7}
          spellCheck={false}
          aria-invalid={invalid}
          aria-describedby={hint ? `${id}-hint` : undefined}
          onChange={(e) => {
            setText(e.target.value)
            if (normalizeHex(e.target.value) && e.target.value.replace('#', '').length === 6) commit(e.target.value)
          }}
          onBlur={(e) => commit(e.target.value)}
        />
      </div>
      {invalid ? (
        <p className="mt-1 text-xs text-[#9e2c3a]">Use a hex code like #873D52.</p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="mt-1 text-xs text-ink-faint">
            {hint}
          </p>
        )
      )}
    </div>
  )
}
