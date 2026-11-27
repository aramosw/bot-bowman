// Inputs that keep their own text while typing and report parsed values on every change,
// so values are saved immediately (a screen lock mid-entry loses nothing).
import { useEffect, useRef, useState } from 'react'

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
}

export function TextInput({ value, onChange, label, placeholder, className }: TextProps) {
  const [text, setText] = useState(value ?? '')
  const focused = useRef(false)

  useEffect(() => {
    if (!focused.current) setText(value ?? '')
  }, [value])

  return (
    <input
      className={`input ${className ?? ''}`}
      type="text"
      aria-label={label}
      placeholder={placeholder}
      value={text}
      onFocus={() => (focused.current = true)}
      onBlur={() => (focused.current = false)}
      onChange={(e) => {
        setText(e.target.value)
        onChange(e.target.value.trim() === '' ? undefined : e.target.value)
      }}
    />
  )
}
