import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from '../db/db'
import { moveBack, moveBlocker, moveSession } from '../db/logging'
import type { PlannedSession, Slot } from '../db/types'
import { weekDays } from '../lib/calendar'
import { dayShort, formatDayMonth } from '../lib/dates'

const SLOTS: Slot[] = ['am', 'pm']

/** DASH-9: "Moved from …" and, until the session is started, a day / slot picker within its week. */
export function MovePanel({ planned }: { planned: PlannedSession }) {
  const [open, setOpen] = useState(false)
  const [slot, setSlot] = useState<Slot>(planned.slot)
  const week = useLiveQuery(() => db.weekPlans.get(planned.weekPlanId), [planned.weekPlanId])
  // Re-checked whenever the planned row changes (status, date) or a log is started.
  const blocker = useLiveQuery(() => moveBlocker(planned), [planned], null)

  const moved = planned.movedFromDate !== undefined
  const from = moved ? `${dayShort(planned.movedFromDate!)} ${formatDayMonth(planned.movedFromDate!)} ${(planned.movedFromSlot ?? planned.slot).toUpperCase()}` : ''
  const canMove = blocker === undefined && !!week

  if (!moved && !canMove) return null

  return (
    <div className="move">
      <div className="move__line">
        {moved && <span className="muted">Moved from {from}</span>}
        {canMove && (
          <button
            className="link-button"
            aria-expanded={open}
            onClick={() => {
              setSlot(planned.slot)
              setOpen(!open)
            }}
          >
            {open ? 'Cancel move' : 'Move'}
          </button>
        )}
        {canMove && moved && !open && (
          <button className="link-button" onClick={() => moveBack(planned.id)}>
            Move back
          </button>
        )}
      </div>
      {open && week && (
        <div className="move__picker">
          <div className="chips" role="group" aria-label="Slot">
            {SLOTS.map((s) => (
              <button key={s} className={`rpe__button${slot === s ? ' rpe__button--on' : ''}`} aria-pressed={slot === s} onClick={() => setSlot(s)}>
                {s.toUpperCase()}
              </button>
            ))}
          </div>
          <div className="move__days" role="group" aria-label="Move to day">
            {weekDays(week).map((d) => {
              const here = d === planned.date && slot === planned.slot
              return (
                <button
                  key={d}
                  className={`move__day${here ? ' move__day--here' : ''}`}
                  disabled={here}
                  onClick={async () => {
                    await moveSession(planned.id, d, slot)
                    setOpen(false)
                  }}
                >
                  <span className="move__dayname">{dayShort(d)}</span>
                  <span className="muted">{formatDayMonth(d)}</span>
                </button>
              )
            })}
          </div>
          <p className="muted move__hint">Moves stay within this week. Pick the slot, then the day.</p>
        </div>
      )}
    </div>
  )
}
