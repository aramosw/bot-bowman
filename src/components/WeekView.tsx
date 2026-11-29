import type { LoggedState, PlannedSession, SessionTemplate, WeekPlan } from '../db/types'
import type { DayFatigue } from '../lib/fatigue'
import type { TestChecklist } from '../lib/testChecklist'
import { sessionsByDay } from '../lib/calendar'
import { dayLong, dayOfMonth, dayShort, formatDayMonth, type IsoDate } from '../lib/dates'
import { shownStatus } from '../lib/status'
import { href } from '../routes'
import { useSlotTimes } from '../hooks/useSlotTimes'
import { StatusMark } from './StatusMark'

interface Props {
  week: WeekPlan
  sessions: PlannedSession[]
  templates: Record<string, SessionTemplate>
  today: IsoDate
  logged: Record<string, LoggedState>
  /** Fatigue status per day, for the days up to today. */
  fatigue?: DayFatigue[]
  /** Test-week checklist per planned test session (DASH-8). */
  checks?: Record<string, TestChecklist>
  /** A short line of contents per planned session, shown on the laptop. */
  details?: Record<string, string>
}

/**
 * Mon–Sun rows on the phone; a 7-column grid on the laptop (CSS switches at 900 px).
 * The day opens the Day view; a session opens its logger.
 */
export function WeekView({ week, sessions, templates, today, logged, fatigue = [], checks = {}, details = {} }: Props) {
  const slotTimes = useSlotTimes()
  const days = sessionsByDay(week, sessions)
  const levels = new Map(fatigue.map((f) => [f.date, f]))

  return (
    <section aria-labelledby="week-heading">
      <h2 id="week-heading" className="section-title">
        Week Plan
      </h2>
      <ol className="week-view">
        {Object.entries(days).map(([date, slots]) => {
          const planned = (['am', 'pm'] as const).flatMap((slot) => slots[slot] ?? [])
          const movedAway = sessions.filter((s) => s.movedFromDate === date && s.date !== date)
          const level = levels.get(date)
          return (
            <li key={date} className={`day${date === today ? ' day--today' : ''}`}>
              <a className="day__label" href={href({ name: 'calendar', view: 'day', date })} aria-label={`${dayLong(date)} ${formatDayMonth(date)}`}>
                <span className="label">{dayShort(date)}</span>
                <span className="display num day__num">{dayOfMonth(date)}</span>
                {level && level.signals.length > 0 && (
                  <span
                    className={`level-dot level-dot--${level.level}`}
                    title={`Fatigue ${level.level}: ${level.signals.length} signal(s)`}
                    aria-label={`Fatigue ${level.level}`}
                  />
                )}
              </a>
              <div className="day__sessions">
                {planned.length === 0 && movedAway.length === 0 && <span className="day__rest">Rest</span>}
                {planned.map((s) => {
                  const t = templates[s.templateId]
                  const kind = t?.kind ?? 'gym'
                  const status = shownStatus(s, logged[s.id])
                  const content = (
                    <>
                      <span className="day-item__meta">
                        <span className={`dot dot--${kind}`} />
                        <span className="day-item__slot">{s.slot.toUpperCase()} </span>
                        {slotTimes.time(s.date, s.slot)}
                      </span>
                      <span className="day-item__name">{t?.name ?? 'Unknown'}</span>
                      {checks[s.id] && (
                        <span className="day-item__check label" title="Checklist: Readiness, Meal / Caffeine, Results">
                          {checks[s.id].done}/3
                        </span>
                      )}
                      <StatusMark status={status} showLabel={false} />
                      {details[s.id] && <span className="day-item__detail">{details[s.id]}</span>}
                    </>
                  )
                  const cls = `day-item day-item--${kind} day-item--${status}`
                  return kind === 'mobility' ? (
                    <div key={s.id} className={cls}>
                      {content}
                    </div>
                  ) : (
                    <a key={s.id} className={cls} href={href({ name: 'log', plannedSessionId: s.id })}>
                      {content}
                    </a>
                  )
                })}
                {movedAway.map((s) => (
                  <span key={`ghost-${s.id}`} className="day-item day-item--ghost">
                    <span className="day-item__meta">{(s.movedFromSlot ?? s.slot).toUpperCase()}</span>
                    <span className="day-item__name">
                      {templates[s.templateId]?.name ?? 'Session'} → {dayShort(s.date)}
                    </span>
                  </span>
                ))}
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
