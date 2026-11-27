import type { LoggedState, PlannedSession, SessionTemplate, WeekPlan } from '../db/types'
import type { DayFatigue } from '../lib/fatigue'
import type { TestChecklist } from '../lib/testChecklist'
import { sessionsByDay } from '../lib/calendar'
import { dayShort, formatDayMonth, type IsoDate } from '../lib/dates'
import { href } from '../routes'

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
}

/** Mon–Sun list on the phone; 7-column grid on the laptop (CSS switches at 900 px). */
export function WeekView({ week, sessions, templates, today, logged, fatigue = [], checks = {} }: Props) {
  const days = sessionsByDay(week, sessions)
  const levels = new Map(fatigue.map((f) => [f.date, f]))

  return (
    <section aria-labelledby="week-heading">
      <h2 id="week-heading" className="section-title">
        Week plan
      </h2>
      <ol className="week-view">
        {Object.entries(days).map(([date, slots]) => {
          const planned = (['am', 'pm'] as const).flatMap((slot) => slots[slot] ?? [])
          const movedAway = sessions.filter((s) => s.movedFromDate === date && s.date !== date)
          return (
            <li key={date} className={`day${date === today ? ' day--today' : ''}`}>
              <div className="day__label">
                <span className="day__name">{dayShort(date)}</span>
                <span className="day__date">{formatDayMonth(date)}</span>
                {levels.get(date) && levels.get(date)!.signals.length > 0 && (
                  <span
                    className={`level-dot level-dot--${levels.get(date)!.level}`}
                    title={`Fatigue ${levels.get(date)!.level}: ${levels.get(date)!.signals.length} signal(s)`}
                    aria-label={`Fatigue ${levels.get(date)!.level}`}
                  />
                )}
              </div>
              <div className="day__sessions">
                {planned.length === 0 && movedAway.length === 0 && <span className="day__rest">Rest</span>}
                {planned.map((s) => {
                  const t = templates[s.templateId]
                  const inProgress = logged[s.id] && logged[s.id].finishedAt === undefined
                  const status = inProgress && s.status === 'planned' ? 'in-progress' : s.status
                  const props = {
                    className: `chip chip--${t?.kind ?? 'gym'} chip--${status}`,
                    title: `${s.slot.toUpperCase()} · ${t?.name} · ${status.replace('-', ' ')}`,
                  }
                  const content = (
                    <>
                      <span className="chip__slot">{s.slot.toUpperCase()}</span>
                      <span className="chip__name">{t?.name ?? 'Unknown'}</span>
                      {checks[s.id] && (
                        <span className="chip__check" title="Checklist: readiness, meal / caffeine, results">
                          ✓{checks[s.id].done}/3
                        </span>
                      )}
                    </>
                  )
                  return t?.kind === 'gym' || t?.kind === 'swim' || t?.kind === 'test' ? (
                    <a key={s.id} {...props} href={href({ name: 'log', plannedSessionId: s.id })}>
                      {content}
                    </a>
                  ) : (
                    <div key={s.id} {...props}>
                      {content}
                    </div>
                  )
                })}
                {movedAway.map((s) => (
                  <span key={`ghost-${s.id}`} className="chip chip--ghost" title={`Moved to ${dayShort(s.date)} ${formatDayMonth(s.date)}`}>
                    <span className="chip__slot">{(s.movedFromSlot ?? s.slot).toUpperCase()}</span>
                    <span className="chip__name">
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
