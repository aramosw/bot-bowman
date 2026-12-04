import type { CSSProperties } from 'react'
import { Key, LineChart, Scatter } from '../components/charts'
import { FatigueTimeline } from '../components/FatigueTimeline'
import { Icon } from '../components/Icon'
import { WaterHeader } from '../components/pool/Water'
import { useAnalytics, type AnalyticsView } from '../hooks/useAnalytics'
import type { LiftTrend, SwimTrends, TestHistory, TestRow, TestValue, WeekAdherence } from '../lib/analytics'
import { appToday } from '../lib/clock'
import { formatDayMonth, formatRange } from '../lib/dates'
import { metricLabel } from '../lib/metricCatalogue'
import { formatSwimTime } from '../lib/swimTime'
import { derivedSummary } from '../lib/testMetrics'
import { href } from '../routes'

const kg = (v: number) => `${Math.round(v * 10) / 10} kg`
const secs = (v: number) => `${formatSwimTime(Math.round(v * 100) / 100)}${v < 60 ? ' s' : ''}`
const pace = (v: number) => `${formatSwimTime(Math.round(v * 10) / 10)} /100`
const signed = (v: number, unit: string) => `${v > 0 ? '+' : v < 0 ? '−' : '±'}${Math.abs(v)} ${unit}`

/** S7: tests, gym, swim, fatigue and adherence across a block, on the phone and the laptop. */
export function AnalyticsScreen({ blockId }: { blockId?: string }) {
  const today = appToday()
  const view = useAnalytics(blockId, today)
  if (!view) return <p className="muted">Loading…</p>

  return (
    <>
      <WaterHeader
        eyebrow={view.block ? `${view.block.name} · ${formatRange(view.block.startDate, view.block.endDate)}` : undefined}
        title="Analytics"
      >
        {view.blocks.length > 1 && <BlockSwitch view={view} />}
      </WaterHeader>
      {!view.block ? (
        <p className="muted analytics__empty">Make a block in Plan and log a few sessions to see them here.</p>
      ) : (
        <div className="analytics">
          <div className="analytics__col">
            <TestsCard tests={view.tests} />
            <GymCard lifts={view.lifts} noMainLifts={view.noMainLifts} />
          </div>
          <div className="analytics__col">
            <SwimCard swim={view.swim} />
            <AdherenceCard weeks={view.adherence} />
          </div>
          <section className="card panel analytics__wide" aria-labelledby="timeline-heading">
            <div className="card__head">
              <h2 id="timeline-heading" className="card__title">
                Fatigue Timeline
              </h2>
              <span className="muted">Tap a day</span>
            </div>
            {view.timeline ? <FatigueTimeline timeline={view.timeline} /> : <p className="muted">The block hasn&apos;t started yet.</p>}
          </section>
        </div>
      )}
    </>
  )
}

function BlockSwitch({ view }: { view: AnalyticsView }) {
  const at = view.blocks.findIndex((b) => b.id === view.block?.id)
  if (view.blocks.length > 3) {
    return (
      <select
        className="input analytics__blocks-select"
        aria-label="Block"
        value={view.block?.id}
        onChange={(e) => (window.location.hash = href({ name: 'analytics', blockId: e.target.value }))}
      >
        {view.blocks.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
          </option>
        ))}
      </select>
    )
  }
  return (
    <nav
      className="segmented analytics__blocks"
      aria-label="Block"
      style={{ '--seg': Math.max(0, at), gridTemplateColumns: `repeat(${view.blocks.length}, minmax(0, 1fr))` } as CSSProperties}
    >
      <span className="segmented__thumb" aria-hidden="true" />
      {view.blocks.map((b, i) => (
        <a
          key={b.id}
          href={href({ name: 'analytics', blockId: b.id })}
          className={`segmented__button${i === at ? ' segmented__button--on' : ''}`}
          style={{ gridColumn: i + 1 }}
          aria-current={i === at ? 'page' : undefined}
        >
          {b.name}
        </a>
      ))}
    </nav>
  )
}

// ---------------------------------------------------------------------------------------------
// Tests

function formatValue(v: TestValue): string {
  switch (v.unit) {
    case 's':
      return secs(v.value)
    case 'cm':
      return `${v.value} cm`
    case 'kg':
      return `${v.weight} kg × ${v.reps}${v.rir !== undefined ? ` @ RIR ${v.rir}` : ''}`
    case 'reps':
      return `${v.weight ? `+${v.weight} kg` : 'BW'} × ${v.reps}${v.rir !== undefined ? ` @ RIR ${v.rir}` : ''}`
  }
}

const CHANGE_UNIT: Record<TestValue['unit'], string> = { s: 's', cm: 'cm', kg: 'kg e1RM', reps: 'reps' }

