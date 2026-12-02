import { Fragment } from 'react'
import { useSlotTimes } from '../hooks/useSlotTimes'
import { shownStatus } from '../lib/status'
import type { Exercise, LoggedState, PlannedSession, SessionTemplate, TemplateExercise, TemplateSwimSet, TemplateTest } from '../db/types'
import { useCarryForward } from '../hooks/useCarryForward'
import { dayShort, formatDayMonth, type IsoDate } from '../lib/dates'
import { prescriptionLines } from '../lib/prescription'
import { swimLines } from '../lib/swimPlan'
import { testsLine } from '../lib/testBattery'
import { SessionCard } from './SessionCard'

interface Props {
  date: IsoDate
  /** Section heading, e.g. "Today · Wed 9 Dec". */
  title: string
  /** The week's planned sessions; this picks the ones on `date`. */
  sessions: PlannedSession[]
  templates: Record<string, SessionTemplate>
  templateExercises: TemplateExercise[]
  templateSwimSets: TemplateSwimSet[]
  templateTests: TemplateTest[]
  exercises: Record<string, Exercise>
  logged: Record<string, LoggedState>
  /** The Day view: the day as a lane, each session at its time on a dashed rope. */
  lane?: boolean
}

/** One day's session cards (DASH-3), with carry-forward notes, and a line for sessions moved away. */
export function DaySessions({ date, title, sessions, templates, templateExercises, templateSwimSets, templateTests, exercises, logged, lane = false }: Props) {
  const slotTimes = useSlotTimes()
  const todays = sessions.filter((s) => s.date === date).sort((a, b) => a.slot.localeCompare(b.slot))
  const movedAway = sessions.filter((s) => s.movedFromDate === date && s.date !== date)

  const todaysItems = templateExercises.filter((i) => todays.some((s) => s.templateId === i.templateId))
  const carry = useCarryForward(
    todaysItems.map((i) => i.exerciseId),
    date,
  )

  return (
    <section className="day-sessions" aria-label={title}>
      <h2 className="section-title">{title}</h2>
      {todays.length === 0 ? (
        <p className="rest-card">Rest Day</p>
      ) : (
        <div className={lane ? 'day-lane' : 'day-sessions__cards'}>
          {todays.map((s) => {
            const notes = todaysItems
              .filter((i) => i.templateId === s.templateId)
              .sort((a, b) => a.order - b.order)
              .flatMap((i) => (carry[i.exerciseId] ?? []).map((n) => `${exercises[i.exerciseId]?.name}: ${n}`))
            const kind = templates[s.templateId]?.kind
            const card = (
              <SessionCard
                key={s.id}
                session={s}
                template={templates[s.templateId]}
                lines={
                  kind === 'swim'
                    ? swimLines(s, templateSwimSets)
                    : kind === 'test'
                      ? [testsLine(templateTests, s.templateId)]
                      : prescriptionLines(s, templateExercises, exercises)
                }
                notes={notes}
                logged={logged[s.id]}
              />
            )
            if (!lane) return card
            const status = shownStatus(s, logged[s.id])
            return (
              <Fragment key={s.id}>
                <div className="day-lane__when">
                  <b>{slotTimes.time(s.date, s.slot)}</b>
                  <i className={`float float--${kind ?? 'gym'} float--${status}`} aria-hidden="true" />
                </div>
                {card}
              </Fragment>
            )
          })}
        </div>
      )}
      {movedAway.map((s) => (
        <p key={s.id} className="muted day-sessions__moved">
          {templates[s.templateId]?.name ?? 'Session'} moved to {dayShort(s.date)} {formatDayMonth(s.date)}
        </p>
      ))}
    </section>
  )
}
