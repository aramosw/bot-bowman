import { useLayoutEffect, useRef, useState } from 'react'
import type { CoachMessage, Proposal } from '../db/types'
import { copyText } from '../lib/clipboard'
import { Icon } from './Icon'
import { Markdown } from './Markdown'
import { ProposalCard } from './ProposalCard'

interface Props {
  message: CoachMessage
  proposals: Proposal[]
  /** Given for the athlete's messages while the coach can be asked: edit and send again. */
  onResend?: (text: string) => void
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      className="icon-button icon-button--small"
      title={copied ? 'Copied' : 'Copy'}
      onClick={async () => {
        if (!(await copyText(text))) return
        setCopied(true)
        window.setTimeout(() => setCopied(false), 1500)
      }}
    >
      <Icon name={copied ? 'check' : 'copy'} size={16} label={copied ? 'Copied' : 'Copy'} />
    </button>
  )
}

/** One message, laid out as in Claude: the athlete's in a bubble on the right, the coach's as plain prose. */
export function ChatMessage({ message, proposals, onResend }: Props) {
  const [draft, setDraft] = useState<string>()
  const area = useRef<HTMLTextAreaElement>(null)
  const mine = message.role === 'user'

  useLayoutEffect(() => {
    const el = area.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [draft])

  if (draft !== undefined) {
    return (
      <li className="msg msg--user msg--editing">
        <form
          className="msg__edit"
          onSubmit={(e) => {
            e.preventDefault()
            if (!draft.trim()) return
            onResend?.(draft.trim())
            setDraft(undefined)
          }}
        >
          <textarea
            ref={area}
            className="msg__edit-input"
            aria-label="Edit Message"
            value={draft}
            autoFocus
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && setDraft(undefined)}
          />
          <p className="msg__edit-note">Sending this replaces the coach’s answers from here on.</p>
          <div className="button-row msg__edit-actions">
            <button type="button" className="button button--small" onClick={() => setDraft(undefined)}>
              Cancel
            </button>
            <button type="submit" className="button button--small button--primary" disabled={!draft.trim()}>
              Send
            </button>
          </div>
        </form>
      </li>
    )
  }

  return (
    <li className={`msg msg--${message.role}`}>
      {mine ? <p className="msg__bubble">{message.content}</p> : <Markdown text={message.content} />}
      {proposals.length > 0 && (
        <div className="msg__proposals">
          {proposals.map((p) => (
            <ProposalCard key={p.id} proposal={p} />
          ))}
        </div>
      )}
      <div className="msg__actions">
        <CopyButton text={message.content} />
        {mine && onResend && (
          <button type="button" className="icon-button icon-button--small" title="Edit" onClick={() => setDraft(message.content)}>
            <Icon name="pencil" size={16} label="Edit" />
          </button>
        )}
      </div>
    </li>
  )
}
