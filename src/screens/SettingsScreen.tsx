import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { AccountPanel } from '../components/AccountPanel'
import { CoachSettings } from '../components/CoachSettings'
import { FatigueAdviceSettings } from '../components/FatigueAdviceSettings'
import { ThresholdSettings } from '../components/ThresholdSettings'
import { TextInput } from '../components/inputs'
import { WaterHeader } from '../components/pool/Water'
import { db } from '../db/db'
import { patch } from '../db/repo'
import type { ExerciseUnit } from '../db/types'
import type { AuthState } from '../hooks/useAuth'
import { sortByName } from '../lib/exercises'
import { heldPalette, holdPalette, type Palette } from '../lib/palette'
import { UNIT_LABEL } from '../lib/units'
import { href } from '../routes'

const UNITS = Object.keys(UNIT_LABEL) as ExerciseUnit[]

const PALETTES: Array<{ id: Palette | null; name: string; hint: string }> = [
  { id: null, name: 'By the Clock', hint: 'Day, then night' },
  { id: 'chlorine', name: 'Chlorine', hint: 'Always day' },
  { id: 'night', name: 'Night Swim', hint: 'Always night' },
]

/** The pool's light: by the clock (Night Swim from 17:00 to 05:00), or always one. Kept on this device. */
function PoolLight() {
  const [palette, setPalette] = useState(heldPalette)
  return (
    <div className="card swatches" role="radiogroup" aria-label="Pool light">
      {PALETTES.map((p) => (
        <button
          key={p.name}
          type="button"
          role="radio"
          aria-checked={palette === p.id}
          className={`swatch${palette === p.id ? ' swatch--on' : ''}`}
          onClick={() => {
            holdPalette(p.id, { remember: true })
            setPalette(p.id)
          }}
        >
          <i className={`swatch__tile swatch__tile--${p.id ?? 'clock'}`} aria-hidden="true" />
          <b>{p.name}</b>
          <span>{p.hint}</span>
        </button>
      ))}
    </div>
  )
}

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
    <>
      <WaterHeader
        title="Settings"
        lede={
          <>
            New here, or not sure what a screen does? <a href={href({ name: 'guide' })}>Read the guide</a>.
          </>
        }
      />
    <section className="settings">
      <h2 className="section-title">Account and Sync</h2>
      <div className="card">
        <AccountPanel auth={auth} />
      </div>
      <h2 className="section-title">Pool Light</h2>
      <PoolLight />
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
    </>
  )
}
