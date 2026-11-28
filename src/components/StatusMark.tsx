import type { ShownStatus } from '../lib/status'
import { Icon } from './Icon'

const LABEL: Record<ShownStatus, string> = {
  planned: 'Planned',
  done: 'Done',
  partial: 'Partial',
  skipped: 'Skipped',
  moved: 'Moved',
  'in-progress': 'In Progress',
}

/** A session's state as a mark in a fixed-width slot (tick, ring, half ring…), so marks line up in a column. */
export function StatusMark({ status, showLabel = true }: { status: ShownStatus; showLabel?: boolean }) {
  return (
    <span className={`status status--${status}`}>
      <span className="status__mark" aria-hidden="true">
        {status === 'done' ? <Icon name="check" size={16} /> : <i />}
      </span>
      {showLabel ? <span>{LABEL[status]}</span> : <span className="visually-hidden">{LABEL[status]}</span>}
    </span>
  )
}
