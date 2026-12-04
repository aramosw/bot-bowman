// Derived test metrics (SPEC §8, TEST-2, TEST-5), shown beside the entry form and on the week summary.
// Only metrics whose tests are defined show up.
import { metricLabel, metricNeeds } from '../lib/metricCatalogue'
import { formatSwimTime } from '../lib/swimTime'
import { derivedSummary, type DerivedMetric, type MetricInput, type RepStats, type WeekMetrics } from '../lib/testMetrics'

const PACE_CLOCK_NOTE = 'includes pace-clock times, ±1 s'

const s2 = (n: number) => formatSwimTime(Math.round(n * 100) / 100)

function Reps({ label, stats }: { label: string; stats?: RepStats }) {
  return (
    <div className="metric">
      <dt>{label}</dt>
      <dd>
        {stats ? (
          <>
            best <strong>{s2(stats.best)}</strong>
            {stats.n > 1 && (
              <>
                {' '}
                · mean {s2(stats.mean)} · spread {stats.spread.toFixed(2)} s
                {stats.sd !== undefined && <> · noise ±{stats.sd.toFixed(2)} s</>}
              </>
            )}
            <small className="muted">
              {' '}
              ({stats.n} rep{stats.n === 1 ? '' : 's'}
              {stats.paceClock ? `, ${PACE_CLOCK_NOTE}` : ''})
            </small>
          </>
        ) : (
          <span className="muted">no reps yet</span>
        )}
      </dd>
    </div>
  )
}

/** "needs 400 Free and 200 Free", naming the inputs without a time. */
function Missing({ inputs, otherwise }: { inputs: MetricInput[]; otherwise: string }) {
  const items = inputs.filter((i) => !i.value).map((i) => i.test!.def.label)
  return <span className="muted">needs {items.length ? items.join(' and ') : otherwise}</span>
}

/** One chosen metric: its value, or the times it still needs. */
function Derived({ metric }: { metric: DerivedMetric }) {
  const sum = derivedSummary(metric)
  const [long, short] = metricNeeds(metric.def)
  const notes = [sum?.lowerIsBetter && 'lower is better', sum?.paceClock && PACE_CLOCK_NOTE].filter(Boolean)
  return (
    <div className="metric">
      <dt>{metricLabel(metric.def)}</dt>
      <dd>
        {sum ? (
          <>
            <strong>{sum.value}</strong> · {sum.detail}
            {notes.length > 0 && <small className="muted"> ({notes.join('; ')})</small>}
          </>
        ) : (
          <Missing inputs={metric.inputs} otherwise={metric.def.kind === 'aerobicIndex' ? 'both times' : `a ${long.distanceM} slower than the ${short.distanceM}`} />
        )}
      </dd>
    </div>
  )
}

/**
 * `templateId` narrows it to the metrics that use that test session's tests (the entry screen);
 * without it, the whole week's.
 */
export function TestMetrics({ metrics, templateId }: { metrics: WeekMetrics; templateId?: string }) {
  const mine = (...inputs: Array<{ templateId: string } | undefined>) =>
    !templateId || inputs.some((t) => t?.templateId === templateId)
  const reps = metrics.reps.filter((r) => mine(r.test))
  const jumps = metrics.jumps.filter((j) => mine(j.test))
  const derived = metrics.derived.filter((d) => mine(...d.inputs.map((i) => i.test)))
  if (reps.length === 0 && jumps.length === 0 && derived.length === 0) return null

  return (
    <section className="card test-metrics" aria-label="Derived metrics">
      <h2 className="label">Derived</h2>
      <dl className="metrics">
        {reps.map((r, i) => (
          <Reps key={`${r.test.templateId}-${r.test.def.key}-${i}`} label={r.test.def.label} stats={r.stats} />
        ))}
        {derived.map((d) => (
          <Derived key={d.def.id} metric={d} />
        ))}
        {jumps.map((j, i) => (
          <div key={`${j.test.templateId}-${j.test.def.key}-${i}`} className="metric">
            <dt>{j.test.def.label}</dt>
            <dd>
              {j.cm !== undefined ? (
                <>
                  <strong>{j.cm} cm</strong>
                  {j.precision !== undefined && <small className="muted"> ±{j.precision} cm</small>}
                  {j.fromFrames && <small className="muted"> (flight time)</small>}
                </>
              ) : (
                <span className="muted">–</span>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
