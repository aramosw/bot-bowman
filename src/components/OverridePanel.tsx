import { setOverride } from '../db/logging'
import type { PrescriptionOverride, TemplateExercise } from '../db/types'
import { NumberInput, TextInput } from './inputs'

interface Props {
  plannedSessionId: string
  item: TemplateExercise
  override?: PrescriptionOverride
  onClose: () => void
}

/** Targets for this week only; blank fields fall back to the template. */
export function OverridePanel({ plannedSessionId, item, override, onClose }: Props) {
  const set = (changes: PrescriptionOverride) =>
    setOverride(plannedSessionId, item.id, changes)

  return (
    <div className="override">
      <p className="override__title">
        This week only <span className="muted">· blank = template</span>
      </p>
      <div className="field-grid field-grid--4">
        <label className="field">
          <span>Sets</span>
          <NumberInput label="Sets this week" placeholder={String(item.sets)} value={override?.sets} onChange={(sets) => set({ sets })} />
        </label>
        <label className="field">
          <span>Min</span>
          <NumberInput label="Rep min this week" placeholder={String(item.repMin)} value={override?.repMin} onChange={(repMin) => set({ repMin })} />
        </label>
        <label className="field">
          <span>Max</span>
          <NumberInput label="Rep max this week" placeholder={String(item.repMax)} value={override?.repMax} onChange={(repMax) => set({ repMax })} />
        </label>
        <label className="field">
          <span>RIR</span>
          <NumberInput
            label="Target RIR this week"
            placeholder={item.targetRir !== undefined ? String(item.targetRir) : '–'}
            value={override?.targetRir}
            onChange={(targetRir) => set({ targetRir })}
          />
        </label>
      </div>
      <label className="field">
        <span>Load (kg)</span>
        <NumberInput label="Target load this week" placeholder="–" decimal value={override?.weightKg} onChange={(weightKg) => set({ weightKg })} />
      </label>
      <label className="field">
        <span>Note</span>
        <TextInput multiline label="Note this week" placeholder={item.notes} value={override?.note} onChange={(note) => set({ note })} />
      </label>
      <div className="button-row">
        <button className="small-button" onClick={() => setOverride(plannedSessionId, item.id, undefined)}>
          Reset to Template
        </button>
        <button className="small-button" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  )
}
