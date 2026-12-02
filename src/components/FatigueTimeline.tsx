// ANA-4: the block day by day on one axis: fatigue status, check-in, load, the main jump and the main
// speed set, with deload and test weeks shaded. Drawn at the screen's pixel size; on a phone it scrolls.
import { useLayoutEffect, useRef, useState } from 'react'
import { LEVEL_LABEL } from '../lib/fatigue'
import type { Timeline, TimelineDay } from '../lib/analytics'
import { dayShort, formatDayMonth, type IsoDate } from '../lib/dates'
import { formatSwimTime } from '../lib/swimTime'
import { Key } from './charts'

const LABEL_W = 70
const MIN_CELL = 9
const HEAD = 18
const LEVEL_COLOUR = { green: 'var(--ok)', amber: 'var(--warn)', red: 'var(--bad)' } as const
const WEEK_NAME = { normal: '', deload: 'Deload', test: 'Test' } as const

interface Lane {
  key: string
  label: string
  height: number
}

/** The element's width, kept current. */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    setWidth(el.clientWidth)
    const ro = new ResizeObserver(() => setWidth(el.clientWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return { ref, width }
}

function caption(d: TimelineDay, t: Timeline): string {
  const parts = [`Fatigue ${LEVEL_LABEL[d.level]}${d.signals ? ` (${d.signals} signal${d.signals === 1 ? '' : 's'})` : ''}`]
  parts.push(d.readiness !== undefined ? `Check-in ${d.readiness} / 5` : 'No check-in')
  if (d.gym || d.swim) parts.push(`sRPE gym ${d.gym}, swim ${d.swim}`)
  if (d.jump !== undefined) parts.push(`${t.jumpName} ${d.jump} cm`)
  if (d.speed !== undefined) parts.push(`${t.speedLabel} ${formatSwimTime(d.speed)}`)
  return parts.join(' · ')
}

export function FatigueTimeline({ timeline }: { timeline: Timeline }) {
  const { ref, width } = useWidth()
  const [active, setActive] = useState<IsoDate>()
  const days = timeline.days
  const scroller = useRef<HTMLDivElement>(null)
  // Open on the latest days, before the first paint.
  useLayoutEffect(() => {
    const el = scroller.current
    if (el) el.scrollLeft = el.scrollWidth
  }, [width, days.length])
  if (days.length === 0) return null

  const cell = Math.max(MIN_CELL, Math.floor((width - LABEL_W) / days.length))
  const W = cell * days.length
  const lanes: Lane[] = [
    { key: 'level', label: 'Status', height: 16 },
    { key: 'readiness', label: 'Check-In', height: 34 },
    { key: 'load', label: 'sRPE', height: 44 },
    ...(timeline.jumpName ? [{ key: 'jump', label: timeline.jumpName, height: 34 }] : []),
    ...(timeline.speedLabel ? [{ key: 'speed', label: timeline.speedLabel, height: 34 }] : []),
  ]
  const GAP = 8
  const tops = lanes.reduce<number[]>((acc, _, i) => [...acc, i === 0 ? HEAD + 4 : acc[i - 1] + lanes[i - 1].height + GAP], [])
  const H = tops[tops.length - 1] + lanes[lanes.length - 1].height + 4
  const top = (key: string) => tops[lanes.findIndex((l) => l.key === key)]
  const lane = (key: string) => lanes.find((l) => l.key === key)!
  const cx = (i: number) => i * cell + cell / 2
  const maxLoad = Math.max(1, ...days.map((d) => d.gym + d.swim))
  const shown = days.find((d) => d.date === active) ?? days[days.length - 1]

  /** A small line of dots for one measure in its lane; `invert` puts lower values higher. */
  function series(key: 'jump' | 'speed', colour: string, invert = false) {
    const values = days.flatMap((d, i) => (d[key] !== undefined ? [{ i, v: d[key]! }] : []))
    if (values.length === 0) return null
    const lo = Math.min(...values.map((p) => p.v))
    const hi = Math.max(...values.map((p) => p.v))
    const t = top(key) + 5
    const h = lane(key).height - 10
    const y = (v: number) => (hi === lo ? t + h / 2 : invert ? t + ((v - lo) / (hi - lo)) * h : t + h - ((v - lo) / (hi - lo)) * h)
    return (
      <g>
        {values.length > 1 && (
          <path className="chart__line chart__line--thin" style={{ stroke: colour }} d={values.map((p, j) => `${j ? 'L' : 'M'}${cx(p.i)},${y(p.v)}`).join(' ')} />
        )}
        {values.map((p) => (
          <circle key={p.i} className="chart__dot" cx={cx(p.i)} cy={y(p.v)} r={3.5} style={{ fill: colour }} />
        ))}
      </g>
    )
  }

  return (
    <figure className="chart timeline" ref={ref}>
      <figcaption className="chart__caption">
        <b>
          {dayShort(shown.date)} {formatDayMonth(shown.date)}
        </b>{' '}
        <span className="muted">{caption(shown, timeline)}</span>
      </figcaption>
      <div className="timeline__body">
        {width > 0 && (
          <svg width={LABEL_W} height={H} className="timeline__labels" aria-hidden="true">
            {lanes.map((l, i) => (
              <text key={l.key} className="chart__tick timeline__lane" x={0} y={tops[i] + l.height / 2} dy="0.32em">
                {l.label.length > 11 ? `${l.label.slice(0, 10)}…` : l.label}
              </text>
            ))}
          </svg>
        )}
      <div className="timeline__scroll" ref={scroller}>
        {width > 0 && (
          <svg width={W} height={H} className="timeline__svg" role="img" aria-label={`Fatigue timeline, ${formatDayMonth(days[0].date)} to ${formatDayMonth(days[days.length - 1].date)}`}>
            {timeline.weeks.map((w) => {
              const i = Math.max(0, days.findIndex((d) => d.date >= w.startDate))
              const x = i * cell
              const n = Math.min(7, days.length - i)
              const name = WEEK_NAME[w.type]
              return (
                <g key={w.startDate}>
                  {w.type !== 'normal' && <rect className="timeline__band" x={x} y={0} width={n * cell} height={H} />}
                  <line className="chart__grid" x1={x} x2={x} y1={0} y2={H} />
                  <text className="chart__tick" x={x + 3} y={12}>
                    {n * cell > 64 && name ? `W${w.weekNo} ${name}` : `W${w.weekNo}`}
                  </text>
                </g>
              )
            })}

            {days.map((d, i) => (
              <circle key={d.date} cx={cx(i)} cy={top('level') + 8} r={d.level === 'green' ? 2.5 : 4} style={{ fill: LEVEL_COLOUR[d.level] }} />
            ))}

            {days.map((d, i) => {
              if (d.readiness === undefined) return null
              const h = (d.readiness / 5) * lane('readiness').height
              return (
                <rect
                  key={d.date}
                  className="timeline__check"
                  x={cx(i) - Math.min(4, cell / 2 - 1)}
                  width={Math.min(8, cell - 2)}
                  y={top('readiness') + lane('readiness').height - h}
                  height={h}
                  rx={2}
                />
              )
            })}

            {days.map((d, i) => {
              const base = top('load') + lane('load').height
              const w = Math.min(8, cell - 2)
              const gymH = (d.gym / maxLoad) * lane('load').height
              const swimH = (d.swim / maxLoad) * lane('load').height
              return (
                <g key={d.date}>
                  {d.swim > 0 && <rect x={cx(i) - w / 2} width={w} y={base - swimH} height={swimH} rx={2} style={{ fill: 'var(--chart-swim)' }} />}
                  {d.gym > 0 && (
                    <rect x={cx(i) - w / 2} width={w} y={base - swimH - gymH} height={Math.max(0, gymH - (d.swim > 0 ? 2 : 0))} rx={2} style={{ fill: 'var(--chart-gym)' }} />
                  )}
                </g>
              )
            })}
            <line className="chart__grid" x1={0} x2={W} y1={top('load') + lane('load').height} y2={top('load') + lane('load').height} />

            {timeline.jumpName && series('jump', 'var(--chart-gym)')}
            {timeline.speedLabel && series('speed', 'var(--chart-swim)', true)}

            <rect className="timeline__day timeline__day--on" x={days.indexOf(shown) * cell} y={HEAD} width={cell} height={H - HEAD} />
            {days.map((d, i) => (
              <rect
                key={d.date}
                className="timeline__day"
                x={i * cell}
                y={0}
                width={cell}
                height={H}
                onPointerEnter={() => setActive(d.date)}
                onClick={() => setActive(d.date)}
              />
            ))}
          </svg>
        )}
      </div>
      </div>
      <div className="chart__legend">
        <Key colour="var(--ok)" shape="dot">
          Green
        </Key>
        <Key colour="var(--warn)" shape="dot">
          Amber
        </Key>
        <Key colour="var(--bad)" shape="dot">
          Red
        </Key>
        <Key colour="var(--chart-gym)">Gym</Key>
        <Key colour="var(--chart-swim)">Swim</Key>
        <span className="muted">Shaded: deload and test weeks. Speed: higher is faster.</span>
      </div>
    </figure>
  )
}
