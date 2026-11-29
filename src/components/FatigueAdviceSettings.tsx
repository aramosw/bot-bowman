import { useState } from 'react'
import { setNiggleAdvice, setStrokeCountStrokes, useFatigueSettings } from '../db/settings'
import type { NiggleAdvice } from '../db/types'
import { STROKES } from '../lib/swimPlan'

const STROKE_NAME: Record<string, string> = { free: 'Free', breast: 'Breast', back: 'Back', fly: 'Fly', IM: 'IM' }

/** Niggle advice per body area and the strokes stroke_count_rise checks (D15; were fixed in code). */
export function FatigueAdviceSettings() {
  const fs = useFatigueSettings()
  if (!fs) return <p className="muted">Loading…</p>

  const strokes = fs.strokeCountStrokes
  const toggle = (stroke: string) =>
    setStrokeCountStrokes(strokes.includes(stroke) ? strokes.filter((x) => x !== stroke) : [...strokes, stroke])

  return (
    <div className="card thresholds">
      <fieldset className="thresholds__group">
        <legend>Stroke Count Rise</legend>
        <p className="muted">Aerobic blocks of these strokes are checked for a rising stroke count.</p>
        <div className="chips" role="group" aria-label="Strokes checked">
          {STROKES.filter((x) => x !== 'choice').map((x) => (
            <button key={x} className={`rpe__button${strokes.includes(x) ? ' rpe__button--on' : ''}`} aria-pressed={strokes.includes(x)} onClick={() => toggle(x)}>
              {STROKE_NAME[x] ?? x}
            </button>
          ))}
        </div>
        {fs.customStrokes && (
          <div className="button-row">
            <button className="button button--small" onClick={() => setStrokeCountStrokes(undefined)}>
              Reset to Breaststroke
            </button>
          </div>
        )}
      </fieldset>
      <fieldset className="thresholds__group">
        <legend>Niggle Advice</legend>
        <AdviceEditor key={JSON.stringify(fs.niggleAdvice)} advice={fs.niggleAdvice} custom={fs.customAdvice} />
      </fieldset>
    </div>
  )
}

function AdviceEditor({ advice, custom }: { advice: NiggleAdvice[]; custom: boolean }) {
  const [rows, setRows] = useState(advice)
  const update = (i: number, change: Partial<NiggleAdvice>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...change } : r)))
  const changed = JSON.stringify(rows) !== JSON.stringify(advice)

  return (
    <>
      <p className="muted">Shown with an open niggle whose area contains the word. The coach can propose changes.</p>
      <ul className="plain-list advice-list">
        {rows.map((r, i) => (
          <li key={i} className="advice-row">
            <input className="input advice-row__area" aria-label="Area" placeholder="Area" value={r.area} onChange={(e) => update(i, { area: e.target.value })} />
            <input className="input" aria-label={`Advice for ${r.area || 'area'}`} placeholder="Advice" value={r.advice} onChange={(e) => update(i, { advice: e.target.value })} />
            <button className="button button--small" onClick={() => setRows(rows.filter((_, j) => j !== i))}>
              Remove
            </button>
          </li>
        ))}
      </ul>
      <div className="button-row">
        <button className="button button--small" onClick={() => setRows([...rows, { area: '', advice: '' }])}>
          Add Area
        </button>
        <button className="button button--small button--primary" disabled={!changed} onClick={() => setNiggleAdvice(rows)}>
          Save Advice
        </button>
        {custom && (
          <button className="button button--small" onClick={() => setNiggleAdvice(undefined)}>
            Reset to Defaults
          </button>
        )}
      </div>
    </>
  )
}
