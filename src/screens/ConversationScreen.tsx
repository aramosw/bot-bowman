import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { CoachError, coachIsFake, type CoachMode } from '../coach/client'
import { debriefId, ensureDebrief, sendTurn } from '../coach/conversation'
import { ProposalCard } from '../components/ProposalCard'
import { db } from '../db/db'
import type { Conversation, Proposal } from '../db/types'
import { dayLong, formatDayMonth } from '../lib/dates'
import { href } from '../routes'

/** A debrief opened from a logged session: creates it on first open (COACH-1). */
export function DebriefScreen({ sessionId }: { sessionId: string }) {
  const [error, setError] = useState<string>()
  const session = useLiveQuery(() => db.sessions.get(sessionId).then((s) => s ?? null), [sessionId])
  useEffect(() => {
    if (session) ensureDebrief(sessionId).catch(() => setError('Couldn’t start the debrief.'))
  }, [session, sessionId])
  if (session === null) return <p className="muted">That session isn’t on this device.</p>
  if (error) return <p className="banner banner--error">{error}</p>
  return <ConversationScreen conversationId={debriefId(sessionId)} />
}

type Stage = 'start' | 'answer' | 'chat'

/** S6: a debrief (questions, answers, then proposals) or a free chat (COACH-5). */
export function ConversationScreen({ conversationId }: { conversationId: string }) {
  const conversation = useLiveQuery(() => db.conversations.get(conversationId).then((c) => c ?? null), [conversationId])
  const messages = useLiveQuery(
    () => db.messages.where('conversationId').equals(conversationId).sortBy('createdAt'),
    [conversationId],
  )
  const proposals = useLiveQuery(() => db.proposals.where('conversationId').equals(conversationId).toArray(), [conversationId])
  const session = useLiveQuery(
    async () => (conversation?.sessionId ? ((await db.sessions.get(conversation.sessionId)) ?? null) : null),
    [conversation?.sessionId],
  )
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const [online, setOnline] = useState(() => navigator.onLine)

  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])

  if (conversation === undefined || !messages || !proposals) return <p className="muted">Loading…</p>
  if (conversation === null) return <p className="muted">Starting…</p>

  const replies = messages.filter((m) => m.role === 'assistant').length
  const stage: Stage = conversation.kind === 'chat' ? 'chat' : replies === 0 ? 'start' : replies === 1 ? 'answer' : 'chat'
  const byId = new Map(proposals.map((p) => [p.id, p]))
  const canCall = online || coachIsFake

  async function turn(conv: Conversation, mode: CoachMode, message?: string) {
    setBusy(true)
    setError(undefined)
    try {
      await sendTurn(conv, mode, message)
      setText('')
    } catch (e) {
      setError(e instanceof CoachError ? e.message : 'The coach couldn’t answer. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="coach-chat">
      <p>
        <a href={href({ name: 'coach' })}>← Coach</a>
      </p>
      <h1 className="screen-title">{conversation.title ?? (conversation.kind === 'chat' ? 'Chat' : 'Debrief')}</h1>
      {session && (
        <p className="muted">
          {dayLong(session.date)} {formatDayMonth(session.date)} · {session.slot.toUpperCase()}
          {session.sessionRpe !== undefined ? ` · RPE ${session.sessionRpe}` : ''}
        </p>
      )}

      <ol className="plain-list coach-chat__messages">
        {messages.map((m) => (
          <li key={m.id} className={`coach-msg coach-msg--${m.role}`}>
            <p className="coach-msg__text">{m.content}</p>
            {m.proposalIds
              ?.map((id) => byId.get(id))
              .filter((p): p is Proposal => !!p)
              .map((p) => <ProposalCard key={p.id} proposal={p} />)}
          </li>
        ))}
        {busy && <li className="coach-msg coach-msg--assistant muted">The coach is thinking…</li>}
      </ol>

      {error && <p className="banner banner--error">{error}</p>}
      {/* The athlete's last message got no reply (the coach failed): send it again without retyping. */}
      {!busy && stage !== 'start' && messages.at(-1)?.role === 'user' && (
        <div className="button-row">
          <button className="button" disabled={!canCall} onClick={() => turn(conversation, stage === 'answer' ? 'proposals' : 'chat')}>
            Try Again
          </button>
        </div>
      )}
      {!canCall && <p className="banner">The coach needs a connection. Your logs are saved; come back when you’re online.</p>}

      {stage === 'start' && (
        <div className="button-row">
          <button className="button button--primary" disabled={busy || !canCall} onClick={() => turn(conversation, 'questions')}>
            Start Debrief
          </button>
        </div>
      )}

      {stage !== 'start' && (
        <form
          className="coach-chat__form"
          onSubmit={(e) => {
            e.preventDefault()
            if (!text.trim()) return
            turn(conversation, stage === 'answer' ? 'proposals' : 'chat', text)
          }}
        >
          <label className="field">
            <span>{stage === 'answer' ? 'Your Answers' : 'Message'}</span>
            <textarea
              className="input coach-chat__input"
              rows={3}
              value={text}
              placeholder={stage === 'answer' ? 'Answer any of the questions, in a line or two.' : 'Ask the coach anything about your training.'}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
          <div className="button-row">
            <button className="button button--primary" type="submit" disabled={busy || !canCall || !text.trim()}>
              {stage === 'answer' ? 'Send Answers' : 'Send'}
            </button>
            {stage === 'answer' && (
              <button className="button" type="button" disabled={busy || !canCall} onClick={() => turn(conversation, 'proposals')}>
                Skip Questions
              </button>
            )}
          </div>
        </form>
      )}
    </section>
  )
}
