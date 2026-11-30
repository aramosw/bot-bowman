import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { useDictation } from '../hooks/useDictation'
import { Icon } from './Icon'

interface Props {
  value: string
  onChange: (value: string) => void
  onSubmit: () => void
  label: string
  placeholder: string
  /** The coach can't be called (offline) or is answering. */
  disabled?: boolean
  autoFocus?: boolean
  /** Extra buttons on the left of the toolbar (e.g. Skip Questions). */
  extra?: ReactNode
  submitLabel?: string
}

/** Joins dictated words onto what was typed before the mic was switched on. */
const joinSpoken = (before: string, spoken: string) => (before && spoken ? `${before.trimEnd()} ${spoken}` : before + spoken)

// Enter sends on a keyboard; on a phone it starts a new line and the send button sends.
const coarse = () => typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches

/** The message box, as in Claude: grows with the text, with voice input and a round send button. */
export function ChatComposer({ value, onChange, onSubmit, label, placeholder, disabled, autoFocus, extra, submitLabel = 'Send' }: Props) {
  const area = useRef<HTMLTextAreaElement>(null)
  const before = useRef('')
  const dictation = useDictation((spoken) => onChange(joinSpoken(before.current, spoken)))
  const canSend = !disabled && value.trim().length > 0

  useLayoutEffect(() => {
    const el = area.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, window.innerHeight * 0.4)}px`
  }, [value])

  function send() {
    if (!canSend) return
    dictation.stop()
    onSubmit()
  }

  return (
    <form
      className="composer"
      onSubmit={(e) => {
        e.preventDefault()
        send()
      }}
    >
      <textarea
        ref={area}
        className="composer__input"
        aria-label={label}
        rows={1}
        value={value}
        placeholder={dictation.listening ? 'Listening…' : placeholder}
        autoFocus={autoFocus}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && !coarse()) {
            e.preventDefault()
            send()
          }
        }}
      />
      <div className="composer__bar">
        <div className="composer__extra">{extra}</div>
        {dictation.supported && (
          <button
            type="button"
            className={`icon-button${dictation.listening ? ' icon-button--live' : ''}`}
            aria-pressed={dictation.listening}
            title={dictation.listening ? 'Stop Dictation' : 'Dictate'}
            onClick={() => {
              if (dictation.listening) return dictation.stop()
              before.current = value
              dictation.start()
            }}
          >
            <Icon name={dictation.listening ? 'stop' : 'mic'} label={dictation.listening ? 'Stop Dictation' : 'Dictate'} />
          </button>
        )}
        <button type="submit" className="send-button" disabled={!canSend} title={submitLabel}>
          <Icon name="arrowUp" label={submitLabel} />
        </button>
      </div>
      {dictation.error && <p className="composer__note">{dictation.error}</p>}
    </form>
  )
}
