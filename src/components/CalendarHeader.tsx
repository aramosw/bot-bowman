import type { Block, WeekPlan } from '../db/types'
import {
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
  weekAt,
  weekMeta,
  type CalendarView,
  type WeekPosition,
} from '../lib/calendar'
import {
  addMonths,
  daysBetween,
  dayLong,
  dayShort,
  formatDayMonth,
  formatDayMonthLong,
  firstOfMonth,
  formatRange,
  lastOfMonth,
  mondayOf,
  monthName,
  monthOf,
  yearOf,
  type IsoDate,
} from '../lib/dates'
import { lastWeekNo, nextBlockAfter, previousBlockBefore, weeksOf } from '../lib/blocks'
import { href } from '../routes'
import type { CSSProperties } from 'react'
import { Icon, type IconName } from './Icon'
import { WaterHeader } from './pool/Water'

const VIEW_LABEL: Record<CalendarView, string> = { day: 'Day', week: 'Week', month: 'Month' }
const STEP_LABEL: Record<CalendarView, string> = { day: 'day', week: 'week', month: 'month' }

interface Props {
  view: CalendarView
  /** The date the view is anchored on (a week's Monday, a month's 1st). */
  date: IsoDate
  today: IsoDate
  /** Views offered in the switch. */
  views: CalendarView[]
  /** Every block's weeks. */
  weeks: WeekPlan[]
  /** The block of the week on show, if any. */
  block?: Block
  blocks: Block[]
  /** The week containing `date`. */
  week?: WeekPlan
  /** Where today sits against the plan's weeks. */
  position?: WeekPosition
}

const link = (view: CalendarView, date: IsoDate) => href({ name: 'calendar', view, date })

/** Shared navigation for the Day, Week and Month views: switch, step arrows, Today, title. */
export function CalendarHeader({ view, date, today, views, weeks, block, blocks, week, position }: Props) {
  // The plan, stretched to take in today: before or after it you can still see today's (empty) week.
  const range = calendarRange(weeks, today)
  const step = (delta: number) =>
    range && canStep(view, date, delta, range) ? link(view, stepPeriod(view, date, delta)) : undefined
  const showsToday = today >= periodStart(view, date) && today <= periodEnd(view, date)
  const countdown = nextTestWeek(weeks, today)

  // The title says where the period sits from today (This Week, Tomorrow); the line between the
  // arrows gives its dates.
  let kicker: string | undefined
  let title: string
  let period: string
  if (view === 'day') {
    const away = daysBetween(today, date)
    title = away === 0 ? 'Today' : away === 1 ? 'Tomorrow' : away === -1 ? 'Yesterday' : dayLong(date)
    period = `${dayLong(date)} ${formatDayMonthLong(date)}${yearOf(date) !== yearOf(today) ? ` ${yearOf(date)}` : ''}`
    kicker = week ? [block?.name, weekMeta(week, lastWeekNo(weeks, week.blockId))].filter(Boolean).join(' · ') : undefined
  } else if (view === 'week' && week) {
    const away = Math.round(daysBetween(mondayOf(today), week.startDate) / 7)
    title = away === 0 ? 'This Week' : away === 1 ? 'Next Week' : away === -1 ? 'Last Week' : `Week ${week.weekNo}`
    period = formatRange(week.startDate, weekEnd(week))
    kicker = [block?.name, weekMeta(week, lastWeekNo(weeks, week.blockId))].filter(Boolean).join(' · ')
  } else if (view === 'week') {
    // A week outside every block: its dates, and the block it comes before (or after).
    const next = nextBlockAfter(blocks, date)
    const previous = previousBlockBefore(blocks, date)
    title = next ? `Before ${next.name}` : previous ? `After ${previous.name}` : 'No Plan'
    period = formatRange(periodStart('week', date), periodEnd('week', date))
  } else {
    const inMonth = weeks.filter((w) => monthOf(w.startDate) === monthOf(date) || monthOf(weekEnd(w)) === monthOf(date))
    const lo = Math.min(...inMonth.map((w) => w.weekNo))
    const hi = Math.max(...inMonth.map((w) => w.weekNo))
    const names = blocks
      .filter((b) => b.startDate <= lastOfMonth(monthOf(date)) && b.endDate >= firstOfMonth(monthOf(date)))
      .map((b) => b.name)
    // Week numbers start again in each block, so a month spanning two blocks just names them.
    const span = inMonth.length === 0 || names.length > 1 ? undefined : lo === hi ? `Week ${lo}` : `Weeks ${lo}–${hi}`
    kicker = [names.join(' / '), span].filter(Boolean).join(' · ') || undefined
    const month = monthOf(date)
    const now = monthOf(today)
    title =
      month === now ? 'This Month' : month === addMonths(now, 1) ? 'Next Month' : month === addMonths(now, -1) ? 'Last Month' : monthName(month)
    period = `${monthName(month)} ${yearOf(date)}`
  }

  // The rope shows in every view, so switching views doesn't make the header jump: the day's or week's
  // week, or in a month the week holding today (else the month's first week in a block).
  const firstInMonth = () =>
    [...weeks]
      .sort((x, y) => x.startDate.localeCompare(y.startDate))
      .find((w) => monthOf(w.startDate) === monthOf(date) || monthOf(weekEnd(w)) === monthOf(date))
  // Before a block, the rope shows that block with nothing on it yet.
  const nextBlock = nextBlockAfter(blocks, date)
  const comingWeek = nextBlock ? weeksOf(weeks, nextBlock.id)[0] : undefined
  const ropeWeek =
    (view === 'month'
      ? ((monthOf(today) === monthOf(date) ? weekAt(weeks, today) : undefined) ?? week ?? firstInMonth())
      : week) ?? comingWeek

  return (
    // On the water: kicker and title, the arrows either side of the period's dates, the block as a
    // rope with a bead a week, then the view switch. On the laptop the switch and arrows sit to the right.
    <WaterHeader
      eyebrow={kicker}
      title={
        <>
          {title} <span className="cal-head__range">{period}</span>
        </>
      }
      className={`cal-head cal-head--${view}`}
    >
      <div className="cal-head__steps">
        <StepLink href={step(-1)} label={`Previous ${STEP_LABEL[view]}`} icon="chevronLeft" />
        <span className="cal-head__period">{period}</span>
        {!showsToday && (
          <a className="button cal-head__today" href={link(view, today)}>
            Today
          </a>
        )}
        <StepLink href={step(1)} label={`Next ${STEP_LABEL[view]}`} icon="chevronRight" />
      </div>

      <TodayBanner blocks={blocks} today={today} position={position} />

      {ropeWeek && (
        <div className="cal-head__rope">
          <div className="cal-head__meta">
            <span>{blocks.find((b) => b.id === ropeWeek.blockId)?.name ?? block?.name}</span>
            {countdown && <span>{countdownLabel(countdown)}</span>}
          </div>
          <BlockRope weeks={weeks} blockId={ropeWeek.blockId} shown={ropeWeek === comingWeek && !week ? undefined : ropeWeek} today={today} />
        </div>
      )}

      {views.length > 1 && (
        <nav className="segmented cal-head__views" aria-label="Calendar view" style={{ '--seg': Math.max(0, views.indexOf(view)) } as CSSProperties}>
          <span className="segmented__thumb" aria-hidden="true" />
          {views.map((v, i) => (
            <a
              key={v}
              style={{ gridColumn: i + 1 }}
              href={link(v, switchView(view, date, today, range))}
              className={`segmented__button${v === view ? ' segmented__button--on' : ''}`}
              aria-current={v === view ? 'page' : undefined}
            >
              {VIEW_LABEL[v]}
            </a>
          ))}
        </nav>
      )}
    </WaterHeader>
  )
}

