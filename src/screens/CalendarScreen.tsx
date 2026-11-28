import { CalendarHeader } from '../components/CalendarHeader'
import { DaySessions } from '../components/DaySessions'
import { FatiguePanel } from '../components/FatiguePanel'
import { LoadPanel } from '../components/LoadPanel'
import { ReadinessCard } from '../components/ReadinessCard'
import { ReadinessPrompt } from '../components/ReadinessPrompt'
import { TestChecklist } from '../components/TestChecklist'
import { WeekView } from '../components/WeekView'
import { useDashboard } from '../hooks/useDashboard'
import { useFatigue } from '../hooks/useFatigue'
import { useTestChecklist } from '../hooks/useTestChecklist'
import { blockRange, clampDate, weekDays, type CalendarView } from '../lib/calendar'
import { dayShort, formatDayMonth, type IsoDate } from '../lib/dates'
import { href } from '../routes'

/** Views on offer in the switch. */
const VIEWS: CalendarView[] = ['day', 'week']

interface Props {
  view?: CalendarView
  /** Anchor date; today when not given. */
  date?: IsoDate
}

/** The calendar (S1): Day, Week and Month views of the block with shared navigation. Opens on this week. */
export function CalendarScreen({ view = 'week', date }: Props) {
  const d = useDashboard(date)
  const fatigue = useFatigue(d.week ? weekDays(d.week) : [], d.today)
  const checks = useTestChecklist(d.week, d.sessions, d.templates)

  if (d.loading || !d.week) return <p className="muted">Loading…</p>
  const shown = VIEWS.includes(view) ? view : 'week'
  const range = blockRange(d.weeks)
  const anchor = range ? clampDate(date ?? d.today, range) : (date ?? d.today)
  const started = d.week.startDate <= d.today

  const unplanned = (
    <div className="button-row">
      <a className="button" href={href({ name: 'newLog' })}>
        + Unplanned or past session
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
        week={d.week}
        position={d.position}
      />

      {shown === 'day' && (
        <div className="day-view">
          <ReadinessCard date={anchor} today={d.today} fatigue={fatigue?.days.find((f) => f.date === anchor)} />
          <DaySessions
            date={anchor}
            title="Sessions"
            sessions={d.sessions}
            templates={d.templates}
            templateExercises={d.templateExercises}
            templateSwimSets={d.templateSwimSets}
            exercises={d.exercises}
            logged={d.logged}
          />
          {unplanned}
        </div>
      )}

      {shown === 'week' && (
        <>
          {d.isCurrentWeek && <ReadinessPrompt date={d.today} />}
          {d.week.type === 'test' && checks && (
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
              exercises={d.exercises}
              logged={d.logged}
            />
          )}
          <WeekView
            week={d.week}
            sessions={d.sessions}
            templates={d.templates}
            today={d.today}
            logged={d.logged}
            fatigue={fatigue?.days}
            checks={checks}
          />
          {unplanned}
          {started && (
            <div className="dashboard-panels">
              {fatigue && <FatiguePanel view={fatigue} />}
              <LoadPanel weekStart={d.week.startDate} today={d.today} isCurrentWeek={d.isCurrentWeek} />
            </div>
          )}
        </>
      )}
    </>
  )
}
