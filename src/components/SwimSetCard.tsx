import { useState } from 'react'
import { confirmAction } from '../lib/confirm'
import { sectionLogIdFor, type SessionKey } from '../db/logging'
import { removeSwimSet, saveSwimRep, saveSwimSet, setSwimStatus, SOURCE_OPTIONS } from '../db/swimLogging'
import type { SwimDetailLevel, SwimRep, SwimSetLog } from '../db/types'
import type { SwimSetRow } from '../hooks/useSwimLog'
import { formatDayMonth } from '../lib/dates'
import { summariseSwimSet } from '../lib/swimHistory'
import { blockLabel, formatSwimSet, formatVolume, isTimedBlock } from '../lib/swimPlan'
import { DEFAULT_TIME_SOURCE, formatSwimTime } from '../lib/swimTime'
import { Icon } from './Icon'
import { NumberInput, TextInput, TimeInput } from './inputs'
import { StatusMark } from './StatusMark'
import { SwimOverridePanel } from './SwimOverridePanel'

const RPE = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]

const MODES: Array<[SwimDetailLevel, string]> = [
  ['as_planned', 'As Planned'],
  ['per_rep', 'Per Rep'],
  ['summary', 'Summary'],
]

/**
 * One swim block, whatever its type: one tap "as planned" (SWIM-4), or summary or per-rep times,
 * set RPE and the timing source (SWIM-2/3/5/6).
 */