/** Outside every block today: when the next one starts, or that the last one is complete. */
function TodayBanner({ blocks, today, position }: { blocks: Block[]; today: IsoDate; position?: WeekPosition }) {
  if (!position || position === 'within') return null
  const next = nextBlockAfter(blocks, today)
  if (next) {
    return (
      <p className="banner cal-head__banner">
        {next.name} starts {dayShort(next.startDate)} {formatDayMonth(next.startDate)}
      </p>
    )
  }
  const previous = previousBlockBefore(blocks, today)
  return previous ? <p className="banner cal-head__banner">{previous.name} complete</p> : null
}

/** The shown week's block as a length of lane rope, a bead a week: weeks gone in the rope's blue, the
    week on show in yellow with its number, test weeks red, deloads white. Each links to its week. */
function BlockRope({ weeks, blockId, shown, today }: { weeks: WeekPlan[]; blockId: string; shown?: WeekPlan; today: IsoDate }) {
  const sorted = weeksOf(weeks, blockId)
  const last = lastWeekNo(weeks, blockId)
  return (
    <nav className="block-rope" aria-label="Weeks of the block">
      {sorted.map((w) => {
        const cls = ['block-rope__bead', `block-rope__bead--${w.type}`, w.id === shown?.id && 'is-shown', weekEnd(w) < today && 'is-past']
          .filter(Boolean)
          .join(' ')
        const mark = w.id === shown?.id ? String(w.weekNo) : w.type === 'test' ? 'T' : w.type === 'deload' ? 'D' : ''
        return (
          <a key={w.id} className="block-rope__week" href={link('week', w.startDate)} aria-label={weekLabel(w, last)} aria-current={w.id === shown?.id ? 'true' : undefined}>
            <i className={cls} aria-hidden="true">
              {mark}
            </i>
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
