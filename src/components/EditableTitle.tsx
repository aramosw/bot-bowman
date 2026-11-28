import { useEffect, useRef, useState } from 'react'
import { Icon } from './Icon'

interface Props {
  value: string
  /** Called with the trimmed name on every change; never with an empty one. */
  onChange: (value: string) => void
  label: string
}

/** A screen title that is also its own rename field. Saves as you type; an empty name is put back on leaving. */
export function EditableTitle({ value, onChange, label }: Props) {
  const [text, setText] = useState(value)
  const focused = useRef(false)

  useEffect(() => {
    if (!focused.current) setText(value)
  }, [value])

  return (
    <label className="title-edit">
      <input
        className="title-edit__input"
        aria-label={label}
        value={text}
        maxLength={60}
        onFocus={() => (focused.current = true)}
        onBlur={() => {
          focused.current = false
          if (!text.trim()) setText(value)
        }}
        onChange={(e) => {
          setText(e.target.value)
          const next = e.target.value.trim()
          if (next) onChange(next)
        }}
      />
      <Icon name="pencil" size={18} className="title-edit__icon" />
    </label>
  )
}
