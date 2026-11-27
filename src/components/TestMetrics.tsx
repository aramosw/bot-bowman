// Derived test metrics (SPEC §8, TEST-2), shown under the entry form and on the week summary.
import { formatSwimTime } from '../lib/swimTime'
import type { RepStats, WeekMetrics } from '../lib/testMetrics'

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

function Missing({ items }: { items: string[] }) {
  return <span className="muted">needs {items.join(' and ')}</span>
}

const JUMPS = [
  ['broad', 'Broad jump'],
  ['ncm', 'NCM jump'],
  ['cmj', 'CMJ'],
] as const

/** Which groups to show: the session's own (T1, T3, T4), or all of them for the week. */
export function TestMetrics({ metrics, codes }: { metrics: WeekMetrics; codes: string[] }) {
  const { css, breastAerobic, missing } = metrics
  const show = (code: string) => codes.includes(code)
  if (!['T1', 'T3', 'T4'].some(show)) return null

  return (
    <section className="card test-metrics" aria-label="Derived metrics">
      <h2 className="test-card__title">Derived metrics</h2>
      <dl className="metrics">
        {show('T1') && (
          <>
            <Reps label="15 m free" stats={metrics.free15} />
            <Reps label="15 m breast" stats={metrics.breast15} />
          </>
        )}
        {show('T3') && (
          <>
            <div className="metric">
              <dt>CSS</dt>
              <dd>
                {css ? (
                  <>
                    <strong>{css.mps.toFixed(3)} m/s</strong> · {formatSwimTime(Math.round(css.pace100S * 10) / 10)} /100 m
                    {css.paceClock && <small className="muted"> ({PACE_CLOCK_NOTE})</small>}
                  </>
                ) : (
                  <Missing items={missing.css.length ? missing.css : ['a 400 slower than the 200']} />
                )}
              </dd>
            </div>
            <div className="metric">
              <dt>Breaststroke aerobic index</dt>
              <dd>
                {breastAerobic ? (
                  <>
                    <strong>{breastAerobic.index.toFixed(3)}</strong> · 200 at {s2(breastAerobic.per50S)} /50
                    <small className="muted"> (lower is better{breastAerobic.paceClock ? `; ${PACE_CLOCK_NOTE}` : ''})</small>
                  </>
                ) : (
                  <Missing items={missing.breastAerobic} />
                )}
              </dd>
            </div>
          </>
        )}
        {show('T4') &&
          JUMPS.map(([key, label]) => {
            const j = metrics.jumps[key]
            return (
              <div key={key} className="metric">
                <dt>{label}</dt>
                <dd>
                  {j ? (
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
            )
          })}
      </dl>
    </section>
  )
}
