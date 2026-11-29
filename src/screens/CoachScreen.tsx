import { useLiveQuery } from 'dexie-react-hooks'
import { newChat } from '../coach/conversation'
import { coachIsFake } from '../coach/client'
import { ProposalCard } from '../components/ProposalCard'
import { db } from '../db/db'
import { formatDayMonth, today } from '../lib/dates'
import { href, navigate } from '../routes'

/** S6: pending proposals, debriefs and chats, and the way into a new chat. */
export function CoachScreen() {
  const pending = useLiveQuery(() => db.proposals.where('status').equals('pending').sortBy('createdAt'), [])
  const conversations = useLiveQuery(() => db.conversations.orderBy('createdAt').reverse().limit(30).toArray(), [])
  const recent = useLiveQuery(async () => {
    const finished = (await db.sessions.orderBy('date').reverse().limit(10).toArray()).filter((s) => s.finishedAt && s.kind !== 'test')
    const templates = new Map((await db.sessionTemplates.toArray()).map((t) => [t.id, t.name]))
    const debriefed = new Set((await db.conversations.where('sessionId').anyOf(finished.map((s) => s.id)).toArray()).map((c) => c.sessionId))
    return finished.filter((s) => !debriefed.has(s.id)).slice(0, 3).map((s) => ({ ...s, name: s.templateId ? templates.get(s.templateId) : undefined }))
  }, [])

  if (!pending || !conversations || !recent) return <p className="muted">Loading…</p>

  return (
    <section className="coach">
      <h1 className="screen-title">Coach</h1>
      {coachIsFake && <p className="banner">The fake coach is on: replies are canned and nothing is sent.</p>}

      <h2 className="section-title">Pending Proposals</h2>
      {pending.length === 0 ? (
        <p className="muted">Nothing waiting. Proposals from debriefs and chats appear here until you accept or reject them.</p>
      ) : (
        <div className="coach__proposals">
          {pending.map((p) => (
            <ProposalCard key={p.id} proposal={p} />
          ))}
        </div>
      )}

      {recent.length > 0 && (
        <>
          <h2 className="section-title">Ready to Debrief</h2>
          <ul className="plain-list coach__list">
            {recent.map((s) => (
              <li key={s.id}>
                <a className="card coach__row" href={href({ name: 'debrief', sessionId: s.id })}>
                  <strong>{s.name ?? 'Session'}</strong>
                  <span className="muted">{formatDayMonth(s.date)}</span>
                </a>
              </li>
            ))}
          </ul>
        </>
      )}

      <div className="coach__head">
        <h2 className="section-title">Conversations</h2>
        <button className="button button--small" onClick={async () => navigate({ name: 'chat', conversationId: await newChat() })}>
          New Chat
        </button>
      </div>
      {conversations.length === 0 ? (
        <p className="muted">No debriefs or chats yet. Finish a session and tap Debrief With Coach, or start a chat.</p>
      ) : (
        <ul className="plain-list coach__list">
          {conversations.map((c) => (
            <li key={c.id}>
              <a className="card coach__row" href={href({ name: 'chat', conversationId: c.id })}>
                <strong>{c.title ?? (c.kind === 'chat' ? 'Chat' : 'Debrief')}</strong>
                <span className="muted">{formatDayMonth(today(new Date(c.createdAt)))}</span>
              </a>
            </li>
          ))}
        </ul>
      )}

      <p className="muted coach__foot">
        Change the provider, model and monthly cap in <a href={href({ name: 'settings' })}>Settings</a>. Evidence the coach may cite is in the{' '}
        <a href={href({ name: 'evidence' })}>Evidence Library</a>.
      </p>
    </section>
  )
}
