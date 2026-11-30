import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { coachIsFake } from '../coach/client'
import { newChat } from '../coach/conversation'
import { queueFirstMessage } from '../coach/firstMessage'
import { ChatComposer } from '../components/ChatComposer'
import { CoachSidebar } from '../components/CoachSidebar'
import { ProposalCard } from '../components/ProposalCard'
import { db } from '../db/db'
import { href, navigate } from '../routes'

function greeting(hour = new Date().getHours()): string {
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

/** S6, laid out like Claude's home: the chat list beside a greeting and a message box, then pending proposals. */
export function CoachScreen() {
  const pending = useLiveQuery(() => db.proposals.where('status').equals('pending').sortBy('createdAt'), [])
  const [text, setText] = useState('')

  async function start() {
    const id = await newChat()
    queueFirstMessage(id, text.trim())
    navigate({ name: 'chat', conversationId: id })
  }

  return (
    <div className="coach-layout coach-layout--home">
      <CoachSidebar />
      <section className="coach-home">
        {coachIsFake && <p className="banner">The fake coach is on: replies are canned and nothing is sent.</p>}
        <h1 className="coach-home__greeting">{greeting()}</h1>
        <ChatComposer
          value={text}
          onChange={setText}
          onSubmit={start}
          label="Message the Coach"
          placeholder="How can I help with your training?"
          disabled={!navigator.onLine && !coachIsFake}
        />

        <h2 className="section-title">Pending Proposals</h2>
        {!pending ? (
          <p className="muted">Loading…</p>
        ) : pending.length === 0 ? (
          <p className="muted">Nothing waiting. Proposals from debriefs and chats appear here until you accept or reject them.</p>
        ) : (
          <div className="coach__proposals">
            {pending.map((p) => (
              <ProposalCard key={p.id} proposal={p} />
            ))}
          </div>
        )}

        <p className="muted coach__foot">
          Change the provider, model and monthly cap in <a href={href({ name: 'settings' })}>Settings</a>. Evidence the coach may cite is in the{' '}
          <a href={href({ name: 'evidence' })}>Evidence Library</a>.
        </p>
      </section>
    </div>
  )
}