function Change({ row, change, unit, within }: { row: TestRow; change: number; unit: TestValue['unit']; within?: boolean }) {
  const better = row.lowerIsBetter ? change < 0 : change > 0
  return (
    <span className="analytics__change">
      {signed(change, CHANGE_UNIT[unit])}{' '}
      {within ? (
        <span className="chip">Within Noise</span>
      ) : change === 0 ? null : (
        <span className={`chip chip--${better ? 'ok' : 'warn'}`}>{better ? 'Better' : 'Worse'}</span>
      )}
    </span>
  )
}

function TestsCard({ tests }: { tests: TestHistory }) {
  const entered = tests.weeks.filter((w) => w.entered)
  return (
    <section className="card panel" aria-labelledby="tests-heading">
      <div className="card__head">
        <h2 id="tests-heading" className="card__title">
          Tests
        </h2>
        <span className="muted">Change since the last test</span>
      </div>
      {tests.weeks.length === 0 || tests.rows.length === 0 ? (
        <p className="muted">No test weeks yet. Results show here once a test week has started.</p>
      ) : (
        <>
          {entered.length < 2 && <p className="muted">Enter a second test week to compare.</p>}
          <div className="analytics__table-wrap">
            <table className="analytics__table">
              <thead>
                <tr>
                  <th scope="col">Test</th>
                  {tests.weeks.map((w) => (
                    <th key={w.week.id} scope="col">
                      Week {w.week.weekNo}
                      <small>{formatDayMonth(w.week.startDate)}</small>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tests.rows.map((row) => (
                  <tr key={row.id}>
                    <th scope="row">{row.def.label}</th>
                    {row.cells.map((c) => (
                      <td key={c.weekPlanId}>
                        {c.value ? (
                          <>
                            <b className="num">{formatValue(c.value)}</b>
                            {c.value.sd !== undefined && <small className="muted">noise ±{c.value.sd.toFixed(2)} s</small>}
                            {c.value.source === 'pace_clock' && <small className="muted">pace clock ±1 s</small>}
                            {c.change !== undefined && <Change row={row} change={c.change} unit={c.value.unit} within={c.withinNoise} />}
                          </>
                        ) : (
                          <span className="muted">–</span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
                {derivedIds(tests).map((id) => (
                  <DerivedRow key={id} id={id} tests={tests} />
                ))}
              </tbody>
            </table>
          </div>
          <ul className="plain-list analytics__links">
            {tests.weeks.map((w) => (
              <li key={w.week.id}>
                <a className="link-button" href={href({ name: 'tests', weekPlanId: w.week.id })}>
                  Week {w.week.weekNo} Results <Icon name="arrowRight" size={16} />
                </a>
              </li>
            ))}
            <li>
              <a className="link-button" href={href({ name: 'plan' })}>
                Choose Metrics <Icon name="arrowRight" size={16} />
              </a>
            </li>
          </ul>
        </>
      )}
    </section>
  )
}

/** The chosen metrics any of these test weeks can give, in the order chosen. */
function derivedIds(tests: TestHistory): string[] {
  return [...new Set(tests.weeks.flatMap((w) => w.metrics.derived.map((d) => d.def.id)))]
}

/** One chosen metric across the test weeks: its value, or a dash. */
function DerivedRow({ id, tests }: { id: string; tests: TestHistory }) {
  const cells = tests.weeks.map((w) => w.metrics.derived.find((d) => d.def.id === id))
  const def = cells.find(Boolean)!.def
  const values = cells.map((d) => (d ? derivedSummary(d) : undefined))
  if (values.every((v) => v === undefined)) return null
  return (
    <tr className="analytics__derived">
      <th scope="row">{metricLabel(def)}</th>
      {values.map((v, i) => (
        <td key={tests.weeks[i].week.id}>
          {v ? (
            <>
              <b className="num">{v.short}</b>
              {v.paceClock && <small className="muted">pace clock ±1 s</small>}
            </>
          ) : (
            <span className="muted">–</span>
          )}
        </td>
      ))}
    </tr>
  )
}

// ---------------------------------------------------------------------------------------------
// Gym

function GymCard({ lifts, noMainLifts }: { lifts: LiftTrend[]; noMainLifts: boolean }) {
  return (
    <section className="card panel" aria-labelledby="gym-heading">
      <div className="card__head">
        <h2 id="gym-heading" className="card__title">
          Gym
        </h2>
        <span className="muted">e1RM per main lift</span>
      </div>
      {noMainLifts ? (
        <p className="muted">
          Tick your main lifts in <a href={href({ name: 'settings' })}>Settings</a> to follow their e1RM here.
        </p>
      ) : lifts.length === 0 ? (
        <p className="muted">Your main lifts are bodyweight or timed, so there&apos;s no e1RM to follow.</p>
      ) : (
        lifts.map((l) => (
          <div key={l.exercise.id} className="analytics__series">
            <h3 className="analytics__series-title">{l.exercise.name}</h3>
            {l.points.length === 0 ? (
              <p className="muted">No sets logged in this block yet.</p>
            ) : (
              <LineChart
                label={`${l.exercise.name} e1RM`}
                colour="var(--chart-gym)"
                format={kg}
                points={l.points.map((p) => ({ date: p.date, value: p.e1rm, detail: `${p.weight} kg × ${p.reps}${p.rir !== undefined ? ` @ RIR ${p.rir}` : ''}` }))}
              />
            )}
            {l.fixedLoad && (
              <p className="analytics__fixed">
                <span className="muted">At {l.fixedLoad.weight} kg{l.fixedLoad.sets.length > 6 ? ', last 6' : ''}:</span>{' '}
                {l.fixedLoad.sets.slice(-6).map((s, i) => (
                  <span key={i} className="analytics__fixed-set">
                    {formatDayMonth(s.date)} <b>{s.reps}</b>
                    {s.rir !== undefined && <> @ RIR {s.rir}</>}
                  </span>
                ))}
              </p>
            )}
          </div>
        ))
      )}
    </section>
  )
}

// ---------------------------------------------------------------------------------------------
// Swim

function SwimCard({ swim }: { swim: SwimTrends }) {
  const empty = swim.speedBests.length === 0 && swim.strokeVsPace.length === 0 && swim.breastAerobic.length === 0
  return (
    <section className="card panel" aria-labelledby="swim-heading">
      <div className="card__head">
        <h2 id="swim-heading" className="card__title">
          Swim
        </h2>
        <span className="muted">Higher on the chart is faster</span>
      </div>
      {empty && <p className="muted">Log speed or breaststroke sets rep by rep to see them here.</p>}
      {swim.speedBests.map((g) => (
        <div key={g.label} className="analytics__series">
          <h3 className="analytics__series-title">Speed Best · {g.label}</h3>
          <LineChart
            label={`Best ${g.label} rep per session`}
            colour="var(--chart-swim)"
            format={secs}
            invert
            points={g.points.map((p) => ({ date: p.date, value: p.value, hollow: p.paceClock, detail: p.paceClock ? 'pace clock ±1 s' : undefined }))}
          />
        </div>
      ))}
      {swim.breastAerobic.length > 0 && (
        <div className="analytics__series">
          <h3 className="analytics__series-title">Breaststroke Aerobic Pace</h3>
          <LineChart
            label="Breaststroke aerobic pace per 100 m"
            colour="var(--chart-swim)"
            format={pace}
            invert
            points={swim.breastAerobic.map((p) => ({
              date: p.date,
              value: p.pace100S,
              hollow: p.paceClock,
              detail: [p.strokeCount !== undefined ? `SC ${p.strokeCount}` : '', p.paceClock ? 'pace clock ±1 s' : ''].filter(Boolean).join(' · ') || undefined,
            }))}
          />
        </div>
      )}
      {swim.strokeVsPace.slice(0, 2).map((g) => (
        <div key={g.label} className="analytics__series">
          <h3 className="analytics__series-title">Stroke Count vs Time · {g.label}</h3>
          <Scatter
            label={`Stroke count against time for ${g.label} reps`}
            colour="var(--chart-swim)"
            xLabel="Time (s) against strokes per length"
            formatX={(v) => formatSwimTime(Math.round(v * 100) / 100)}
            formatY={(v) => `${v}`}
            points={g.points.map((p) => ({ x: p.timeS, y: p.strokeCount, date: p.date }))}
          />
        </div>
      ))}
      {(swim.speedBests.length > 0 || swim.breastAerobic.length > 0) && (
        <div className="chart__legend">
          <Key colour="var(--chart-swim)" shape="dot">
            Video or watch
          </Key>
          <span className="chart-key">
            <i className="chart-key__mark chart-key__mark--hollow" aria-hidden="true" />
            Pace clock
          </span>
        </div>
      )}
    </section>
  )
}

// ---------------------------------------------------------------------------------------------
// Adherence

function AdherenceCard({ weeks }: { weeks: WeekAdherence[] }) {
  const done = weeks.reduce((a, w) => a + w.done, 0)
  const due = weeks.reduce((a, w) => a + w.due, 0)
  return (
    <section className="card panel" aria-labelledby="adherence-heading">
      <div className="card__head">
        <h2 id="adherence-heading" className="card__title">
          Adherence
        </h2>
        {due > 0 && (
          <span className="lines__value">
            {done} <span className="muted">of {due}</span>
          </span>
        )}
      </div>
      {weeks.length === 0 ? (
        <p className="muted">Nothing due yet.</p>
      ) : (
        <ul className="plain-list analytics__weeks">
          {weeks.map((w) => (
            <li key={w.week.id}>
              <span className="analytics__week-name">Week {w.week.weekNo}</span>
              <span className="analytics__track" aria-hidden="true">
                <span style={{ width: `${w.due ? (w.done / w.due) * 100 : 0}%` }} />
              </span>
              <span className="analytics__week-count">
                {w.done} of {w.due}
                {w.skipped > 0 && <span className="muted"> · {w.skipped} skipped</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
