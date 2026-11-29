import type { Block, WeekPlan } from '../db/types'
import {
  blockRange,
  calendarRange,
  canStep,
  countdownLabel,
  nextTestWeek,
  periodEnd,
  periodStart,
  stepPeriod,
  switchView,
  weekEnd,
  weekLabel,
  weekMeta,
  type CalendarView,
  type WeekPosition,
} from '../lib/calendar'
import {
  dayLong,
  dayShort,
  formatDayMonth,
  formatDayMonthLong,
  formatRange,
  monthName,
  monthOf,
  yearOf,
  type IsoDate,
} from '../lib/dates'
import { href } from '../routes'
import { Icon, type IconName } from './Icon'

const VIEW_LABEL: Record<CalendarView, string> = { day: 'Day', week: 'Week', month: 'Month' }
const STEP_LABEL: Record<CalendarView, string> = { day: 'day', week: 'week', month: 'month' }

interface Props {
  view: CalendarView
  /** The date the view is anchored on (a week's Monday, a month's 1st). */
  date: IsoDate
  today: IsoDate
  /** Views offered in the switch. */
  views: CalendarView[]
  weeks: WeekPlan[]
  block?: Block
  /** The week containing `date`. */
  week?: WeekPlan
  /** Where today sits relative to the block. */
  position?: WeekPosition
}

const link = (view: CalendarView, date: IsoDate) => href({ name: 'calendar', view, date })

/** Shared navigation for the Day, Week and Month views: switch, step arrows, Today, title. */
export function CalendarHeader({ view, date, today, views, weeks, block, week, position }: Props) {
  // The block, stretched to take in today: before the block you can still see today's (empty) week.
  const range = calendarRange(weeks, today)
  const planRange = blockRange(weeks)
  const step = (delta: number) =>
    range && canStep(view, date, delta, range) ? link(view, stepPeriod(view, date, delta)) : undefined
  const showsToday = today >= periodStart(view, date) && today <= periodEnd(view, date)
  const countdown = nextTestWeek(weeks, today)

  let kicker: string
  let title: string
  let sub: string | undefined
  if (view === 'day') {
    kicker = `${dayLong(date)}${date === today ? ' · Today' : ''}`
    title = formatDayMonthLong(date)
    if (yearOf(date) !== yearOf(today)) sub = String(yearOf(date))
  } else if (view === 'week' && week) {
    kicker = [block?.name, formatRange(week.startDate, weekEnd(week)), week.notes].filter(Boolean).join(' · ')
    title = `Week ${week.weekNo}`
  } else if (view === 'week') {
    // A week outside the block: its dates, and which side of the block it's on.
    kicker = formatRange(periodStart('week', date), periodEnd('week', date))
    const before = !planRange || date < planRange.start
    title = block ? `${before ? 'Before' : 'After'} ${block.name}` : 'No Plan'
  } else {
    const inMonth = weeks.filter((w) => monthOf(w.startDate) === monthOf(date) || monthOf(weekEnd(w)) === monthOf(date))
    const lo = Math.min(...inMonth.map((w) => w.weekNo))
    const hi = Math.max(...inMonth.map((w) => w.weekNo))
    const span = inMonth.length === 0 ? undefined : lo === hi ? `Week ${lo}` : `Weeks ${lo}–${hi}`
    kicker = [block?.name, span].filter(Boolean).join(' · ')
    title = monthName(monthOf(date))
    sub = String(yearOf(date))
  }

  return (
    // The whole header stays at the top of the screen; the view below scrolls and changes under it.
    <header className={`cal-head cal-head--${view}`}>
      <div className="cal-head__controls">
        {views.length > 1 && (
          <nav className="segmented segmented--inline" aria-label="Calendar view">
            {views.map((v) => (
              <a
                key={v}
                href={link(v, switchView(view, date, today, range))}
                className={`segmented__button${v === view ? ' segmented__button--on' : ''}`}
                aria-current={v === view ? 'page' : undefined}
              >
                {VIEW_LABEL[v]}
              </a>
            ))}
          </nav>
        )}
        <span className="cal-head__steps">
          {!showsToday && (
            <a className="button cal-head__today" href={link(view, today)}>
              Today
            </a>
          )}
          <StepLink href={step(-1)} label={`Previous ${STEP_LABEL[view]}`} icon="chevronLeft" />
          <StepLink href={step(1)} label={`Next ${STEP_LABEL[view]}`} icon="chevronRight" />
        </span>
      </div>

      {position === 'before' && block && (
        <p className="banner cal-head__banner">
          {block.name} starts {dayShort(block.startDate)} {formatDayMonth(block.startDate)}
        </p>
      )}
      {position === 'after' && block && <p className="banner cal-head__banner">{block.name} complete</p>}

      <div className="cal-head__title">
        <p className="label">{kicker}</p>
        <h1 className="display cal-head__name">
          {title}
          {sub && <span className="cal-head__sub"> {sub}</span>}
        </h1>
      </div>
      {view !== 'month' && week && (
        <div className="cal-head__week">
          <div className="cal-head__meta">
            <span className="label label--ink">{weekMeta(week)}</span>
            {countdown && <span className="label">{countdownLabel(countdown)}</span>}
          </div>
          <BlockStrip weeks={weeks} shown={week} today={today} />
        </div>
      )}
    </header>
  )
}

/** The block's weeks as a strip of bars: test and deload weeks tinted, the week on show in ink. Each links to its week. */
function BlockStrip({ weeks, shown, today }: { weeks: WeekPlan[]; shown: WeekPlan; today: IsoDate }) {
  const sorted = [...weeks].sort((a, b) => a.startDate.localeCompare(b.startDate))
  return (
    <nav className="block-strip" aria-label="Weeks of the block" style={{ gridTemplateColumns: `repeat(${sorted.length}, minmax(0, 1fr))` }}>
      {sorted.map((w) => {
        const cls = [
          'block-strip__week',
          `block-strip__week--${w.type}`,
          w.id === shown.id && 'is-shown',
          weekEnd(w) < today && 'is-past',
        ]
          .filter(Boolean)
          .join(' ')
        return (
          <a key={w.id} className={cls} href={link('week', w.startDate)} aria-label={weekLabel(w)} aria-current={w.id === shown.id ? 'true' : undefined}>
            <i />
          </a>
        )
      })}
    </nav>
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
