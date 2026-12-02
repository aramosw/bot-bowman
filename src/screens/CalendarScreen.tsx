import { useEffect, useRef } from 'react'
import { CalendarHeader } from '../components/CalendarHeader'
import { Icon } from '../components/Icon'
import { DaySessions } from '../components/DaySessions'
import { FatiguePanel } from '../components/FatiguePanel'
import { LoadPanel } from '../components/LoadPanel'
import { MonthView } from '../components/MonthView'
import { NoPlan } from '../components/NoPlan'
import { PendingProposals } from '../components/PendingProposals'
import { ReadinessCard } from '../components/ReadinessCard'
import { ReadinessPrompt } from '../components/ReadinessPrompt'
import { TestChecklist } from '../components/TestChecklist'
import { WeekView } from '../components/WeekView'
import { useDashboard } from '../hooks/useDashboard'
import { useFatigue } from '../hooks/useFatigue'
import { useMonth } from '../hooks/useMonth'
import { usePeriodMotion } from '../hooks/usePeriodMotion'
import { useTestChecklist } from '../hooks/useTestChecklist'
import {
  blockRange,
  calendarRange,
  clampDate,
  countdownLabel,
  emptyWeek,
  nextTestWeek,
  periodStart,
  weekDays,
  type CalendarView,
} from '../lib/calendar'
import { rememberCalendar } from '../lib/calendarReturn'
import { dayLong, dayShort, formatDayMonth, formatDayMonthLong, monthOf, type IsoDate } from '../lib/dates'
import { prescriptionLines } from '../lib/prescription'
import { swimLines } from '../lib/swimPlan'
import { testsLine } from '../lib/testBattery'
import { href } from '../routes'

/** Views on offer in the switch. */
const VIEWS: CalendarView[] = ['day', 'week', 'month']

interface Props {
  view?: CalendarView
  /** Anchor date; today when not given. */
  date?: IsoDate
}

/** The calendar (S1): Day, Week and Month views of the block with shared navigation. Opens on this week. */
export function CalendarScreen({ view = 'week', date }: Props) {
  const d = useDashboard(date)
  const range = calendarRange(d.weeks, d.today)
  const anchor = range ? clampDate(date ?? d.today, range) : (date ?? d.today)
  const shown = VIEWS.includes(view) ? view : 'week'
  // Outside the block (e.g. the days before it starts) the week is shown with its real dates and no sessions.
  const week = d.week ?? emptyWeek(anchor)
  const fatigue = useFatigue(weekDays(week), d.today)
  const checks = useTestChecklist(d.week, d.sessions, d.templates)
  const month = useMonth(shown === 'month' ? monthOf(anchor) : undefined, d.weeks)
  const body = useRef<HTMLDivElement>(null)
  usePeriodMotion(body, shown, periodStart(shown, anchor))
  // A session opened from here goes back to this view (Day, Week or Month).
  useEffect(() => rememberCalendar({ view: shown, date: periodStart(shown, anchor) }), [shown, anchor])

  const nextTest = nextTestWeek(d.weeks, d.today)

  if (d.loading) return <p className="muted">Loading…</p>
  if (d.blocks.length === 0 && Object.keys(d.templates).length === 0) return <NoPlan />

  // One line of contents per session for the laptop week grid.
  const details: Record<string, string> = {}
  for (const s of d.sessions) {
    const t = d.templates[s.templateId]
    if (t?.kind === 'swim') {
      const lines = swimLines(s, d.templateSwimSets).filter((l) => !l.startsWith('+'))
      details[s.id] = lines.length ? lines.join(' · ') : 'Exercises not set yet'
    } else if (t?.kind === 'test') {
      details[s.id] = testsLine(d.templateTests, t.id)
    } else if (t?.kind === 'gym') {
      const n = prescriptionLines(s, d.templateExercises, d.exercises).length
      details[s.id] = n ? `${n} exercise${n === 1 ? '' : 's'}` : 'Exercises not set yet'
    }
  }

  // Fatigue and load for the week on show, beside the Day and Week views (below them on narrower screens).
  const panels = (
    <>
      <PendingProposals />
      {fatigue && <FatiguePanel view={fatigue} />}
      <LoadPanel weekStart={week.startDate} today={d.today} isCurrentWeek={d.isCurrentWeek} />
    </>
  )

  const unplanned = (
    <div className="button-row">
      <a className="button" href={href({ name: 'newLog' })}>
        + Unplanned or Past Session
      </a>
    </div>
  )

  return (
    <>
      <CalendarHeader
        view={shown}
        date={anchor}
        today={d.today}
        views={VIEWS}
        weeks={d.weeks}
        block={d.block}
        blocks={d.blocks}
        week={d.week}
        position={d.position}
      />

      <div className="cal-body" ref={body}>
        {shown === 'day' && (
          <div className="cal-layout">
            <div className="cal-layout__main">
              <DaySessions
                date={anchor}
                title="The Day"
                lane
                sessions={d.sessions}
                templates={d.templates}
                templateExercises={d.templateExercises}
                templateSwimSets={d.templateSwimSets}
                templateTests={d.templateTests}
                exercises={d.exercises}
                logged={d.logged}
              />
              {unplanned}
            </div>
            <aside className="cal-layout__rail" aria-label="Readiness, fatigue and load">
              <ReadinessCard date={anchor} today={d.today} fatigue={fatigue?.days.find((f) => f.date === anchor)} />
              {panels}
            </aside>
          </div>
        )}

        {shown === 'month' &&
          (month ? (
            <div className="month-layout">
              <MonthView
                month={monthOf(anchor)}
                today={d.today}
                rows={month.rows}
                weeks={d.weeks}
                range={blockRange(d.weeks)}
                byDate={month.byDate}
                templates={d.templates}
                logged={month.logged}
              />
              {nextTest && (
                <a className="card link-card" href={href({ name: 'tests', weekPlanId: nextTest.week.id })}>
                  <span className="month__bead month__bead--test link-card__bead" aria-hidden="true">
                    T
                  </span>
                  <span className="link-card__text">
                    <b>{countdownLabel(nextTest)}</b>
                    <span>
                      From {dayLong(nextTest.week.startDate)} {formatDayMonthLong(nextTest.week.startDate)}
                    </span>
                  </span>
                  <Icon name="chevronRight" size={18} />
                </a>
              )}
            </div>
          ) : (
            <p className="muted">Loading…</p>
          ))}

        {shown === 'week' && (
          <div className="cal-layout">
            <div className="cal-layout__main">
              {d.week?.type === 'test' && checks && (
                <TestChecklist weekPlanId={d.week.id} sessions={d.sessions} templates={d.templates} checks={checks} logged={d.logged} />
              )}
              {d.isCurrentWeek && d.position === 'within' && (
                <DaySessions
                  date={d.today}
                  title={`Today · ${dayShort(d.today)} ${formatDayMonth(d.today)}`}
                  sessions={d.sessions}
                  templates={d.templates}
                  templateExercises={d.templateExercises}
                  templateSwimSets={d.templateSwimSets}
                  templateTests={d.templateTests}
                  exercises={d.exercises}
                  logged={d.logged}
                />
              )}
              <WeekView
                week={week}
                sessions={d.sessions}
                templates={d.templates}
                today={d.today}
                logged={d.logged}
                fatigue={fatigue?.days}
                checks={checks}
                details={details}
              />
              {unplanned}
            </div>
            <aside className="cal-layout__rail" aria-label="This week">
              {d.isCurrentWeek && <ReadinessPrompt date={d.today} />}
              {panels}
            </aside>
          </div>
        )}
      </div>
    </>
  )
}
