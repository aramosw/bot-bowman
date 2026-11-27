import type { Block, WeekPlan } from '../db/types'
import {
  countdownLabel,
  weekEnd,
  weekLabel,
  type TestCountdown,
  type WeekPosition,
} from '../lib/calendar'
import { dayShort, formatDayMonth, formatRange } from '../lib/dates'
import { href } from '../routes'

interface Props {
  block?: Block
  week: WeekPlan
  position?: WeekPosition
  isCurrentWeek: boolean
  countdown?: TestCountdown
  canPrev: boolean
  canNext: boolean
  onPrev: () => void
  onNext: () => void
  onThisWeek: () => void
}

export function WeekHeader(props: Props) {
  const { block, week, position, isCurrentWeek, countdown } = props

  return (
    <header className="week-header">
      {block && <p className="block-name">{block.name}</p>}

      {position === 'before' && block && (
        <p className="banner">
          Baseline tests start {dayShort(block.startDate)} {formatDayMonth(block.startDate)}
        </p>
      )}
      {position === 'after' && block && <p className="banner">{block.name} complete</p>}

      <nav className="week-nav" aria-label="Week navigation">
        <button
          className="icon-button"
          onClick={props.onPrev}
          disabled={!props.canPrev}
          aria-label="Previous week"
        >
          ‹
        </button>
        <div className="week-nav__title">
          <h1 className={`week-title week-title--${week.type}`}>{weekLabel(week)}</h1>
          <p className="week-range">
            {formatRange(week.startDate, weekEnd(week))}
            {week.notes && <span className="week-note"> · {week.notes}</span>}
          </p>
        </div>
        <button
          className="icon-button"
          onClick={props.onNext}
          disabled={!props.canNext}
          aria-label="Next week"
        >
          ›
        </button>
      </nav>

      <div className="week-header__meta">
        {countdown && <span className="pill">{countdownLabel(countdown)}</span>}
        {week.type === 'test' && (
          <a className="link-button" href={href({ name: 'tests', weekPlanId: week.id })}>
            Test results
          </a>
        )}
        {!isCurrentWeek && (
          <button className="link-button" onClick={props.onThisWeek}>
            Back to this week
          </button>
        )}
      </div>
    </header>
  )
}
