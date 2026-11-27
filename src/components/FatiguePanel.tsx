import { dayShort, formatDayMonth } from '../lib/dates'
import { LEVEL_RULE, niggleRule, SIGNAL_LABEL, type DayFatigue, type FatigueLevel } from '../lib/fatigue'
import type { FatigueView } from '../hooks/useFatigue'
import { href } from '../routes'

const LEVEL_LABEL: Record<FatigueLevel, string> = { green: 'Green', amber: 'Amber', red: 'Red' }

/** DASH-6: today's status with every signal and its value; the week's days below. MOB-1: open niggles. */
export function FatiguePanel({ view }: { view: FatigueView }) {
  const { today, thresholds } = view
  const week = view.days.filter((d) => d.signals.length > 0 && d.date !== today?.date)

  return (
    <section className="panel fatigue" aria-labelledby="fatigue-heading">
      <h2 id="fatigue-heading" className="section-title">
        Fatigue
      </h2>
      <div className="card fatigue__card">
        {today && (
          <>
            <div className={`fatigue__status fatigue__status--${today.level}`}>
              <span className={`level-chip level-chip--${today.level}`}>{LEVEL_LABEL[today.level]}</span>
              <span>
                Today · {LEVEL_RULE[today.level](today.types.length)}
              </span>
            </div>
            {today.signals.length > 0 && <SignalList day={today} />}
            {today.level === 'red' && (
              <p className="muted fatigue__why">
                Signals on {today.signalDays.length} of the last {thresholds.redWindowDays} days:{' '}
                {today.signalDays.map((d) => `${dayShort(d)} ${formatDayMonth(d)}`).join(', ')} (niggles not counted).
              </p>
            )}
          </>
        )}

        {week.length > 0 && (
          <>
            <h3 className="fatigue__subtitle">{today ? 'Earlier this week' : 'This week'}</h3>
            <ul className="plain-list fatigue__days">
              {week.map((d) => (
                <li key={d.date}>
                  <span className={`level-dot level-dot--${d.level}`} aria-label={LEVEL_LABEL[d.level]} />
                  <strong>
                    {dayShort(d.date)} {formatDayMonth(d.date)}
                  </strong>
                  <SignalList day={d} />
                </li>
              ))}
            </ul>
          </>
        )}
        {!today && week.length === 0 && <p className="muted">No signals this week.</p>}

        {(view.noJumps || view.noMainLifts) && (
          <p className="muted fatigue__hint">
            {[view.noJumps && 'jump drop needs a fatigue-marker jump', view.noMainLifts && 'gym harder needs main lifts']
              .filter(Boolean)
              .join('; ')}
            . Mark them in <a href={href({ name: 'settings' })}>Settings</a>.
          </p>
        )}

        <h3 className="fatigue__subtitle">Open niggles</h3>
        {view.openNiggles.length === 0 ? (
          <p className="muted">None.</p>
        ) : (
          <ul className="plain-list fatigue__niggles">
            {view.openNiggles.map((n) => {
              const rule = niggleRule(n.bodyArea)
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
        <div className="button-row">
          <a className="button" href={href({ name: 'niggles' })}>
            {view.openNiggles.length ? 'Niggles' : '+ Flag a niggle'}
          </a>
        </div>
      </div>
    </section>
  )
}

function SignalList({ day }: { day: DayFatigue }) {
  return (
    <ul className="plain-list fatigue__signals">
      {day.signals.map((s, i) => (
        <li key={`${s.type}-${i}`} className={s.counts ? '' : 'fatigue__signal--context'}>
          <span className="signal-tag">{SIGNAL_LABEL[s.type]}</span> {s.text}
          {!s.counts && <span className="muted"> (counted on the day it tripped)</span>}
        </li>
      ))}
    </ul>
  )
}
