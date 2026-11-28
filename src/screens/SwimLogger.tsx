import { useState } from 'react'
import { FinishPanel } from '../components/FinishPanel'
import { MovePanel } from '../components/MovePanel'
import { NumberInput, TextInput } from '../components/inputs'
import { SwimSectionCard } from '../components/SwimSectionCard'
import { SwimSetCard } from '../components/SwimSetCard'
import type { SessionKey } from '../db/logging'
import { addSwimSet, setSwimOverride } from '../db/swimLogging'
import type { SwimSection } from '../db/types'
import { useSwimLog } from '../hooks/useSwimLog'
import { dayShort, formatDayMonth } from '../lib/dates'
import { formatSwimSet, SECTION_LABEL, SECTIONS, STROKES } from '../lib/swimPlan'
import { href, navigate } from '../routes'

const DURATION_CHIPS = [60, 75, 90, 105]

/** S4: planned sets by section (SWIM-1), logged after the swim in ≤ 90 s. */
export function SwimLogger({ sessionKey }: { sessionKey: SessionKey }) {
  const log = useSwimLog(sessionKey)
  if (log.loading) return <p className="muted">Loading…</p>

  const { template, planned, session, blocks, omitted, templateEmpty } = log
  const status = planned?.status ?? (session?.finishedAt ? 'done' : 'planned')

  return (
    <section className="logger swim-logger">
      <a className="link-button" href={href({ name: 'home' })}>
        ‹ Week
      </a>
      <div className="logger__head">
        <div>
          <h1 className="screen-title">{template?.name ?? 'Swim session'}</h1>
          <p className="muted">
            {dayShort(sessionKey.date)} {formatDayMonth(sessionKey.date)} · {sessionKey.slot.toUpperCase()}
          </p>
        </div>
        <span className={`status-chip status-chip--${status}`}>{status}</span>
      </div>
      {planned && <MovePanel planned={planned} />}

      {templateEmpty && (
        <p className="muted">
          No sets planned.{' '}
          {template && (
            <a className="link-button" href={href({ name: 'template', templateId: template.id })}>
              Fill the template
            </a>
          )}
        </p>
      )}
      <ol className="plain-list">
        {blocks.map((b) =>
          b.type === 'section' ? (
            <SwimSectionCard key={b.row.section} sessionKey={sessionKey} row={b.row} />
          ) : (
            <SwimSetCard key={b.row.key} sessionKey={sessionKey} row={b.row} />
          ),
        )}
      </ol>
      {omitted.length > 0 && planned && (
        <p className="muted swim-logger__omitted">
          Not this week:{' '}
          {omitted.map((s, i) => (
            <span key={s.id}>
              {i > 0 && ', '}
              {SECTION_LABEL[s.section]} {formatSwimSet(s)}{' '}
              <button className="link-button" onClick={() => setSwimOverride(planned.id, s.id, { omit: undefined })}>
                restore
              </button>
            </span>
          ))}
        </p>
      )}
      <AddSwimSet sessionKey={sessionKey} />
      <FinishPanel
        key={session?.finishedAt ? 'finished' : 'open'}
        sessionKey={{ ...sessionKey, kind: 'swim' }}
        session={session}
        guessDuration={false}
        durationChips={DURATION_CHIPS}
        onDone={() => navigate({ name: 'home' })}
      />
    </section>
  )
}

/** "+ Add a set" for something that wasn't planned. */
function AddSwimSet({ sessionKey }: { sessionKey: SessionKey }) {
  const [open, setOpen] = useState(false)
  const [section, setSection] = useState<SwimSection>('aerobic')
  const [reps, setReps] = useState<number | undefined>(1)
  const [distanceM, setDistanceM] = useState<number | undefined>(50)
  const [stroke, setStroke] = useState('')
  const [description, setDescription] = useState<string>()

  if (!open)
    return (
      <button className="button" onClick={() => setOpen(true)}>
        + Add a set
      </button>
    )

  async function add() {
    if (!reps || !distanceM) return
    await addSwimSet({ ...sessionKey, kind: 'swim' }, { section, reps, distanceM, stroke, description: description ?? '' })
    setOpen(false)
  }

  return (
    <div className="card swim-add">
      <h2 className="swim-card__title">Add a set</h2>
      <div className="field-grid field-grid--4">
        <label className="field">
          <span>Section</span>
          <select className="input" value={section} onChange={(e) => setSection(e.target.value as SwimSection)}>
            {SECTIONS.map((s) => (
              <option key={s} value={s}>
                {SECTION_LABEL[s]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Reps</span>
          <NumberInput label="Reps" value={reps} onChange={setReps} />
        </label>
        <label className="field">
          <span>Distance (m)</span>
          <NumberInput label="Distance in metres" value={distanceM} onChange={setDistanceM} />
        </label>
        <label className="field">
          <span>Stroke</span>
          <select className="input" value={stroke} onChange={(e) => setStroke(e.target.value)}>
            <option value="">–</option>
            {STROKES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
      </div>
      <TextInput label="Description" placeholder="Description (optional)" value={description} onChange={setDescription} />
      <div className="button-row">
        <button className="button button--primary" disabled={!reps || !distanceM} onClick={add}>
          Add
        </button>
        <button className="button" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </div>
  )
}
