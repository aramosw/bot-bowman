// Small hand-drawn SVG charts for Analytics (S7): a line over dates, a scatter, and the fatigue
// timeline's day strip. Marks carry the series colour; text keeps the text colours. Tap or hover a
// point and the caption above says what it is; it shows the latest point until then.
import { useState, type ReactNode } from 'react'
import { daysBetween, dayShort, formatDayMonth, type IsoDate } from '../lib/dates'

const W = 320
const PAD = { top: 10, right: 12, bottom: 22, left: 44 }

/** Three or four round ticks covering min–max. */
export function niceTicks(min: number, max: number, count = 3): number[] {
  if (min === max) {
    const pad = Math.abs(min) * 0.05 || 1
    return niceTicks(min - pad, max + pad, count)
  }
  const raw = (max - min) / count
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!
  const ticks: number[] = []
  for (let v = Math.floor(min / step) * step; v <= max + step * 1e-9; v += step) ticks.push(Math.round(v * 1e6) / 1e6)
  if (ticks[ticks.length - 1] < max) ticks.push(ticks[ticks.length - 1] + step)
  return ticks
}

const scale = (d0: number, d1: number, r0: number, r1: number) => (v: number) => (d1 === d0 ? (r0 + r1) / 2 : r0 + ((v - d0) / (d1 - d0)) * (r1 - r0))

/** Date ticks: first, last and up to two between, never closer than ~60 px. */
function dateTicks(dates: IsoDate[], x: (d: IsoDate) => number): IsoDate[] {
  const unique = [...new Set(dates)]
  if (unique.length <= 2) return unique
  const picks = [unique[0], unique[Math.round((unique.length - 1) / 3)], unique[Math.round(((unique.length - 1) * 2) / 3)], unique[unique.length - 1]]
  const out: IsoDate[] = []
  for (const d of picks) if (!out.length || x(d) - x(out[out.length - 1]) >= 60) out.push(d)
  if (out[out.length - 1] !== unique[unique.length - 1] && x(unique[unique.length - 1]) - x(out[out.length - 1]) < 60) out[out.length - 1] = unique[unique.length - 1]
  return [...new Set(out)]
}

export interface LinePoint {
  date: IsoDate
  value: number
  /** Shown in the caption after the value, e.g. "100 kg × 6 @ RIR 2". */
  detail?: string
  /** Drawn hollow: a value with a coarse timing (pace clock). */
  hollow?: boolean
}

interface LineChartProps {
  points: LinePoint[]
  /** CSS colour of the series, e.g. var(--chart-gym). */
  colour: string
  format: (v: number) => string
  /** Lower is better (times): drawn so better is still up. */
  invert?: boolean
  /** What the chart shows, for screen readers. */
  label: string
  height?: number
}

/** One series over dates (2 px line, 4 px dots with a surface ring), y ticks on the left. */
export function LineChart({ points, colour, format, invert, label, height = 150 }: LineChartProps) {
  const [active, setActive] = useState<number>()
  if (points.length === 0) return null
  const shown = active ?? points.length - 1
  const values = points.map((p) => p.value)
  const ticks = niceTicks(Math.min(...values), Math.max(...values))
  const [lo, hi] = [ticks[0], ticks[ticks.length - 1]]
  const first = points[0].date
  const span = daysBetween(first, points[points.length - 1].date)
  const x = (d: IsoDate) => scale(0, span, PAD.left, W - PAD.right)(daysBetween(first, d))
  const y = invert ? scale(lo, hi, PAD.top, height - PAD.bottom) : scale(lo, hi, height - PAD.bottom, PAD.top)
  const p = points[shown]
  const path = points.map((pt, i) => `${i ? 'L' : 'M'}${x(pt.date).toFixed(1)},${y(pt.value).toFixed(1)}`).join(' ')

  return (
    <figure className="chart">
      <figcaption className="chart__caption">
        <b>{format(p.value)}</b> {dayShort(p.date)} {formatDayMonth(p.date)}
        {p.detail && <span className="muted"> · {p.detail}</span>}
      </figcaption>
      <svg viewBox={`0 0 ${W} ${height}`} className="chart__svg" role="img" aria-label={`${label}: ${points.map((pt) => `${formatDayMonth(pt.date)} ${format(pt.value)}`).join(', ')}`}>
        {ticks.map((t) => (
          <g key={t}>
            <line className="chart__grid" x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} />
            <text className="chart__tick" x={PAD.left - 6} y={y(t)} dy="0.32em" textAnchor="end">
              {format(t)}
            </text>
          </g>
        ))}
        {dateTicks(
          points.map((pt) => pt.date),
          x,
        ).map((d) => (
          <text key={d} className="chart__tick" x={x(d)} y={height - 6} textAnchor="middle">
            {formatDayMonth(d)}
          </text>
        ))}
        {points.length > 1 && <path d={path} className="chart__line" style={{ stroke: colour }} />}
        {points.map((pt, i) => (
          <g key={`${pt.date}-${i}`} onPointerEnter={() => setActive(i)} onClick={() => setActive(i)}>
            <circle cx={x(pt.date)} cy={y(pt.value)} r={12} className="chart__hit" />
            <circle
              cx={x(pt.date)}
              cy={y(pt.value)}
              r={i === shown ? 5.5 : 4}
              className={`chart__dot${pt.hollow ? ' chart__dot--hollow' : ''}`}
              style={{ [pt.hollow ? 'stroke' : 'fill']: colour }}
            />
          </g>
        ))}
      </svg>
    </figure>
  )
}

