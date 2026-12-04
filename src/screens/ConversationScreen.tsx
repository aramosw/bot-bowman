import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { CoachError, coachIsFake, type CoachMode } from '../coach/client'
import { debriefId, ensureDebrief, renameConversation, rewindTo, sendTurn } from '../coach/conversation'
import { takeFirstMessage } from '../coach/firstMessage'
import { ChatComposer } from '../components/ChatComposer'
import { ChatMessage } from '../components/ChatMessage'
import { CoachSidebar } from '../components/CoachSidebar'
import { EditableTitle } from '../components/EditableTitle'
import { KIND_LABEL } from '../components/kinds'
import { WaterHeader } from '../components/pool/Water'
import { db } from '../db/db'
import type { Conversation, Proposal } from '../db/types'
import { dayLong, formatDayMonth, today } from '../lib/dates'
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

function useOnline(): boolean {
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
  return online
}

/** S6: a debrief (questions, answers, then proposals) or a free chat (COACH-5), laid out like a Claude chat. */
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
  const online = useOnline()
  const end = useRef<HTMLDivElement>(null)
  const canCall = online || coachIsFake

  async function turn(conv: Conversation, mode: CoachMode, message?: string) {
    setBusy(true)
    setError(undefined)
    try {
      await sendTurn(conv, mode, message)
    } catch (e) {
      setError(e instanceof CoachError ? e.message : 'The coach couldn’t answer. Try again.')
    } finally {
      setBusy(false)
    }
  }

  // A message typed on the Coach home goes as soon as its new chat opens.
  useEffect(() => {
    if (!conversation) return
    const first = takeFirstMessage(conversation.id)
    if (first) void turn(conversation, 'chat', first) // eslint-disable-line react-hooks/set-state-in-effect -- sends a message queued elsewhere, once
  }, [conversation]) // eslint-disable-line react-hooks/exhaustive-deps -- `turn` is a plain function of this render

  // Keep the newest message in view, as a chat does.
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' })
  }, [messages?.length, busy])

  if (conversation === undefined || !messages || !proposals) return <p className="muted">Loading…</p>
  if (conversation === null) return <p className="muted">Starting…</p>

  const replies = messages.filter((m) => m.role === 'assistant').length
  const stage: Stage = conversation.kind === 'chat' ? 'chat' : replies === 0 ? 'start' : replies === 1 ? 'answer' : 'chat'
  const byId = new Map(proposals.map((p) => [p.id, p]))
  const mode: CoachMode = stage === 'answer' ? 'proposals' : 'chat'

  async function resend(messageId: string, edited: string) {
    const sendMode = await rewindTo(conversation!, messageId)
    await turn(conversation!, sendMode, edited)
  }

  const started = today(new Date(conversation.createdAt))
  const eyebrow = session
    ? [
        `Debrief · ${KIND_LABEL[session.kind]}`,
        `${dayLong(session.date)} ${formatDayMonth(session.date)}`,
        session.sessionRpe !== undefined ? `RPE ${session.sessionRpe}` : undefined,
      ]
        .filter(Boolean)
        .join(' · ')
    : `${conversation.kind === 'chat' ? 'Chat' : 'Debrief'} · Started ${dayLong(started)} ${formatDayMonth(started)}`

  return (
    <>
      <WaterHeader
        className="chat-head"
        back={{ href: href({ name: 'coach' }), label: 'Coach' }}
        eyebrow={
          <>
            {session && <i className={`float float--${session.kind} float--lit`} aria-hidden="true" />}
            {eyebrow}
          </>
        }
      >
        <EditableTitle value={conversation.title ?? (conversation.kind === 'chat' ? 'Chat' : 'Debrief')} onChange={(t) => renameConversation(conversation.id, t)} label="Chat Name" />
      </WaterHeader>
    <div className="coach-layout coach-layout--chat">
      <CoachSidebar activeId={conversation.id} />
      <section className="chat">
        <ol className="plain-list chat__messages">
          {messages.length === 0 && !busy && stage === 'chat' && <li className="muted chat__empty">Ask the coach anything about your training.</li>}
          {messages.map((m) => (
            <ChatMessage
              key={m.id}
              message={m}
              proposals={(m.proposalIds ?? []).map((id) => byId.get(id)).filter((p): p is Proposal => !!p)}
              onResend={m.role === 'user' && !busy && canCall ? (edited) => resend(m.id, edited) : undefined}
            />
          ))}
          {busy && (
            <li className="msg msg--assistant msg--thinking" aria-live="polite">
              <span className="thinking-dots" aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
              <span className="visually-hidden">The coach is thinking…</span>
            </li>
          )}
        </ol>
        <div ref={end} />

        {error && <p className="banner banner--error">{error}</p>}
        {/* The athlete's last message got no reply (the coach failed): send it again without retyping. */}
        {!busy && stage !== 'start' && messages.at(-1)?.role === 'user' && (
          <div className="button-row">
            <button className="button" disabled={!canCall} onClick={() => turn(conversation, mode)}>
              Try Again
            </button>
          </div>
        )}
        {!canCall && <p className="banner">The coach needs a connection. Your logs are saved; come back when you’re online.</p>}

        <div className="chat__dock">
          {stage === 'start' ? (
            <div className="button-row chat__start">
              <button className="button button--primary" disabled={busy || !canCall} onClick={() => turn(conversation, 'questions')}>
                Start Debrief
              </button>
            </div>
          ) : (
            <ChatComposer
              value={text}
              onChange={setText}
              onSubmit={() => {
                // Out of the box as soon as it's sent: it shows in the thread straight away, saved before the coach is asked.
                setText('')
                void turn(conversation, mode, text)
              }}
              label={stage === 'answer' ? 'Your Answers' : 'Message'}
              placeholder={stage === 'answer' ? 'Answer any of the questions, in a line or two.' : 'Reply to the coach…'}
              disabled={busy || !canCall}
              submitLabel={stage === 'answer' ? 'Send Answers' : 'Send'}
              extra={
                stage === 'answer' && (
                  <button className="button button--small button--quiet" type="button" disabled={busy || !canCall} onClick={() => turn(conversation, 'proposals')}>
                    Skip Questions
                  </button>
                )
              }
            />
          )}
        </div>
      </section>
    </div>
    </>
  )
}
