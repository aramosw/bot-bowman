import { useState, type CSSProperties } from 'react'
import type { ExerciseUnit, SetLog } from '../db/types'
import { jumpHeightCm, jumpPrecisionCm } from '../lib/jump'
import { Icon } from './Icon'
import { NumberInput, TextInput } from './inputs'

/** Number of inputs per unit, for the row grid. */
const FIELDS: Record<ExerciseUnit, number> = { kg: 3, bw: 3, s: 2, cm: 2 }

const FPS_KEY = 'set-split.jumpFps'

function defaultFps(): number {
  return Number(localStorage.getItem(FPS_KEY)) || 240
}

/** Flight-time entry (GYM-6): frames counted in slow motion at `fps` → height in cm. */
function fromFrames(frames: number | undefined, fps: number): Partial<SetLog> {
  return {
    frames,
    fps,
    value: jumpHeightCm(frames, fps),
    precision: jumpPrecisionCm(frames, fps),
    source: 'video',
  }
}

interface Props {
  unit: ExerciseUnit
  setNo: number
  set?: SetLog
  /** Done (something in it), now (the next to fill) or next. */
  state?: 'done' | 'now' | 'next'
  /** Same set last time, shown as placeholders. */
  previous?: SetLog
  onChange: (changes: Partial<SetLog>) => void
}

/** One set: weight / reps / RIR (or cm, or seconds), plus an optional note for next time. */
export function SetRow({ unit, setNo, set, state = 'next', previous, onChange }: Props) {
  const [noteOpen, setNoteOpen] = useState(!!set?.note)
  const [frameMode, setFrameMode] = useState(set?.frames !== undefined)
  const fps = set?.fps ?? defaultFps()
  const fields = unit === 'cm' && frameMode ? 4 : FIELDS[unit]
  const ph = (v?: number) => (v === undefined ? undefined : String(v))

  return (
    <div className={`set-row set-row--${state}`}>
      <div className="set-row__main" style={{ '--fields': fields } as CSSProperties}>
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
        {unit === 'cm' && !frameMode && (
          <NumberInput
            decimal
            label={`Set ${setNo} cm`}
            placeholder={ph(previous?.value) ?? 'cm'}
            value={set?.value}
            onChange={(value) => onChange({ value, source: 'manual', frames: undefined, fps: undefined, precision: 1 })}
          />
        )}
        {unit === 'cm' && frameMode && (
          <>
            <NumberInput
              label={`Set ${setNo} frames`}
              placeholder="frames"
              value={set?.frames}
              onChange={(frames) => onChange(fromFrames(frames, fps))}
            />
            <NumberInput
              label={`Set ${setNo} fps`}
              placeholder="fps"
              value={fps}
              onChange={(next) => {
                if (!next) return
                localStorage.setItem(FPS_KEY, String(next))
                onChange(fromFrames(set?.frames, next))
              }}
            />
            <output className="set-row__result" aria-label={`Set ${setNo} height`}>
              {set?.value !== undefined ? `${set.value} cm` : '– cm'}
            </output>
          </>
        )}
        {unit === 'cm' && (
          <button
            className="small-button"
            aria-label={frameMode ? 'Enter centimetres' : 'Enter frames and fps'}
            onClick={() => setFrameMode(!frameMode)}
          >
            {frameMode ? 'cm' : 'frames'}
          </button>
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
          <Icon name="pencil" size={16} />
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
            Next Time
          </label>
        </div>
      )}
    </div>
  )
}
