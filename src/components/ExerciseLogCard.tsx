import { useState, type CSSProperties } from 'react'
import { addExercise, saveSet, setSkipped, substitute, type SessionKey } from '../db/logging'
import type { Exercise, SetLog } from '../db/types'
import { formatDayMonth } from '../lib/dates'
import { carryForwardNotes, hasValues, summariseSets } from '../lib/history'
import { formatRest, formatTarget } from '../lib/prescription'
import type { LoggerRow } from '../hooks/useGymLog'
import { ExercisePicker } from './ExercisePicker'
import { Icon } from './Icon'
import { OverridePanel } from './OverridePanel'
import { SetRow } from './SetRow'
import { StatusMark } from './StatusMark'

interface Props {
  sessionKey: SessionKey
  row: LoggerRow
  exercises: Exercise[]
  /** Position in the session. */
  number?: number
  /** Folded to a line: the name and the target (or what was done). */
  folded?: boolean
  /** Every set planned has something in it. */
  done?: boolean
  onToggle?: () => void
}

const HEADINGS: Partial<Record<Exercise['unit'], string[]>> = {
  kg: ['kg', 'Reps', 'RIR'],
  bw: ['+ kg', 'Reps', 'RIR'],
  s: ['Seconds', 'RIR'],
}

export function ExerciseLogCard({ sessionKey, row, exercises, number, folded, done, onToggle }: Props) {
  const [extraSets, setExtraSets] = useState(0)
  const [picking, setPicking] = useState(false)
  const [editing, setEditing] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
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
      changes.weight = before?.weight ?? target?.weightKg ?? lastTime?.weight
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
  const kindLabel = exercise?.unit === 'cm' ? 'Jump' : exercise?.mainLift ? 'Main Lift' : undefined
  const headings = HEADINGS[unit]
  const name = exercise?.name ?? 'Unknown Exercise'
  const canEdit = !!row.item && !!sessionKey.plannedSessionId
  const meta = [
    number !== undefined ? `Exercise ${number}` : undefined,
    kindLabel,
    row.replaced ? `Instead of ${row.replaced.name}` : undefined,
    log?.status === 'added' ? 'Added' : undefined,
  ].filter(Boolean)

  if (folded) {
    const line = skipped
      ? 'Skipped'
      : done
        ? summariseSets(row.sets, unit)
        : [target && formatTarget(target, unit), last && `last time ${summariseSets(last.sets, unit)}`].filter(Boolean).join(' · ')
    return (
      <li>
        <button className="card log-fold" aria-expanded={false} onClick={onToggle}>
          <i className={`float float--gym${skipped ? ' float--skipped' : done ? ' float--done' : ''}`} aria-hidden="true" />
          <span className="log-fold__text">
            <b>{name}</b>
            {line && <span>{line}</span>}
          </span>
          <Icon name="chevronDown" size={18} />
        </button>
      </li>
    )
  }

  return (
    <li className={`card log-card${skipped ? ' log-card--skipped' : ''}`}>
      <div className="log-card__head">
        <div className="log-card__title">
          {meta.length > 0 && <p className="log-card__meta">{meta.join(' · ')}</p>}
          <h2 className="log-card__name">{name}</h2>
        </div>
        {skipped && <StatusMark status="skipped" />}
        {row.item && (
          <button
            className={`log-card__icon${menuOpen ? ' log-card__icon--on' : ''}`}
            aria-label={`More for ${name}`}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(!menuOpen)}
          >
            <Icon name="more" size={20} />
          </button>
        )}
        {onToggle && (
          <button className="log-card__icon log-card__fold" aria-label={`Fold ${name}`} aria-expanded={true} onClick={onToggle}>
            <Icon name="chevronDown" size={18} />
          </button>
        )}
      </div>
      {menuOpen && row.item && (
        <div className="log-card__menu">
          {canEdit && !editing && (
            <button
              className="small-button"
              onClick={() => {
                setEditing(true)
                setMenuOpen(false)
              }}
            >
              Edit This Week
            </button>
          )}
          <button
            className="small-button"
            onClick={() => {
              setPicking(true)
              setMenuOpen(false)
            }}
          >
            Substitute
          </button>
          {!skipped && (
            <button
              className="small-button"
              onClick={() => {
                setSkipped(sessionKey, row.ref, true)
                setMenuOpen(false)
              }}
            >
              Skip
            </button>
          )}
        </div>
      )}
      {editing && row.item && sessionKey.plannedSessionId && (
        <OverridePanel
          plannedSessionId={sessionKey.plannedSessionId}
          item={row.item}
          override={row.override}
          onClose={() => setEditing(false)}
        />
      )}
      <dl className="log-card__facts">
        {target && (
          <>
            <dt>Target</dt>
            <dd>
              {formatTarget(target, unit)}
              {rest && <span className="log-card__rest"> · {rest}</span>}
              {target.overridden && <span className="chip chip--warn">This Week</span>}
            </dd>
          </>
        )}
        <dt>Last Time</dt>
        <dd>{last ? `${summariseSets(last.sets, unit)} · ${formatDayMonth(last.session.date)}` : 'First time'}</dd>
      </dl>
      {target?.notes && <p className="muted log-card__notes">{target.notes}</p>}
      {notes.map((n, i) => (
        <p key={i} className="carry-note">
          <b>From Last Time · </b>
          {n}
        </p>
      ))}

      {skipped ? (
        <p className="log-card__skipped">
          <button className="link-button" onClick={() => setSkipped(sessionKey, row.ref, false)}>
            Undo Skip
          </button>
        </p>
      ) : (
        <>
          <div className="set-rows">
            {headings && (
              <div className="set-row__main set-row__main--head" style={{ '--fields': headings.length } as CSSProperties} aria-hidden="true">
                <span>Set</span>
                {headings.map((h) => (
                  <span key={h}>{h}</span>
                ))}
                <span />
              </div>
            )}
            {setNos.map((n) => (
              <SetRow
                key={n}
                unit={unit}
                setNo={n}
                set={setAt(n)}
                state={hasValuesOrNote(setAt(n)) ? 'done' : n === nextEmpty ? 'now' : 'next'}
                previous={last?.sets.find((s) => s.setNo === n)}
                onChange={(changes) => save(n, changes)}
              />
            ))}
          </div>
          <div className="log-card__actions">
            {unit !== 'cm' && target && (
              <button className="button" disabled={!nextEmpty} onClick={asPlanned}>
                As Planned
              </button>
            )}
            <button className="button" disabled={!nextEmpty || nextEmpty === 1} onClick={sameAsLast}>
              Same as Last Set
            </button>
            <button className="button" onClick={() => setExtraSets(extraSets + 1)}>
              Add a Set
            </button>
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
        <Icon name="plus" size={16} />
        Add Exercise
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
