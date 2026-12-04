// TEST-6 on the Plan tab: the derived test metrics the user chose, each with the swims it needs and
// where they are. A missing swim can be added to a test session from here.
import { useState } from 'react'
import { setTestMetrics, useTestMetricDefs } from '../db/settings'
import { addSwimTest, sortTemplates } from '../db/templates'
import type { SessionTemplate, TemplateTest } from '../db/types'
import {
  METRIC_KINDS,
  METRIC_STROKES,
  metricCoverage,
  metricId,
  metricLabel,
  strokeName,
  type MetricKind,
  type MetricNeed,
} from '../lib/metricCatalogue'
import { Icon } from './Icon'

interface Props {
  templates: SessionTemplate[]
  tests: TemplateTest[]
}

export function MetricsSection({ templates, tests }: Props) {
  const defs = useTestMetricDefs()
  const [kind, setKind] = useState<MetricKind>('aerobicIndex')
  const [stroke, setStroke] = useState<string>('free')
  if (!defs) return null

  const sessions = sortTemplates(templates).filter((t) => t.kind === 'test' && !t.archived)
  const coverage = metricCoverage(defs, templates, tests)
  const taken = defs.some((d) => d.kind === kind && d.stroke === stroke)

  return (
    <section className="plan__section" aria-labelledby="metrics-heading">
      <h2 id="metrics-heading" className="section-title">
        Test Metrics
      </h2>
      <p className="plan__empty muted">
        Each metric is worked out from the swims it needs, in any test session of the same test week. Adding a swim
        changes that test session in every week.
      </p>
      {coverage.length === 0 ? (
        <p className="plan__empty muted">No metrics chosen. Add one below.</p>
      ) : (
        <ul className="plain-list plan-list metrics-list">
          {coverage.map(({ def, needs }) => (
            <li key={def.id} className="metric-row">
              <div className="metric-row__head">
                <b>{metricLabel(def)}</b>
                <button
                  className="small-button"
                  aria-label={`Remove ${metricLabel(def)}`}
                  onClick={() => void setTestMetrics(defs.filter((d) => d.id !== def.id))}
                >
                  Remove
                </button>
              </div>
              <ul className="plain-list metric-row__needs">
                {needs.map(({ need, sessions: found }) => (
                  <li key={need.label}>
                    <span className="metric-row__need">{need.label}</span>
                    {found.length > 0 ? (
                      <span className="muted">{found.map((s) => s.name).join(', ')}</span>
                    ) : (
                      <AddSwim
                        need={need}
                        sessions={sessions}
                        // Next to the metric's other swims, if one is already somewhere.
                        preferred={needs.find((n) => n.sessions.length > 0)?.sessions[0]?.id}
                      />
                    )}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
      <div className="metric-add">
        <select className="input" aria-label="Metric" value={kind} onChange={(e) => setKind(e.target.value as MetricKind)}>
          {METRIC_KINDS.map((k) => (
            <option key={k.kind} value={k.kind}>
              {k.name}
            </option>
          ))}
        </select>
        <select className="input" aria-label="Stroke" value={stroke} onChange={(e) => setStroke(e.target.value)}>
          {METRIC_STROKES.map((s) => (
            <option key={s} value={s}>
              {strokeName(s)}
            </option>
          ))}
        </select>
        <button
          className="small-button"
          disabled={taken}
          onClick={() => void setTestMetrics([...defs, { id: metricId(kind, stroke), kind, stroke }])}
        >
          <Icon name="plus" size={14} />
          Add Metric
        </button>
      </div>
      {taken && <p className="plan__empty muted">{metricLabel({ kind, stroke })} is already on the list.</p>}
    </section>
  )
}

/** "missing", with a test session to add the swim to. */
function AddSwim({ need, sessions, preferred }: { need: MetricNeed; sessions: SessionTemplate[]; preferred?: string }) {
  const [target, setTarget] = useState(preferred ?? sessions[0]?.id ?? '')
  if (sessions.length === 0) return <span className="chip chip--warn">Missing · add a test session first</span>
  return (
    <span className="metric-row__add">
      <span className="chip chip--warn">Missing</span>
      <select className="input" aria-label={`Test session for ${need.label}`} value={target} onChange={(e) => setTarget(e.target.value)}>
        {sessions.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
      <button className="small-button" onClick={() => void addSwimTest(target, need)}>
        Add
      </button>
    </span>
  )
}
