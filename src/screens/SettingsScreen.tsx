import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { AccountPanel } from '../components/AccountPanel'
import { CoachSettings } from '../components/CoachSettings'
import { FatigueAdviceSettings } from '../components/FatigueAdviceSettings'
import { ThresholdSettings } from '../components/ThresholdSettings'
import { TextInput } from '../components/inputs'
import { db } from '../db/db'
import { patch } from '../db/repo'
import type { ExerciseUnit } from '../db/types'
import type { AuthState } from '../hooks/useAuth'
import { sortByName } from '../lib/exercises'
import { UNIT_LABEL } from '../lib/units'
import { href } from '../routes'

const UNITS = Object.keys(UNIT_LABEL) as ExerciseUnit[]

/** S9 (part): account and sync, fatigue thresholds, and the exercise catalogue. Exercises are created from the template editor, logger or import. */
export function SettingsScreen({ auth }: { auth: AuthState }) {
  const exercises = useLiveQuery(() => db.exercises.toArray(), [])
  // Alphabetical, re-sorted only when exercises are added, so a row being renamed stays put.
  const membership = exercises?.map((e) => e.id).sort().join('|')
  const order = useMemo(() => (exercises ? sortByName(exercises).map((e) => e.id) : []), [membership]) // eslint-disable-line react-hooks/exhaustive-deps -- re-sort only when membership changes
  if (!exercises) return <p className="muted">Loading…</p>
  const byId = new Map(exercises.map((e) => [e.id, e]))
  const sorted = order.flatMap((id) => byId.get(id) ?? [])

  return (
    <section className="settings">
      <h1 className="screen-title">Settings</h1>
      <p className="muted">
        New here, or not sure what a screen does? <a href={href({ name: 'guide' })}>Read the guide</a>.
      </p>
      <h2 className="section-title">Account and Sync</h2>
      <div className="card">
        <AccountPanel auth={auth} />
      </div>
      <h2 className="section-title">Coach</h2>
      <CoachSettings auth={auth} />
      <h2 className="section-title">Fatigue Thresholds</h2>
      <ThresholdSettings />
      <h2 className="section-title">Niggle Advice and Stroke Count</h2>
      <FatigueAdviceSettings />
      <h2 className="section-title">Exercises</h2>
      <p className="muted">Fatigue-marker jumps feed the Jump Drop signal; main lifts feed the Gym Harder signal.</p>
      {exercises.length === 0 ? (
        <p className="muted">No exercises yet. Add them while filling a template on the Plan tab.</p>
      ) : (
        <ul className="plain-list">
          {sorted.map((e) => (
            <li key={e.id} className="card exercise-row">
              <TextInput
                label={`${e.name} name`}
                value={e.name}
                onChange={(name) => name?.trim() && patch('exercises', e.id, { name: name.trim() })}
              />
              <select
                className="input"
                aria-label={`${e.name} measured as`}
                value={e.unit}
                onChange={(ev) => patch('exercises', e.id, { unit: ev.target.value as ExerciseUnit })}
              >
                {UNITS.map((u) => (
                  <option key={u} value={u}>
                    {UNIT_LABEL[u]}
                  </option>
                ))}
              </select>
              <label className="check">
                <input
                  type="checkbox"
                  checked={!!e.fatigueMarker}
                  onChange={(ev) => patch('exercises', e.id, { fatigueMarker: ev.target.checked })}
                />
                Fatigue-Marker Jump
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={!!e.mainLift}
                  onChange={(ev) => patch('exercises', e.id, { mainLift: ev.target.checked })}
                />
                Main Lift
              </label>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
