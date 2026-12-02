import { dayShort, formatDayMonth } from '../lib/dates'
import { LEVEL_RULE, niggleRule, SIGNAL_LABEL, type DayFatigue, type FatigueLevel } from '../lib/fatigue'
import type { FatigueView } from '../hooks/useFatigue'
import { href } from '../routes'

const LEVEL_LABEL: Record<FatigueLevel, string> = { green: 'Green', amber: 'Amber', red: 'Red' }
const LEVEL_CHIP: Record<FatigueLevel, string> = { green: 'ok', amber: 'warn', red: 'bad' }

/** DASH-6: today's status with every signal and its value; the week's days below. MOB-1: open niggles. */
export function FatiguePanel({ view }: { view: FatigueView }) {
  const { today, thresholds } = view
  const week = view.days.filter((d) => d.signals.length > 0 && d.date !== today?.date)
  // Outside the current week there's no "today": show the week's worst day.
  const headline = today ?? [...view.days].sort((a, b) => rank(b.level) - rank(a.level))[0]

  return (
    <section className="card panel fatigue" aria-labelledby="fatigue-heading">
      <div className="card__head">
        <h2 id="fatigue-heading" className="card__title">
          Fatigue
        </h2>
        {headline && <span className={`chip chip--${LEVEL_CHIP[headline.level]}`}>{LEVEL_LABEL[headline.level]}</span>}
      </div>
      {today && <p className="muted fatigue__rule">Today · {LEVEL_RULE[today.level](today.types.length)}</p>}
      {today && today.signals.length > 0 && <SignalList day={today} />}
      {today?.level === 'red' && (
        <p className="muted fatigue__why">
          Signals on {today.signalDays.length} of the last {thresholds.redWindowDays} days:{' '}
          {today.signalDays.map((d) => `${dayShort(d)} ${formatDayMonth(d)}`).join(', ')} (niggles not counted).
        </p>
      )}

      {week.length > 0 && (
        <>
          <h3 className="label fatigue__subtitle">{today ? 'Earlier This Week' : 'This Week'}</h3>
          <ul className="plain-list fatigue__days">
            {week.map((d) => (
              <li key={d.date}>
                <p className="fatigue__day">
                  <span className={`level-dot level-dot--${d.level}`} aria-label={LEVEL_LABEL[d.level]} />
                  <strong>
                    {dayShort(d.date)} {formatDayMonth(d.date)}
                  </strong>
                </p>
                <SignalList day={d} />
              </li>
            ))}
          </ul>
        </>
      )}
      {!today && week.length === 0 && <p className="muted fatigue__rule">No Signals This Week</p>}

      {(view.noJumps || view.noMainLifts) && (
        <p className="muted fatigue__hint">
          {[view.noJumps && 'Jump Drop needs a fatigue-marker jump', view.noMainLifts && 'Gym Harder needs main lifts']
            .filter(Boolean)
            .join('; ')}
          . Mark them in <a href={href({ name: 'settings' })}>Settings</a>.
        </p>
      )}

      <hr className="rule" />
      <div className="fatigue__niggles-head">
        <h3 className="label">Open Niggles</h3>
        <a className="small-button" href={href({ name: 'niggles' })}>
          {view.openNiggles.length ? 'Niggles' : 'Flag a Niggle'}
        </a>
      </div>
      {view.openNiggles.length === 0 ? (
        <p className="muted fatigue__rule">None</p>
      ) : (
        <ul className="plain-list fatigue__niggles">
          {view.openNiggles.map((n) => {
            const rule = niggleRule(n.bodyArea, view.settings.niggleAdvice)
            return (
              <li key={n.id}>
                <strong>{n.bodyArea}</strong> <span className={`severity-tag severity-tag--${n.severity}`}>{n.severity}/3</span>{' '}
                <span className="muted">since {formatDayMonth(n.startDate)}</span>
                {rule && <span className="muted"> · {rule} (suggested)</span>}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function rank(level: FatigueLevel): number {
  return level === 'red' ? 2 : level === 'amber' ? 1 : 0
}

function SignalList({ day }: { day: DayFatigue }) {
  return (
    <ul className="lines fatigue__signals">
      {day.signals.map((s, i) => (
        <li key={`${s.type}-${i}`} className={s.counts ? '' : 'fatigue__signal--context'}>
          <span>
            <b>{SIGNAL_LABEL[s.type]}</b> {s.text}
            {!s.counts && <span className="muted"> (counted on the day it tripped)</span>}
          </span>
        </li>
      ))}
    </ul>
  )
}