export function SwimSetCard({ sessionKey, row, number }: { sessionKey: SessionKey; row: SwimSetRow; number?: number }) {
  const { set, log, reps, last } = row
  const [noteOpen, setNoteOpen] = useState(!!log?.note)
  const [editing, setEditing] = useState(false)
  const [extraReps, setExtraReps] = useState(0)

  const timed = isTimedBlock(row.section)
  const done = log?.status === 'done'
  const skipped = log?.status === 'skipped'
  // Timed blocks open on Summary so times can go straight in; the rest wait for one tap.
  const mode: SwimDetailLevel | undefined = log ? log.detailLevel : timed ? 'summary' : undefined
  const isOn = (m: SwimDetailLevel) => mode === m && (m !== 'as_planned' || done)
  const source = log?.source ?? DEFAULT_TIME_SOURCE
  const save = (changes: Partial<SwimSetLog>) => saveSwimSet(sessionKey, row.ref, changes)
  const label = blockLabel(row.section)
  const showsTimes = !skipped && (mode === 'summary' || mode === 'per_rep')

  return (
    <li className={`card swim-card${done ? ' swim-card--done' : ''}${skipped ? ' swim-card--skipped' : ''}`}>
      <div className="swim-card__head">
        <p className="swim-card__kicker">{[number !== undefined ? `Block ${number}` : undefined, label].filter(Boolean).join(' · ')}</p>
        {set?.overridden && <span className="chip chip--warn">This Week</span>}
        {!set && <span className="chip">{log?.templateSwimSetId ? 'Not Planned This Week' : 'Added'}</span>}
        <span className="swim-card__state">
          {skipped ? <StatusMark status="skipped" /> : done ? <StatusMark status="done" /> : null}
        </span>
      </div>

      <div className="swim-card__plan">
        <h2 className="swim-card__volume">{set ? formatVolume(set) : log?.description}</h2>
        {set && (
          <p className="muted swim-card__meta">
            {[formatSwimSet(set).split(' · ').slice(1).join(' · '), set.description].filter(Boolean).join(' · ')}
            {sessionKey.plannedSessionId && !editing && (
              <button className="link-button swim-card__edit" onClick={() => setEditing(true)}>
                Edit This Week
              </button>
            )}
          </p>
        )}
      </div>
      {editing && set && row.templateSet && sessionKey.plannedSessionId && (
        <SwimOverridePanel
          plannedSessionId={sessionKey.plannedSessionId}
          set={row.templateSet}
          override={row.override}
          onClose={() => setEditing(false)}
        />
      )}
      {last && (
        <dl className="log-card__facts">
          <dt>Last Time</dt>
          <dd>
            {summariseSwimSet(last.log, last.reps)} · {formatDayMonth(last.session.date)}
          </dd>
        </dl>
      )}

      {skipped ? (
        <p className="swim-card__skipped">
          <button className="link-button" onClick={() => setSwimStatus(sessionKey, row.ref, 'done')}>
            Undo Skip
          </button>
        </p>
      ) : (
        <>
          <div className="segmented" role="group" aria-label={`${label} entry mode`}>
            {MODES.map(([value, text]) => (
              <button
                key={value}
                className={`segmented__button${isOn(value) ? ' segmented__button--on' : ''}`}
                aria-pressed={isOn(value)}
                onClick={() =>
                  // Tapping "As planned" again takes the block back to not done.
                  value === 'as_planned' && isOn('as_planned')
                    ? save({ detailLevel: timed ? 'summary' : 'as_planned', status: 'open' })
                    : save({ detailLevel: value, status: 'done' })
                }
              >
                {text}
              </button>
            ))}
          </div>

          {mode === 'summary' && <SummaryFields label={label} log={log} save={save} />}
          {mode === 'per_rep' && (
            <RepRows
              label={label}
              count={Math.max(set?.reps ?? log?.reps ?? 1, ...reps.map((r) => r.repNo)) + extraReps}
              reps={reps}
              save={(repNo, changes) => saveSwimRep(sessionKey, row.ref, repNo, changes)}
              onAdd={() => setExtraReps(extraReps + 1)}
            />
          )}

          {showsTimes && (
            <div className="field">
              <span>Set RPE</span>
              <div className="rpe rpe--big" role="group" aria-label={`${label} set RPE`}>
                {RPE.map((n) => (
                  <button
                    key={n}
                    className={`rpe__button${log?.setRpe === n ? ' rpe__button--on' : ''}`}
                    aria-pressed={log?.setRpe === n}
                    onClick={() => save({ setRpe: log?.setRpe === n ? undefined : n })}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      <div className="swim-card__footer">
        {showsTimes && (
          <div className="segmented segmented--small" role="group" aria-label={`${label} time source`}>
            {SOURCE_OPTIONS.map((o) => (
              <button
                key={o.source}
                className={`segmented__button${source === o.source ? ' segmented__button--on' : ''}`}
                aria-pressed={source === o.source}
                onClick={() => save({ source: o.source })}
              >
                {o.label}
              </button>
            ))}
          </div>
        )}
        <div className="swim-card__footer-actions">
          <button
            className={`small-button${log?.note ? ' small-button--on' : ''}`}
            aria-label={`${label} note`}
            aria-expanded={noteOpen}
            onClick={() => setNoteOpen(!noteOpen)}
          >
            <Icon name="pencil" size={16} />
          </button>
          {!skipped && (
            <button className="small-button" onClick={() => setSwimStatus(sessionKey, row.ref, 'skipped')}>
              Skip
            </button>
          )}
          {!row.set && log && !log.templateSwimSetId && log.id !== sectionLogIdFor(log.sessionId, log.section) && (
            <button
              className="small-button"
              onClick={async () => {
                if (await confirmAction('Remove this added exercise?', { confirmLabel: 'Remove', danger: true })) {
                  await removeSwimSet(sessionKey, log.id)
                }
              }}
            >
              Remove
            </button>
          )}
        </div>
      </div>
      {noteOpen && <TextInput label={`${label} note`} placeholder="Note" value={log?.note} onChange={(note) => save({ note })} />}
    </li>
  )
}

function SummaryFields({
  label,
  log,
  save,
}: {
  label: string
  log?: SwimSetLog
  save: (changes: Partial<SwimSetLog>) => void
}) {
  return (
    <div className="swim-summary">
      <label className="field">
        <span>First</span>
        <TimeInput label={`${label} first rep time`} placeholder="s" value={log?.firstS} onChange={(firstS) => save({ firstS })} />
      </label>
      <label className="field">
        <span>Last</span>
        <TimeInput label={`${label} last rep time`} placeholder="s" value={log?.lastS} onChange={(lastS) => save({ lastS })} />
      </label>
      <label className="field">
        <span>SC First</span>
        <NumberInput label={`${label} stroke count first rep`} placeholder="SC" value={log?.scFirst} onChange={(scFirst) => save({ scFirst })} />
      </label>
      <label className="field">
        <span>SC Last</span>
        <NumberInput label={`${label} stroke count last rep`} placeholder="SC" value={log?.scLast} onChange={(scLast) => save({ scLast })} />
      </label>
      <label className="field">
        <span>Fastest</span>
        <TimeInput label={`${label} fastest time`} placeholder="s" value={log?.minS} onChange={(minS) => save({ minS })} />
      </label>
      <label className="field">
        <span>Slowest</span>
        <TimeInput label={`${label} slowest time`} placeholder="s" value={log?.maxS} onChange={(maxS) => save({ maxS })} />
      </label>
    </div>
  )
}

function RepRows({
  label,
  count,
  reps,
  save,
  onAdd,
}: {
  label: string
  count: number
  reps: SwimRep[]
  save: (repNo: number, changes: Partial<Pick<SwimRep, 'timeS' | 'strokeCount'>>) => void
  onAdd: () => void
}) {
  const at = (n: number) => reps.find((r) => r.repNo === n)
  return (
    <div className="rep-rows">
      <div className="rep-row rep-row--head" aria-hidden="true">
        <span />
        <span className="label">Time (s)</span>
        <span className="label">Strokes</span>
        <span />
      </div>
      {Array.from({ length: count }, (_, i) => i + 1).map((n) => {
        const rep = at(n)
        const prev = at(n - 1)
        return (
          <div key={n} className="rep-row">
            <span className="rep-row__no">{n}</span>
            <TimeInput
              label={`${label} rep ${n} time`}
              placeholder={prev?.timeS !== undefined ? formatSwimTime(prev.timeS) : 's'}
              value={rep?.timeS}
              onChange={(timeS) => save(n, { timeS })}
            />
            <NumberInput label={`${label} rep ${n} stroke count`} placeholder="SC" value={rep?.strokeCount} onChange={(strokeCount) => save(n, { strokeCount })} />
            {n === 1 ? (
              <span />
            ) : (
              <button
                className="small-button rep-row__copy"
                aria-label={`Rep ${n} same as rep ${n - 1}`}
                disabled={!prev || (prev.timeS === undefined && prev.strokeCount === undefined)}
                onClick={() => prev && save(n, { timeS: prev.timeS, strokeCount: prev.strokeCount })}
              >
                = prev
              </button>
            )}
          </div>
        )
      })}
      <button className="small-button" onClick={onAdd}>
        <Icon name="plus" size={14} /> Rep
      </button>
    </div>
  )
}
