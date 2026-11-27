import { useState } from 'react'
import { addExercise, saveSet, setSkipped, substitute, type SessionKey } from '../db/logging'
import type { Exercise, SetLog } from '../db/types'
import { formatDayMonth } from '../lib/dates'
import { carryForwardNotes, hasValues, summariseSets } from '../lib/history'
import { formatRest, formatTarget } from '../lib/prescription'
import type { LoggerRow } from '../hooks/useGymLog'
import { ExercisePicker } from './ExercisePicker'
import { OverridePanel } from './OverridePanel'
import { SetRow } from './SetRow'

interface Props {
  sessionKey: SessionKey
  row: LoggerRow
  exercises: Exercise[]
}

export function ExerciseLogCard({ sessionKey, row, exercises }: Props) {
  const [extraSets, setExtraSets] = useState(0)
  const [picking, setPicking] = useState(false)
  const [editing, setEditing] = useState(false)
  const { exercise, target, log, last } = row
  const unit = exercise?.unit ?? 'kg'
  const skipped = log?.status === 'skipped'
  const notes = carryForwardNotes(last)

  const maxLogged = Math.max(0, ...row.sets.map((s) => s.setNo))
  const count = Math.max(target?.sets ?? 0, maxLogged, 1) + extraSets
  const setNos = Array.from({ length: count }, (_, i) => i + 1)
  const setAt = (n: number) => row.sets.find((s) => s.setNo === n)
  const nextEmpty = setNos.find((n) => !hasValuesOrNote(setAt(n)))

  const save = (setNo: number, changes: Partial<SetLog>) => saveSet(sessionKey, row.ref, setNo, changes)

  function asPlanned() {
    if (!nextEmpty) return
    const lastTime = last?.sets.find((s) => s.setNo === nextEmpty) ?? last?.sets.at(-1)
    const before = setAt(nextEmpty - 1)
    const changes: Partial<SetLog> = { rir: target?.targetRir }
    if (unit === 's') changes.value = target?.repMax
    else {
      changes.reps = target?.repMax
      changes.weight = before?.weight ?? lastTime?.weight
    }
    save(nextEmpty, changes)
  }

  function sameAsLast() {
    if (!nextEmpty || nextEmpty === 1) return
    const prev = setAt(nextEmpty - 1)
    if (!prev) return
    save(nextEmpty, { weight: prev.weight, reps: prev.reps, value: prev.value, rir: prev.rir })
  }

  async function pick(ex: Exercise) {
    setPicking(false)
    if ('logId' in row.ref && !row.item) return
    await substitute(sessionKey, row.ref, ex.id)
  }

  const rest = target && formatRest(target.restS)

  return (
    <li className={`card log-card${skipped ? ' log-card--skipped' : ''}`}>
      <div className="log-card__head">
        <h2 className="log-card__name">
          {exercise?.name ?? 'Unknown exercise'}
          {row.replaced && <span className="muted"> · instead of {row.replaced.name}</span>}
          {log?.status === 'added' && <span className="muted"> · added</span>}
        </h2>
        {target && (
          <p className="log-card__target">
            {formatTarget(target, unit)}
            {rest && ` · ${rest}`}
            {target.overridden && <span className="pill pill--small">this week</span>}
            {row.item && sessionKey.plannedSessionId && !editing && (
              <button className="link-button" onClick={() => setEditing(true)}>
                Edit
              </button>
            )}
          </p>
        )}
      </div>
      {editing && row.item && sessionKey.plannedSessionId && (
        <OverridePanel
          plannedSessionId={sessionKey.plannedSessionId}
          item={row.item}
          override={row.override}
          onClose={() => setEditing(false)}
        />
      )}
      {notes.map((n, i) => (
        <p key={i} className="carry-note">
          ↻ {n}
        </p>
      ))}
      {target?.notes && <p className="muted log-card__notes">{target.notes}</p>}
      <p className="muted log-card__last">
        {last ? `Last time (${formatDayMonth(last.session.date)}): ${summariseSets(last.sets, unit)}` : 'First time'}
      </p>

      {skipped ? (
        <p className="log-card__skipped">
          Skipped{' '}
          <button className="link-button" onClick={() => setSkipped(sessionKey, row.ref, false)}>
            Undo
          </button>
        </p>
      ) : (
        <>
          <div className="set-rows">
            {setNos.map((n) => (
              <SetRow
                key={n}
                unit={unit}
                setNo={n}
                set={setAt(n)}
                previous={last?.sets.find((s) => s.setNo === n)}
                onChange={(changes) => save(n, changes)}
              />
            ))}
          </div>
          <div className="button-row">
            {unit !== 'cm' && target && (
              <button className="small-button" disabled={!nextEmpty} onClick={asPlanned}>
                As planned
              </button>
            )}
            <button className="small-button" disabled={!nextEmpty || nextEmpty === 1} onClick={sameAsLast}>
              Same as last set
            </button>
            <button className="small-button" onClick={() => setExtraSets(extraSets + 1)}>
              + Set
            </button>
            {row.item && (
              <>
                <button className="small-button" onClick={() => setPicking(true)}>
                  Substitute
                </button>
                <button className="small-button" onClick={() => setSkipped(sessionKey, row.ref, true)}>
                  Skip
                </button>
              </>
            )}
          </div>
        </>
      )}
      {picking && (
        <ExercisePicker
          title={`Substitute for ${row.item ? (exercises.find((e) => e.id === row.item!.exerciseId)?.name ?? '') : ''}`}
          exercises={exercises}
          onPick={pick}
          onCancel={() => setPicking(false)}
        />
      )}
    </li>
  )
}

function hasValuesOrNote(set?: SetLog): boolean {
  return !!set && (hasValues(set) || !!set.note)
}

/** "+ Add exercise" for something that wasn't in the plan. */
export function AddExerciseButton({ sessionKey, exercises }: { sessionKey: SessionKey; exercises: Exercise[] }) {
  const [open, setOpen] = useState(false)
  if (!open)
    return (
      <button className="button" onClick={() => setOpen(true)}>
        + Add exercise
      </button>
    )
  return (
    <ExercisePicker
      title="Add exercise"
      exercises={exercises}
      onPick={async (ex) => {
        setOpen(false)
        await addExercise(sessionKey, ex.id)
      }}
      onCancel={() => setOpen(false)}
    />
  )
}
