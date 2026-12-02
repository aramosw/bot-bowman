import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { coachIsFake } from '../coach/client'
import { newChat } from '../coach/conversation'
import { queueFirstMessage } from '../coach/firstMessage'
import { ChatComposer } from '../components/ChatComposer'
import { CoachSidebar, useReadyToDebrief } from '../components/CoachSidebar'
import { Icon } from '../components/Icon'
import { KIND_LABEL } from '../components/kinds'
import { WaterHeader } from '../components/pool/Water'
import { ProposalCard } from '../components/ProposalCard'
import { db } from '../db/db'
import { dayLong, formatDayMonth } from '../lib/dates'
import { href, navigate } from '../routes'

function greeting(hour = new Date().getHours()): string {
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

/**
 * S6: sessions waiting for a debrief, the coach's proposals waiting for an answer, then a message
 * box and the chats (beside it on the laptop, under it on the phone), niggles and the evidence.
 */
export function CoachScreen() {
  const pending = useLiveQuery(() => db.proposals.where('status').equals('pending').sortBy('createdAt'), [])
  const ready = useReadyToDebrief()
  const openNiggles = useLiveQuery(() => db.niggles.filter((n) => !n.endDate).count(), [])
  const [text, setText] = useState('')

  async function start() {
    const id = await newChat()
    queueFirstMessage(id, text.trim())
    navigate({ name: 'chat', conversationId: id })
  }

  return (
    <>
      <WaterHeader
        eyebrow={greeting()}
        title="Coach"
        lede="It suggests; you decide. Nothing in your plan changes until you accept it."
      />
      <div className="coach-layout coach-layout--home">
        <CoachSidebar />
        <section className="coach-home">
          {coachIsFake && <p className="banner">The fake coach is on: replies are canned and nothing is sent.</p>}

          {ready?.map((s) => (
            <section key={s.id} className="card debrief-card">
              <div className="card__head">
                <span className="kind">
                  <i className={`kind__dot kind__dot--${s.kind}`} aria-hidden="true" />
                  {KIND_LABEL[s.kind]} · {dayLong(s.date)} {formatDayMonth(s.date)}
                </span>
                <span className="chip chip--warn">Ready to Debrief</span>
              </div>
              <h2 className="card__title">{s.name ?? 'Session'}</h2>
              <p className="debrief-card__lede">
                Two or three questions about how it felt, then any changes it suggests for the rest of the week.
              </p>
              <a className="button button--primary" href={href({ name: 'debrief', sessionId: s.id })}>
                Start the Debrief
              </a>
            </section>
          ))}

          <h2 className="section-title">Waiting for You</h2>
          {!pending ? (
            <p className="muted">Loading…</p>
          ) : pending.length === 0 ? (
            <p className="muted coach-home__empty">Nothing waiting. Proposals from debriefs and chats appear here until you accept or reject them.</p>
          ) : (
            <div className="coach__proposals">
              {pending.map((p) => (
                <ProposalCard key={p.id} proposal={p} />
              ))}
            </div>
          )}

          <h2 className="section-title">Chats</h2>
          <ChatComposer
            value={text}
            onChange={setText}
            onSubmit={start}
            label="Message the Coach"
            placeholder="Message the coach"
            disabled={!navigator.onLine && !coachIsFake}
          />
        </section>

        <section className="coach-links">
          <div className="coach-links__tiles">
            <a className="card coach-tile" href={href({ name: 'niggles' })}>
              <span className="coach-tile__icon coach-tile__icon--warn">
                <Icon name="alert" size={20} />
              </span>
              <b>Niggles</b>
              <span>{openNiggles ? `${openNiggles} open` : 'None open'}</span>
            </a>
            <a className="card coach-tile" href={href({ name: 'evidence' })}>
              <span className="coach-tile__icon">
                <Icon name="list" size={20} />
              </span>
              <b>Evidence Library</b>
              <span>What each grade rests on</span>
            </a>
          </div>
          <p className="muted coach__foot">
            Change the provider, model and monthly cap in <a href={href({ name: 'settings' })}>Settings</a>.
          </p>
        </section>
      </div>
    </>
  )
}
