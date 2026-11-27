import type { Exercise, PlannedSession, SessionTemplate, TemplateExercise } from '../db/types'
import { prescriptionLines } from '../lib/prescription'
import { dayShort, formatDayMonth, type IsoDate } from '../lib/dates'
import { SessionCard } from './SessionCard'

interface Props {
  date: IsoDate
  sessions: PlannedSession[]
  templates: Record<string, SessionTemplate>
  templateExercises: TemplateExercise[]
  exercises: Record<string, Exercise>
}

export function TodaySection({ date, sessions, templates, templateExercises, exercises }: Props) {
  const todays = sessions
    .filter((s) => s.date === date)
    .sort((a, b) => a.slot.localeCompare(b.slot))

  return (
    <section className="today" aria-labelledby="today-heading">
      <h2 id="today-heading" className="section-title">
        Today · {dayShort(date)} {formatDayMonth(date)}
      </h2>
      {todays.length === 0 ? (
        <p className="rest-card">Rest day</p>
      ) : (
        <div className="today__cards">
          {todays.map((s) => (
            <SessionCard
              key={s.id}
              session={s}
              template={templates[s.templateId]}
              lines={prescriptionLines(s, templateExercises, exercises)}
            />
          ))}
        </div>
      )}
    </section>
  )
}
