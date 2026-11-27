import { TodaySection } from './components/TodaySection'
import { WeekHeader } from './components/WeekHeader'
import { WeekView } from './components/WeekView'
import { useDashboard } from './hooks/useDashboard'

export default function App() {
  const d = useDashboard()

  if (d.seedError) return <main className="app"><p className="banner">Couldn't load the plan: {d.seedError}</p></main>
  if (d.loading || !d.week) return <main className="app"><p className="muted">Loading…</p></main>

  return (
    <main className="app">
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
      {d.isCurrentWeek && d.position === 'within' && (
        <TodaySection date={d.today} sessions={d.sessions} templates={d.templates} />
      )}
      <WeekView week={d.week} sessions={d.sessions} templates={d.templates} today={d.today} />
    </main>
  )
}
