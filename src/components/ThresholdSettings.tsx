import { resetThresholds, setThreshold, useThresholds } from '../db/settings'
import { DEFAULT_THRESHOLDS, THRESHOLD_GROUPS } from '../lib/fatigueThresholds'
import { NumberInput } from './inputs'

/** FAT-3: fatigue thresholds, blank = the default (TRAINING_PLAN §8). */
export function ThresholdSettings() {
  const t = useThresholds()
  if (!t) return <p className="muted">Loading…</p>
  const changed = Object.keys(t.stored).length > 0

  return (
    <div className="card thresholds">
      <p className="muted">Blank fields use the default from the training plan. Changes apply to the fatigue status straight away.</p>
      {THRESHOLD_GROUPS.map((g) => (
        <fieldset key={g.title} className="thresholds__group">
          <legend>{g.title}</legend>
          {g.fields.map((f) => (
            <label key={f.key} className="thresholds__field">
              <span>{f.label}</span>
              <span className="thresholds__input">
                <NumberInput
                  label={`${g.title}: ${f.label}`}
                  value={t.stored[f.key]}
                  placeholder={String(DEFAULT_THRESHOLDS[f.key])}
                  decimal={f.decimal}
                  onChange={(v) => setThreshold(f.key, v)}
                />
                {f.unit && <span className="muted">{f.unit}</span>}
              </span>
            </label>
          ))}
        </fieldset>
      ))}
      <div className="button-row">
        <button className="button" disabled={!changed} onClick={() => resetThresholds()}>
          Reset to defaults
        </button>
      </div>
    </div>
  )
}
