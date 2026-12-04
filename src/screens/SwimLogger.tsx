import { useState } from 'react'
import { FinishPanel } from '../components/FinishPanel'
import { Icon } from '../components/Icon'
import { NumberInput, TextInput } from '../components/inputs'
import { LoggerHeader, type ProgressBead } from '../components/LoggerHeader'
import { MovePanel } from '../components/MovePanel'
import { SwimSetCard } from '../components/SwimSetCard'
import type { SessionKey } from '../db/logging'
import { addSwimSet, setSwimOverride } from '../db/swimLogging'
import type { SwimBlockType } from '../db/types'
import { useSwimLog } from '../hooks/useSwimLog'
import { BLOCK_LABEL, BLOCK_TYPES, blockLabel, formatSwimSet, STROKES } from '../lib/swimPlan'
import { returnSpot } from '../lib/calendarReturn'
import { shownStatus } from '../lib/status'
import { href, navigate } from '../routes'

const DURATION_CHIPS = [60, 75, 90, 105]

/** S4: the swim's blocks in order (SWIM-1), each logged the same way, after the swim in ≤ 90 s. */
export function SwimLogger({ sessionKey }: { sessionKey: SessionKey }) {
  const log = useSwimLog(sessionKey)
  if (log.loading) return <p className="muted">Loading…</p>

  const { template, planned, session, blocks, omitted, templateEmpty } = log
  const status = planned ? shownStatus(planned, session) : session?.finishedAt ? 'done' : 'in-progress'
  // A bead a block: the first not yet logged or skipped is the one in hand.
  const current = blocks.findIndex((b) => !b.log || b.log.status === 'open')
  const beads: ProgressBead[] = blocks.map((b, i) => ({
    key: b.key,
    state: b.log?.status === 'skipped' ? 'skipped' : i === current ? 'now' : b.log?.status === 'done' ? 'done' : 'open',
  }))
  const progress =
    current >= 0
      ? `Block ${current + 1} of ${blocks.length} · ${blockLabel(blocks[current].section)}`
      : blocks.length === 1
        ? 'Block in'
        : `All ${blocks.length} blocks in`

  return (
    <>
      <LoggerHeader
        date={sessionKey.date}
        slot={sessionKey.slot}
        kind="swim"
        title={template?.name ?? 'Swim Session'}
        status={status}
        beads={beads}
        progress={progress}
      />
    <section className="logger swim-logger">
      {planned && <MovePanel planned={planned} />}
      {planned && (
        <p className="swim-logger__print">
          <a className="link-button" href={href({ name: 'print', plannedSessionId: planned.id })}>
            Print Sheet
          </a>
        </p>
      )}

      {templateEmpty && (
        <p className="muted">
          No exercises planned.{' '}
          {template && (
            <a className="link-button" href={href({ name: 'template', templateId: template.id })}>
              Fill the Template
            </a>
          )}
        </p>
      )}
      <ol className="plain-list logger__list">
        {blocks.map((b, i) => (
          <SwimSetCard key={b.key} sessionKey={sessionKey} row={b} number={i + 1} />
        ))}
      </ol>
      {omitted.length > 0 && planned && (
        <p className="muted swim-logger__omitted">
          Not This Week:{' '}
          {omitted.map((s, i) => (
            <span key={s.id}>
              {i > 0 && ', '}
              {blockLabel(s.section)} {formatSwimSet(s)}{' '}
              <button className="link-button" onClick={() => setSwimOverride(planned.id, s.id, { omit: undefined })}>
                Restore
              </button>
            </span>
          ))}
        </p>
      )}
      <AddSwimBlock sessionKey={sessionKey} />
      <FinishPanel
        key={session?.finishedAt ? 'finished' : 'open'}
        sessionKey={{ ...sessionKey, kind: 'swim' }}
        session={session}
        guessDuration={false}
        durationChips={DURATION_CHIPS}
        onDone={() => navigate({ name: 'calendar', ...returnSpot(sessionKey.date) })}
      />
    </section>
    </>
  )
}

/** "Add an exercise" for something that wasn't planned: pick the type, then what was swum. */
function AddSwimBlock({ sessionKey }: { sessionKey: SessionKey }) {
  const [type, setType] = useState<SwimBlockType>()
  const [reps, setReps] = useState<number | undefined>(1)
  const [distanceM, setDistanceM] = useState<number | undefined>(50)
  const [stroke, setStroke] = useState('')
  const [description, setDescription] = useState<string>()

  async function add() {
    if (!type || !reps || !distanceM) return
    await addSwimSet({ ...sessionKey, kind: 'swim' }, { section: type, reps, distanceM, stroke, description: description ?? '' })
    setType(undefined)
  }

  return (
    <section className="add-block" aria-labelledby="add-swim-block">
      <p className="add-block__head">
        <Icon name="plus" size={16} />
        <strong id="add-swim-block">Add an Exercise</strong>
        <span className="muted">{type ? BLOCK_LABEL[type] : 'pick a type, then what you swam'}</span>
      </p>
      <div className="add-block__types" role="group" aria-label="Exercise type">
        {BLOCK_TYPES.map((t) => (
          <button
            key={t}
            className={`small-button${type === t ? ' small-button--on' : ''}`}
            aria-pressed={type === t}
            onClick={() => setType(type === t ? undefined : t)}
          >
            {BLOCK_LABEL[t]}
          </button>
        ))}
      </div>
      {type && (
        <>
          <div className="field-grid field-grid--3">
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
              Add Exercise
            </button>
            <button className="button" onClick={() => setType(undefined)}>
              Cancel
            </button>
          </div>
        </>
      )}
    </section>
  )
}
