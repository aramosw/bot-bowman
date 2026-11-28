import { useState } from 'react'
import { save } from '../db/repo'
import type { Exercise, ExerciseUnit } from '../db/types'
import { findExercise, newId, normaliseName, sortByName } from '../lib/exercises'
import { UNIT_LABEL } from '../lib/units'

interface Props {
  title: string
  exercises: Exercise[]
  onPick: (exercise: Exercise) => void
  onCancel: () => void
}

/** Search the catalogue, or create a new exercise from what was typed. */
export function ExercisePicker({ title, exercises, onPick, onCancel }: Props) {
  const [query, setQuery] = useState('')
  const [unit, setUnit] = useState<ExerciseUnit>('kg')
  const [jump, setJump] = useState(false)

  const key = normaliseName(query)
  const matches = sortByName(exercises).filter((e) => !key || normaliseName(e.name).includes(key))
  const exact = findExercise(query, exercises)

  async function create() {
    const exercise: Exercise = { id: newId('ex'), name: query.trim(), unit }
    if (jump) exercise.fatigueMarker = true
    await save('exercises', exercise)
    onPick(exercise)
  }

  return (
    <div className="picker card" role="dialog" aria-label={title}>
      <div className="picker__head">
        <strong>{title}</strong>
        <button className="link-button" onClick={onCancel}>
          Cancel
        </button>
      </div>
      <input
        className="input"
        autoFocus
        placeholder="Search or type a new exercise"
        aria-label="Exercise name"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {matches.length > 0 && (
        <ul className="picker__list">
          {matches.slice(0, 12).map((e) => (
            <li key={e.id}>
              <button className="picker__option" onClick={() => onPick(e)}>
                {e.name} <span className="muted">· {UNIT_LABEL[e.unit]}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {matches.length === 0 && !key && <p className="muted">No exercises yet. Type a name to create one.</p>}
      {key && !exact && (
        <div className="picker__create">
          <label className="field">
            <span>Measured as</span>
            <select className="input" value={unit} onChange={(e) => setUnit(e.target.value as ExerciseUnit)}>
              {(Object.keys(UNIT_LABEL) as ExerciseUnit[]).map((u) => (
                <option key={u} value={u}>
                  {UNIT_LABEL[u]}
                </option>
              ))}
            </select>
          </label>
          <label className="check">
            <input type="checkbox" checked={jump} onChange={(e) => setJump(e.target.checked)} />
            Fatigue-Marker Jump
          </label>
          <button className="button button--primary" onClick={create}>
            Create “{query.trim()}”
          </button>
        </div>
      )}
    </div>
  )
}
