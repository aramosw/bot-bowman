import type { ReactNode } from 'react'
import type { SessionKind, Slot } from '../db/types'
import { useSlotTimes } from '../hooks/useSlotTimes'
import { returnSpot, spotLabel } from '../lib/calendarReturn'
import type { IsoDate } from '../lib/dates'
import { dayLong } from '../lib/dates'
import type { ShownStatus } from '../lib/status'
import { href } from '../routes'
import { KIND_LABEL } from './kinds'
import { WaterHeader } from './pool/Water'
import { StatusMark } from './StatusMark'

/** A part of the session (an exercise, a block, a test): filled once in, ringed while it's the one in hand. */
export interface ProgressBead {
  key: string
  state: 'done' | 'now' | 'open' | 'skipped'
}

interface Props {
  /** The session's planned day: the back link goes to the calendar view it was opened from. */
  date: IsoDate
  slot: Slot
  kind: SessionKind
  title: string
  status?: ShownStatus
  /** Added to the kind and time above the title. */
  note?: string
  beads?: ProgressBead[]
  /** The line beside the beads: where you are. */
  progress?: ReactNode
  children?: ReactNode
}

/** A logger's header on the water: back to the calendar, the session's kind and time, its name, and a bead a part. */
export function LoggerHeader({ date, slot, kind, title, status, note, beads, progress, children }: Props) {
  const slots = useSlotTimes()
  const spot = returnSpot(date)
  const time = slots.time(date, slot)
  const when = [KIND_LABEL[kind], `${dayLong(date)}${time ? ` ${time}` : ''}`, note].filter(Boolean).join(' · ')

  return (
    <WaterHeader
      className="logger-head"
      back={{ href: href({ name: 'calendar', ...spot }), label: spotLabel(spot) }}
      // A planned session needs no mark; done, partial, moved and the rest do.
      aside={status && status !== 'planned' ? <StatusMark status={status} /> : undefined}
      eyebrow={
        <>
          <i className={`float float--${kind} float--lit`} aria-hidden="true" />
          {when}
        </>
      }
      title={title}
    >
      {beads && beads.length > 0 && (
        <div className="water-progress">
          <span className="water-progress__rope" aria-hidden="true">
            {beads.map((b) => (
              <i
                key={b.key}
                className={`float float--${kind} ${b.state === 'now' ? 'float--done water-progress__now' : `float--${b.state}`}`}
              />
            ))}
          </span>
          <span>{progress}</span>
        </div>
      )}
      {children}
    </WaterHeader>
  )
}
