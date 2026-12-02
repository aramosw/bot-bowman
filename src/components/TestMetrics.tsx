// Derived test metrics (SPEC §8, TEST-2, TEST-5), shown beside the entry form and on the week summary.
// Only metrics whose tests are defined show up.
import { formatSwimTime } from '../lib/swimTime'
import type { MetricInput, RepStats, WeekMetrics } from '../lib/testMetrics'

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

/**
 * `templateId` narrows it to the metrics that use that test session's tests (the entry screen);
 * without it, the whole week's.
 */
export function TestMetrics({ metrics, templateId }: { metrics: WeekMetrics; templateId?: string }) {
  const mine = (...inputs: Array<{ templateId: string } | undefined>) =>
    !templateId || inputs.some((t) => t?.templateId === templateId)
  const reps = metrics.reps.filter((r) => mine(r.test))
  const jumps = metrics.jumps.filter((j) => mine(j.test))
  const css = metrics.css && mine(metrics.css.t400.test, metrics.css.t200.test) ? metrics.css : undefined
  const aerobic =
    metrics.breastAerobic && mine(metrics.breastAerobic.t200.test, metrics.breastAerobic.best50.test)
      ? metrics.breastAerobic
      : undefined
  if (reps.length === 0 && jumps.length === 0 && !css && !aerobic) return null

  return (
    <section className="card test-metrics" aria-label="Derived metrics">
      <h2 className="label">Derived</h2>
      <dl className="metrics">
        {reps.map((r, i) => (
          <Reps key={`${r.test.templateId}-${r.test.def.key}-${i}`} label={r.test.def.label} stats={r.stats} />
        ))}
        {css && (
          <div className="metric">
            <dt>CSS</dt>
            <dd>
              {css.value ? (
                <>
                  <strong>{css.value.mps.toFixed(3)} m/s</strong> · {formatSwimTime(Math.round(css.value.pace100S * 10) / 10)} /100 m
                  {css.value.paceClock && <small className="muted"> ({PACE_CLOCK_NOTE})</small>}
                </>
              ) : (
                <Missing inputs={[css.t400, css.t200]} otherwise="a 400 slower than the 200" />
              )}
            </dd>
          </div>
        )}
        {aerobic && (
          <div className="metric">
            <dt>Breaststroke Aerobic Index</dt>
            <dd>
              {aerobic.value ? (
                <>
                  <strong>{aerobic.value.index.toFixed(3)}</strong> · 200 at {s2(aerobic.value.per50S)} /50
                  <small className="muted"> (lower is better{aerobic.value.paceClock ? `; ${PACE_CLOCK_NOTE}` : ''})</small>
                </>
              ) : (
                <Missing inputs={[aerobic.t200, aerobic.best50]} otherwise="both times" />
              )}
            </dd>
          </div>
        )}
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
