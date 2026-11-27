import { FatiguePanel } from '../components/FatiguePanel'
import { LoadPanel } from '../components/LoadPanel'
import { ReadinessPrompt } from '../components/ReadinessPrompt'
import { TodaySection } from '../components/TodaySection'
import { WeekHeader } from '../components/WeekHeader'
import { WeekView } from '../components/WeekView'
import { useDashboard } from '../hooks/useDashboard'
import { useFatigue } from '../hooks/useFatigue'
import { weekDays } from '../lib/calendar'
import { href } from '../routes'

export function Dashboard() {
  const d = useDashboard()
  const fatigue = useFatigue(d.week ? weekDays(d.week) : [], d.today)

  if (d.loading || !d.week) return <p className="muted">Loading…</p>
  const started = d.week.startDate <= d.today

  return (
    <>
      <WeekHeader
        block={d.block}
        week={d.week}
        position={d.position}
        isCurrentWeek={d.isCurrentWeek}
        countdown={d.countdown}
        canPrev={d.canPrev}
        canNext={d.canNext}
        onPrev={d.prev}
        onNext={d.next}
        onThisWeek={d.goToCurrent}
      />
      {d.isCurrentWeek && <ReadinessPrompt date={d.today} />}
      {d.isCurrentWeek && d.position === 'within' && (
        <TodaySection
          date={d.today}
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
      />
      <div className="button-row">
        <a className="button" href={href({ name: 'newLog' })}>
          + Unplanned or past session
        </a>
      </div>
      {started && (
        <div className="dashboard-panels">
          {fatigue && <FatiguePanel view={fatigue} />}
          <LoadPanel weekStart={d.week.startDate} today={d.today} isCurrentWeek={d.isCurrentWeek} />
        </div>
      )}
    </>
  )
}
