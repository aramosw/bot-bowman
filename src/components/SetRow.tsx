import { useState, type CSSProperties } from 'react'
import type { ExerciseUnit, SetLog } from '../db/types'
import { NumberInput, TextInput } from './inputs'

/** Number of inputs per unit, for the row grid. */
const FIELDS: Record<ExerciseUnit, number> = { kg: 3, bw: 3, s: 2, cm: 1 }

interface Props {
  unit: ExerciseUnit
  setNo: number
  set?: SetLog
  /** Same set last time, shown as placeholders. */
  previous?: SetLog
  onChange: (changes: Partial<SetLog>) => void
}

/** One set: weight / reps / RIR (or cm, or seconds), plus an optional note for next time. */
export function SetRow({ unit, setNo, set, previous, onChange }: Props) {
  const [noteOpen, setNoteOpen] = useState(!!set?.note)
  const ph = (v?: number) => (v === undefined ? undefined : String(v))

  return (
    <div className="set-row">
      <div className="set-row__main" style={{ '--fields': FIELDS[unit] } as CSSProperties}>
        <span className="set-row__no">{setNo}</span>
        {(unit === 'kg' || unit === 'bw') && (
          <>
            <NumberInput
              decimal
              label={unit === 'bw' ? `Set ${setNo} added kg` : `Set ${setNo} kg`}
              placeholder={ph(previous?.weight) ?? (unit === 'bw' ? 'BW' : 'kg')}
              value={set?.weight}
              onChange={(weight) => onChange({ weight })}
            />
            <NumberInput
              label={`Set ${setNo} reps`}
              placeholder={ph(previous?.reps) ?? 'reps'}
              value={set?.reps}
              onChange={(reps) => onChange({ reps })}
            />
          </>
        )}
        {unit === 's' && (
          <NumberInput
            label={`Set ${setNo} seconds`}
            placeholder={ph(previous?.value) ?? 's'}
            value={set?.value}
            onChange={(value) => onChange({ value })}
          />
        )}
        {unit === 'cm' && (
          <NumberInput
            decimal
            label={`Set ${setNo} cm`}
            placeholder={ph(previous?.value) ?? 'cm'}
            value={set?.value}
            onChange={(value) => onChange({ value, source: 'manual', frames: undefined, fps: undefined, precision: 1 })}
          />
        )}
        {unit !== 'cm' && (
          <NumberInput
            label={`Set ${setNo} RIR`}
            placeholder={ph(previous?.rir) ?? 'RIR'}
            value={set?.rir}
            onChange={(rir) => onChange({ rir })}
          />
        )}
        <button
          className={`small-button${set?.note ? ' small-button--on' : ''}`}
          aria-label={`Set ${setNo} note`}
          aria-expanded={noteOpen}
          onClick={() => setNoteOpen(!noteOpen)}
        >
          ✎
        </button>
      </div>
      {noteOpen && (
        <div className="set-row__note">
          <TextInput label={`Set ${setNo} note`} placeholder="Note" value={set?.note} onChange={(note) => onChange({ note })} />
          <label className="check">
            <input
              type="checkbox"
              checked={set?.carryForward ?? false}
              onChange={(e) => onChange({ carryForward: e.target.checked })}
            />
            Next time
          </label>
        </div>
      )}
    </div>
  )
}
