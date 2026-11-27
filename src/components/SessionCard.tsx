import type { PlannedSession, SessionTemplate } from '../db/types'

const SLOT_LABEL = { am: 'AM · 08:00', pm: 'PM · 14:00' } as const

const KIND_LABEL = { gym: 'Gym', swim: 'Swim', test: 'Test', mobility: 'Mobility' } as const

const PLACEHOLDER = {
  gym: 'Exercises not set yet',
  swim: 'Sets not set yet',
  test: 'Protocol in the training plan',
  mobility: 'Routine not set yet',
} as const

interface Props {
  session: PlannedSession
  template?: SessionTemplate
}

export function SessionCard({ session, template }: Props) {
  const kind = template?.kind ?? 'gym'
  return (
    <article className={`session-card session-card--${kind}`}>
      <div className="session-card__top">
        <span className="session-card__slot">{SLOT_LABEL[session.slot]}</span>
        <span className={`status-chip status-chip--${session.status}`}>{session.status}</span>
      </div>
      <h3 className="session-card__name">{template?.name ?? 'Unknown session'}</h3>
      <p className="session-card__meta">
        <span className={`kind-tag kind-tag--${kind}`}>{KIND_LABEL[kind]}</span>
        <span className="muted">{PLACEHOLDER[kind]}</span>
      </p>
    </article>
  )
}
