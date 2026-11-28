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
import { Icon, type IconName } from './Icon'

interface Props {
  block?: Block
  week: WeekPlan
  position?: WeekPosition
  isCurrentWeek: boolean
  countdown?: TestCountdown
  /** Links to the weeks either side; missing at the ends of the block. */
  prevHref?: string
  nextHref?: string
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
        <StepLink href={props.prevHref} label="Previous week" icon="chevronLeft" />
        <div className="week-nav__title">
          <h1 className={`week-title week-title--${week.type}`}>{weekLabel(week)}</h1>
          <p className="week-range">
            {formatRange(week.startDate, weekEnd(week))}
            {week.notes && <span className="week-note"> · {week.notes}</span>}
          </p>
        </div>
        <StepLink href={props.nextHref} label="Next week" icon="chevronRight" />
      </nav>

      <div className="week-header__meta">
        {countdown && <span className="pill">{countdownLabel(countdown)}</span>}
        {week.type === 'test' && (
          <a className="link-button" href={href({ name: 'tests', weekPlanId: week.id })}>
            Test results
          </a>
        )}
        {!isCurrentWeek && (
          <a className="link-button" href={href({ name: 'home' })}>
            Back to this week
          </a>
        )}
      </div>
    </header>
  )
}

function StepLink({ href: to, label, icon }: { href?: string; label: string; icon: IconName }) {
  if (!to) {
    return (
      <span className="icon-button icon-button--off" aria-disabled="true" aria-label={label}>
        <Icon name={icon} size={18} />
      </span>
    )
  }
  return (
    <a className="icon-button" href={to} aria-label={label}>
      <Icon name={icon} size={18} />
    </a>
  )
}
