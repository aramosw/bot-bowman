import { useState } from 'react'
import type { SessionKey } from '../db/logging'
import { removeSwimSet, saveSwimRep, saveSwimSet, setSwimStatus, SOURCE_OPTIONS } from '../db/swimLogging'
import type { SwimRep, SwimSetLog } from '../db/types'
import type { SwimSetRow } from '../hooks/useSwimLog'
import { formatDayMonth } from '../lib/dates'
import { summariseSwimSet } from '../lib/swimHistory'
import { formatSwimSet, SECTION_LABEL } from '../lib/swimPlan'
import { DEFAULT_TIME_SOURCE, formatSwimTime } from '../lib/swimTime'
import { NumberInput, TextInput, TimeInput } from './inputs'
import { SwimOverridePanel } from './SwimOverridePanel'

const RPE = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]

/** A speed or main set (or an added one): summary or per-rep times, set RPE, source (SWIM-2/3/5/6). */
export function SwimSetCard({ sessionKey, row }: { sessionKey: SessionKey; row: SwimSetRow }) {
  const { set, log, reps, last } = row
  const [noteOpen, setNoteOpen] = useState(!!log?.note)
  const [editing, setEditing] = useState(false)
  const [extraReps, setExtraReps] = useState(0)

  const mode = log?.detailLevel ?? 'summary'
  const skipped = log?.status === 'skipped'
  const source = log?.source ?? DEFAULT_TIME_SOURCE
  const save = (changes: Partial<SwimSetLog>) => saveSwimSet(sessionKey, row.ref, changes)
  const label = SECTION_LABEL[row.section]
  const heading = set ? formatSwimSet(set) : log?.description

  return (
    <li className={`card swim-card swim-card--${row.section}${skipped ? ' swim-card--skipped' : ''}`}>
      <div className="swim-card__head">
        <h2 className="swim-card__title">
          {label}
          {!set && <span className="muted"> · {log?.templateSwimSetId ? 'not planned this week' : 'added'}</span>}
        </h2>
        {set?.overridden && <span className="pill pill--small">this week</span>}
      </div>
      <p className="swim-card__plan">
        <strong>{heading}</strong>
        {set?.description && <span className="muted"> · {set.description}</span>}
        {set && sessionKey.plannedSessionId && !editing && (
          <button className="link-button" onClick={() => setEditing(true)}>
            Edit
          </button>
        )}
      </p>
      {editing && set && row.templateSet && sessionKey.plannedSessionId && (
        <SwimOverridePanel
          plannedSessionId={sessionKey.plannedSessionId}
          set={row.templateSet}
          override={row.override}
          onClose={() => setEditing(false)}
        />
      )}
      {last && (
        <p className="muted swim-card__last">
          Last time ({formatDayMonth(last.session.date)}): {summariseSwimSet(last.log, last.reps)}
        </p>
      )}

      {skipped ? (
        <p className="log-card__skipped">
          Skipped{' '}
          <button className="link-button" onClick={() => setSwimStatus(sessionKey, row.ref, 'done')}>
            Undo
          </button>
        </p>
      ) : (
        <>
          <div className="segmented" role="group" aria-label={`${label} entry mode`}>
            {(
              [
                ['summary', 'Summary'],
                ['per_rep', 'Per rep'],
                ['as_planned', 'As planned'],
              ] as const
            ).map(([value, text]) => (
              <button
                key={value}
                className={`segmented__button${mode === value ? ' segmented__button--on' : ''}`}
                aria-pressed={mode === value}
                onClick={() =>
                  // Tapping "As planned" again takes the set back to not done.
                  value === 'as_planned' && mode === 'as_planned'
                    ? save({ detailLevel: 'summary', status: 'open' })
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
          {mode === 'as_planned' && <p className="muted swim-card__note">Done as planned, no times.</p>}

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
        </>
      )}

      <div className="swim-card__footer">
        {!skipped && mode !== 'as_planned' && (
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
            ✎
          </button>
          {!skipped && (
            <button className="small-button" onClick={() => setSwimStatus(sessionKey, row.ref, 'skipped')}>
              Skip
            </button>
          )}
          {!row.set && log && !log.templateSwimSetId && (
            <button
              className="small-button"
              onClick={() => window.confirm('Remove this added set?') && removeSwimSet(sessionKey, log.id)}
            >
              Remove
            </button>
          )}
        </div>
      </div>
      {noteOpen && (
        <TextInput label={`${label} note`} placeholder="Note" value={log?.note} onChange={(note) => save({ note })} />
      )}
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
        <span>SC first</span>
        <NumberInput label={`${label} stroke count first rep`} placeholder="SC" value={log?.scFirst} onChange={(scFirst) => save({ scFirst })} />
      </label>
      <label className="field">
        <span>SC last</span>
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
        <span>Time</span>
        <span>SC</span>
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
        + Rep
      </button>
    </div>
  )
}
