import { setSwimOverride } from '../db/swimLogging'
import type { SwimSetOverride, TemplateSwimSet } from '../db/types'
import { NumberInput, TextInput } from './inputs'

interface Props {
  plannedSessionId: string
  set: TemplateSwimSet
  override?: SwimSetOverride
  onClose: () => void
}

/** This week's version of a swim set; blank fields fall back to the template. */
export function SwimOverridePanel({ plannedSessionId, set, override, onClose }: Props) {
  const change = (changes: SwimSetOverride) => setSwimOverride(plannedSessionId, set.id, { ...override, ...changes })

  return (
    <div className="override">
      <p className="override__title">
        This week only <span className="muted">· blank = template</span>
      </p>
      <div className="field-grid field-grid--2">
        <label className="field">
          <span>Reps</span>
          <NumberInput label="Reps this week" placeholder={String(set.reps)} value={override?.reps} onChange={(reps) => change({ reps })} />
        </label>
        <label className="field">
          <span>Distance (m)</span>
          <NumberInput
            label="Distance this week"
            placeholder={String(set.distanceM)}
            value={override?.distanceM}
            onChange={(distanceM) => change({ distanceM })}
          />
        </label>
      </div>
      <label className="field">
        <span>Description</span>
        <TextInput
          label="Description this week"
          placeholder={set.description || 'e.g. 3 × (4 × 50), 15 s rest'}
          value={override?.description}
          onChange={(description) => change({ description })}
        />
      </label>
      <label className="field">
        <span>Target</span>
        <TextInput label="Target this week" placeholder={set.target} value={override?.target} onChange={(target) => change({ target })} />
      </label>
      <div className="button-row">
        <button className="small-button" onClick={() => change({ omit: true })}>
          Not this week
        </button>
        <button className="small-button" onClick={() => setSwimOverride(plannedSessionId, set.id, undefined)}>
          Reset to template
        </button>
        <button className="small-button" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  )
}
