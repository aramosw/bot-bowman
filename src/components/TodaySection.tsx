import type { Exercise, LoggedState, PlannedSession, SessionTemplate, TemplateExercise, TemplateSwimSet } from '../db/types'
import { useCarryForward } from '../hooks/useCarryForward'
import { dayShort, formatDayMonth, type IsoDate } from '../lib/dates'
import { prescriptionLines } from '../lib/prescription'
import { swimLines } from '../lib/swimPlan'
import { batteryLine } from '../lib/testBattery'
import { SessionCard } from './SessionCard'

interface Props {
  date: IsoDate
  sessions: PlannedSession[]
  templates: Record<string, SessionTemplate>
  templateExercises: TemplateExercise[]
  templateSwimSets: TemplateSwimSet[]
  exercises: Record<string, Exercise>
  logged: Record<string, LoggedState>
}

export function TodaySection({ date, sessions, templates, templateExercises, templateSwimSets, exercises, logged }: Props) {
  const todays = sessions
    .filter((s) => s.date === date)
    .sort((a, b) => a.slot.localeCompare(b.slot))

  const todaysItems = templateExercises.filter((i) => todays.some((s) => s.templateId === i.templateId))
  const carry = useCarryForward(
    todaysItems.map((i) => i.exerciseId),
    date,
  )

  return (
    <section className="today" aria-labelledby="today-heading">
      <h2 id="today-heading" className="section-title">
        Today · {dayShort(date)} {formatDayMonth(date)}
      </h2>
      {todays.length === 0 ? (
        <p className="rest-card">Rest day</p>
      ) : (
        <div className="today__cards">
          {todays.map((s) => {
            const notes = todaysItems
              .filter((i) => i.templateId === s.templateId)
              .sort((a, b) => a.order - b.order)
              .flatMap((i) => (carry[i.exerciseId] ?? []).map((n) => `${exercises[i.exerciseId]?.name}: ${n}`))
            return (
              <SessionCard
                key={s.id}
                session={s}
                template={templates[s.templateId]}
                lines={
                  templates[s.templateId]?.kind === 'swim'
                    ? swimLines(s, templateSwimSets)
                    : templates[s.templateId]?.kind === 'test'
                      ? [batteryLine(templates[s.templateId].code)]
                      : prescriptionLines(s, templateExercises, exercises)
                }
                notes={notes}
                logged={logged[s.id]}
              />
            )
          })}
        </div>
      )}
    </section>
  )
}
