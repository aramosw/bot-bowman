import { useState } from 'react'
import { FinishPanel } from '../components/FinishPanel'
import { Icon } from '../components/Icon'
import { SLOT_TIME } from '../components/kinds'
import { NumberInput, TextInput } from '../components/inputs'
import { MovePanel } from '../components/MovePanel'
import { StatusMark } from '../components/StatusMark'
import { SwimSetCard } from '../components/SwimSetCard'
import type { SessionKey } from '../db/logging'
import { addSwimSet, setSwimOverride } from '../db/swimLogging'
import type { SwimBlockType } from '../db/types'
import { useSwimLog } from '../hooks/useSwimLog'
import { dayShort, formatDayMonth } from '../lib/dates'
import { BLOCK_LABEL, BLOCK_TYPES, blockLabel, formatSwimSet, STROKES } from '../lib/swimPlan'
import { href, navigate } from '../routes'

const DURATION_CHIPS = [60, 75, 90, 105]

/** S4: the swim's blocks in order (SWIM-1), each logged the same way, after the swim in ≤ 90 s. */
export function SwimLogger({ sessionKey }: { sessionKey: SessionKey }) {
  const log = useSwimLog(sessionKey)
  if (log.loading) return <p className="muted">Loading…</p>

  const { template, planned, session, blocks, omitted, templateEmpty } = log
  const status = planned?.status ?? (session?.finishedAt ? 'done' : 'planned')
  const plannedBlocks = blocks.filter((b) => b.set)

  return (
    <section className="logger logger--wide swim-logger">
      <a className="back-link label" href={href({ name: 'calendar', view: 'day', date: sessionKey.date })}>
        <Icon name="chevronLeft" size={16} />
        {dayShort(sessionKey.date)} {formatDayMonth(sessionKey.date)}
      </a>
      <header className="logger__head">
        <p className="label logger__kicker">
          {sessionKey.slot.toUpperCase()} · {SLOT_TIME[sessionKey.slot]} · Swim
          <StatusMark status={status} />
        </p>
        <h1 className="screen-title">{template?.name ?? 'Swim session'}</h1>
        {plannedBlocks.length > 0 && (
          <div className="logger__progress" style={{ gridTemplateColumns: `repeat(${plannedBlocks.length}, minmax(0, 1fr))` }} aria-hidden="true">
            {plannedBlocks.map((b) => (
              <i key={b.key} className={`progress-bar progress-bar--swim progress-bar--${b.log?.status ?? 'open'}`} />
            ))}
          </div>
        )}
      </header>
      {planned && <MovePanel planned={planned} />}

      <div className="logger__layout">
        <div className="logger__main">
          {templateEmpty && (
            <p className="muted">
              No blocks planned.{' '}
              {template && (
                <a className="link-button" href={href({ name: 'template', templateId: template.id })}>
                  Fill the template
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
              Not this week:{' '}
              {omitted.map((s, i) => (
                <span key={s.id}>
                  {i > 0 && ', '}
                  {blockLabel(s.section)} {formatSwimSet(s)}{' '}
                  <button className="link-button" onClick={() => setSwimOverride(planned.id, s.id, { omit: undefined })}>
                    restore
                  </button>
                </span>
              ))}
            </p>
          )}
          <AddSwimBlock sessionKey={sessionKey} />
        </div>
        <aside className="logger__side">
          <FinishPanel
            key={session?.finishedAt ? 'finished' : 'open'}
            sessionKey={{ ...sessionKey, kind: 'swim' }}
            session={session}
            guessDuration={false}
            durationChips={DURATION_CHIPS}
            onDone={() => navigate({ name: 'calendar', view: 'day', date: sessionKey.date })}
          />
        </aside>
      </div>
    </section>
  )
}

/** "Add a block" for something that wasn't planned: pick the type, then what was swum. */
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
        <strong id="add-swim-block">Add a block</strong>
        <span className="muted">{type ? BLOCK_LABEL[type] : 'pick a type, then what you swam'}</span>
      </p>
      <div className="add-block__types" role="group" aria-label="Block type">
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
              Add block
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
