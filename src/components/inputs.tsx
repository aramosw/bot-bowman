// Inputs that keep their own text while typing and report parsed values on every change,
// so values are saved immediately (a screen lock mid-entry loses nothing).
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ValueSource } from '../db/types'
import { formatSwimTime, parseSwimTime, SOURCE_OPTIONS } from '../lib/swimTime'

interface NumberProps {
  value?: number
  onChange: (value: number | undefined) => void
  label: string
  placeholder?: string
  decimal?: boolean
  className?: string
}

const show = (v?: number) => (v === undefined || Number.isNaN(v) ? '' : String(v))

export function NumberInput({ value, onChange, label, placeholder, decimal, className }: NumberProps) {
  const [text, setText] = useState(show(value))
  const focused = useRef(false)

  useEffect(() => {
    if (!focused.current) setText(show(value))
  }, [value])

  return (
    <input
      className={`input input--number ${className ?? ''}`}
      type="text"
      inputMode={decimal ? 'decimal' : 'numeric'}
      aria-label={label}
      placeholder={placeholder}
      value={text}
      onFocus={() => (focused.current = true)}
      onBlur={() => (focused.current = false)}
      onChange={(e) => {
        const raw = e.target.value
        setText(raw)
        const t = raw.replace(',', '.').trim()
        if (t === '') return onChange(undefined)
        const n = Number(t)
        if (Number.isFinite(n)) onChange(n)
      }}
    />
  )
}

interface TextProps {
  value?: string
  onChange: (value: string | undefined) => void
  label: string
  placeholder?: string
  className?: string
  /** A note: wraps onto new lines and grows to show all of it. */
  multiline?: boolean
}

export function TextInput({ value, onChange, label, placeholder, className, multiline }: TextProps) {
  const [text, setText] = useState(value ?? '')
  const focused = useRef(false)
  const area = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (!focused.current) setText(value ?? '')
  }, [value])

  // Tall enough for every line, so the whole note shows; again when the width changes and lines rewrap.
  useLayoutEffect(() => fitHeight(area.current), [text])
  useEffect(() => {
    const el = area.current
    if (!el) return
    let width = el.clientWidth
    const observer = new ResizeObserver(() => {
      if (el.clientWidth !== width) fitHeight(el)
      width = el.clientWidth
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [multiline])

  const props = {
    'aria-label': label,
    placeholder,
    value: text,
    onFocus: () => (focused.current = true),
    onBlur: () => (focused.current = false),
    onChange: (e: { target: { value: string } }) => {
      setText(e.target.value)
      onChange(e.target.value.trim() === '' ? undefined : e.target.value)
    },
  }
  if (multiline) return <textarea ref={area} className={`input input--grow ${className ?? ''}`} rows={1} {...props} />
  return <input className={`input ${className ?? ''}`} type="text" {...props} />
}

function fitHeight(el: HTMLTextAreaElement | null) {
  if (!el) return
  el.style.height = 'auto'
  el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`
}

interface TimeProps {
  value?: number
  onChange: (seconds: number | undefined) => void
  label: string
  placeholder?: string
  className?: string
}

/**
 * Swim time on the numeric keypad: "38.4", "132" (= 1:32) or "1:32". Shows how it was read while
 * typing, and the formatted time once the field loses focus.
 */
export function TimeInput({ value, onChange, label, placeholder, className }: TimeProps) {
  // While focused, show what's typed; otherwise the stored value, formatted.
  const [draft, setDraft] = useState<string | undefined>(undefined)
  const focused = draft !== undefined
  const text = draft ?? formatSwimTime(value)

  const parsed = parseSwimTime(text)
  const invalid = parsed === null
  const hint = focused && typeof parsed === 'number' && formatSwimTime(parsed) !== text.trim() ? formatSwimTime(parsed) : ''

  return (
    <span className={`time-input ${className ?? ''}`}>
      <input
        className={`input input--number${invalid ? ' input--invalid' : ''}`}
        type="text"
        inputMode="decimal"
        enterKeyHint="next"
        aria-label={label}
        aria-invalid={invalid}
        placeholder={placeholder}
        value={text}
        onFocus={() => setDraft(formatSwimTime(value))}
        onBlur={() => setDraft(undefined)}
        onChange={(e) => {
          const raw = e.target.value
          setDraft(raw)
          const next = parseSwimTime(raw)
          if (next !== null) onChange(next)
        }}
      />
      {hint && (
        <span className="time-input__hint" aria-hidden="true">
          {hint}
        </span>
      )}
    </span>
  )
}

const RPE = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]

/** RPE 1–10 as a row of keys; the chosen one shows pressed. `onPick` gets the key tapped. */
export function RpeKeys({ value, onPick, label, big }: { value?: number; onPick: (n: number) => void; label: string; big?: boolean }) {
  return (
    <div className={`rpe${big ? ' rpe--big' : ''}`} role="group" aria-label={label}>
      {RPE.map((n) => (
        <button key={n} className={`rpe__button${value === n ? ' rpe__button--on' : ''}`} aria-pressed={value === n} onClick={() => onPick(n)}>
          {n}
        </button>
      ))}
    </div>
  )
}

/** Where a time came from: pace clock or video, each with its precision. */
export function SourcePicker({ value, onPick, label }: { value: ValueSource; onPick: (source: ValueSource) => void; label: string }) {
  return (
    <div className="segmented segmented--small" role="group" aria-label={label}>
      {SOURCE_OPTIONS.map((o) => (
        <button
          key={o.source}
          className={`segmented__button${value === o.source ? ' segmented__button--on' : ''}`}
          aria-pressed={value === o.source}
          onClick={() => onPick(o.source)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
