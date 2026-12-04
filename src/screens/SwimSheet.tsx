import { useLiveQuery } from 'dexie-react-hooks'
import { Wordmark } from '../components/Wordmark'
import { db } from '../db/db'
import { useSlotTimes } from '../hooks/useSlotTimes'
import { dayLong, formatDayMonthLong, yearOf } from '../lib/dates'
import { sheetDistance, sheetRows, sheetWeekLabel } from '../lib/swimSheet'
import { href } from '../routes'

/** SWIM-9: one planned swim as a black-on-white A4 sheet, this week's changes applied, to print or save as a PDF. */
export function SwimSheet({ plannedSessionId }: { plannedSessionId: string }) {
  const slots = useSlotTimes()
  const data = useLiveQuery(async () => {
    const planned = await db.plannedSessions.get(plannedSessionId)
    if (!planned) return { planned: undefined }
    const [template, sets, week] = await Promise.all([
      db.sessionTemplates.get(planned.templateId),
      db.templateSwimSets.where('templateId').equals(planned.templateId).toArray(),
      db.weekPlans.get(planned.weekPlanId),
    ])
    const block = week ? await db.blocks.get(week.blockId) : undefined
    return { planned, template, sets, week, block }
  }, [plannedSessionId])

  if (!data) return <p className="muted swim-sheet-page">Loading…</p>
  const { planned } = data
  if (!planned) {
    return (
      <div className="swim-sheet-page">
        <p>This session isn&apos;t in the plan any more.</p>
        <a className="button" href={href({ name: 'home' })}>
          Back
        </a>
      </div>
    )
  }
  const { template, sets = [], week, block } = data
  const rows = sheetRows(planned, sets)
  // Back to the swim itself (its logger), wherever the sheet was opened from.
  const back = href({ name: 'log', plannedSessionId: planned.id })

  return (
    <div className="swim-sheet-page">
      <div className="swim-sheet__toolbar">
        <a className="button" href={back}>
          Back
        </a>
        <button className="button button--primary" onClick={() => window.print()}>
          Print / Save as PDF
        </button>
      </div>
      <article className="swim-sheet">
        <header className="swim-sheet__head">
          <span className="swim-sheet__logo">
            <Wordmark />
          </span>
          <div>
            <h1 className="swim-sheet__title">{template?.name ?? 'Swim Session'}</h1>
            <p className="swim-sheet__when">
              {dayLong(planned.date)} {formatDayMonthLong(planned.date)} {yearOf(planned.date)} · {slots.time(planned.date, planned.slot)}
            </p>
            <p className="swim-sheet__meta">
              {[sheetWeekLabel(block, week), `≈ ${sheetDistance(planned, sets).toLocaleString('en-GB')} m`].filter(Boolean).join(' · ')}
            </p>
          </div>
        </header>
        {rows.length === 0 ? (
          <p>No sets planned.</p>
        ) : (
          <div className="swim-sheet__scroll">
          <table className="swim-sheet__table">
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">Block</th>
                <th scope="col">Set</th>
                <th scope="col">@ / Rest</th>
                <th scope="col">Target</th>
                <th scope="col">Description</th>
                <th scope="col" className="swim-sheet__times">Times</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>{r.no}</td>
                  <td>
                    {r.type}
                    {r.thisWeek && <span className="swim-sheet__week"> This Week</span>}
                  </td>
                  <td className="swim-sheet__set">{r.set}</td>
                  <td>{r.rest}</td>
                  <td>{r.target}</td>
                  <td>{r.description}</td>
                  <td className="swim-sheet__times" />
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}
      </article>
    </div>
  )
}