export interface ScatterPoint {
  x: number
  y: number
  date: IsoDate
}

interface ScatterProps {
  points: ScatterPoint[]
  colour: string
  formatX: (v: number) => string
  formatY: (v: number) => string
  /** Under the x axis: what each axis shows. */
  xLabel: string
  label: string
  height?: number
}

/** Points on two measures; older points fade, the newest are solid. */
export function Scatter({ points, colour, formatX, formatY, xLabel, label, height = 170 }: ScatterProps) {
  const [active, setActive] = useState<number>()
  if (points.length === 0) return null
  const order = points.map((p, i) => ({ p, i })).sort((a, b) => a.p.date.localeCompare(b.p.date))
  const newest = order[order.length - 1].p.date
  const oldest = order[0].p.date
  const shown = points[active ?? order[order.length - 1].i]
  const xt = niceTicks(Math.min(...points.map((p) => p.x)), Math.max(...points.map((p) => p.x)))
  const yt = niceTicks(Math.min(...points.map((p) => p.y)), Math.max(...points.map((p) => p.y)))
  const bottom = PAD.bottom + 12
  const x = scale(xt[0], xt[xt.length - 1], PAD.left, W - PAD.right)
  const y = scale(yt[0], yt[yt.length - 1], height - bottom, PAD.top)
  const age = (d: IsoDate) => (newest === oldest ? 1 : 0.3 + 0.7 * (daysBetween(oldest, d) / daysBetween(oldest, newest)))

  return (
    <figure className="chart">
      <figcaption className="chart__caption">
        <b>
          {formatX(shown.x)} · {formatY(shown.y)}
        </b>{' '}
        {dayShort(shown.date)} {formatDayMonth(shown.date)}
      </figcaption>
      <svg viewBox={`0 0 ${W} ${height}`} className="chart__svg" role="img" aria-label={label}>
        {yt.map((t) => (
          <g key={`y${t}`}>
            <line className="chart__grid" x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} />
            <text className="chart__tick" x={PAD.left - 6} y={y(t)} dy="0.32em" textAnchor="end">
              {formatY(t)}
            </text>
          </g>
        ))}
        {xt.map((t) => (
          <text key={`x${t}`} className="chart__tick" x={x(t)} y={height - bottom + 14} textAnchor="middle">
            {formatX(t)}
          </text>
        ))}
        <text className="chart__axis" x={(PAD.left + W - PAD.right) / 2} y={height - 4} textAnchor="middle">
          {xLabel}
        </text>
        {order.map(({ p, i }) => (
          <g key={i} onPointerEnter={() => setActive(i)} onClick={() => setActive(i)}>
            <circle cx={x(p.x)} cy={y(p.y)} r={12} className="chart__hit" />
            <circle cx={x(p.x)} cy={y(p.y)} r={shown === p ? 5.5 : 4} className="chart__dot" style={{ fill: colour, opacity: age(p.date) }} />
          </g>
        ))}
      </svg>
    </figure>
  )
}

/** The swatch beside a legend's text: the colour sits on the mark, never on the words. */
export function Key({ colour, children, shape = 'bar' }: { colour: string; children: ReactNode; shape?: 'bar' | 'dot' }) {
  return (
    <span className="chart-key">
      <i className={`chart-key__mark chart-key__mark--${shape}`} style={{ background: colour }} aria-hidden="true" />
      {children}
    </span>
  )
}
