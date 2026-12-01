// The end of the pool: the deck with its starting blocks and lane lines, then a seven-segment pace
// clock counting down to Monday, with training kit to scale all round it.
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { litSegments, nextMonday, SEGMENTS, timeLeft } from '../../lib/countdown'
import { Kit, type KitName } from './Kit'

/** [kit, x %, y %, turn, colour], placed by centre within a zone. */
type Placed = [KitName, number, number, number, string]

const KIT: Record<'left' | 'right' | 'below', Placed[]> = {
  left: [
    ['mat', 30, 48, -6, '#2dd4bf'],
    ['kickboard', 78, 14, -10, '#ffc53d'],
    ['kickboard', 81, 17, -4, '#1d6fe0'],
    ['kickboard', 84, 20, 4, '#ef4444'],
    ['fins', 78, 54, 24, '#14b8a6'],
    ['bag', 70, 90, -10, '#1d6fe0'],
    ['bottle', 52, 76, 62, '#ef4444'],
  ],
  right: [
    ['mat', 70, 52, 5, '#8b5cf6'],
    ['towel', 26, 16, -8, '#0ea5e9'],
    ['paddles', 26, 48, 18, '#f97316'],
    ['buoy', 24, 78, -32, '#ffc53d'],
    ['cap', 46, 92, 20, '#ec4899'],
  ],
  below: [
    ['suit', 6, 50, -8, '#1d6fe0'],
    ['kickboard', 17, 44, -14, '#22c55e'],
    ['buoy', 26, 52, 24, '#ef4444'],
    ['fins', 35, 46, -18, '#f59e0b'],
    ['towel', 46, 52, 6, '#ef4444'],
    ['bottle', 55, 40, 70, '#22c55e'],
    ['bag', 63, 50, 12, '#ec4899'],
    ['paddles', 72, 46, -24, '#1d6fe0'],
    ['suit', 82, 52, 10, '#ef4444'],
    ['cap', 90, 38, -16, '#ffc53d'],
    ['kickboard', 96, 56, 18, '#8b5cf6'],
  ],
}

function KitZone({ zone }: { zone: keyof typeof KIT }) {
  return (
    <div className={`kitzone kitzone--${zone} reveal reveal--late`} aria-hidden="true">
      {KIT[zone].map(([name, x, y, turn, colour], i) => (
        <Kit key={i} name={name} colour={colour} style={{ left: `${x}%`, top: `${y}%`, transform: `translate(-50%, -50%) rotate(${turn}deg)` }} />
      ))}
    </div>
  )
}

function Digit({ value }: { value: number }) {
  const lit = litSegments(value)
  return (
    <svg viewBox="0 0 36 64">
      {Object.entries(SEGMENTS).map(([k, points]) => (
        <polygon key={k} points={points} className={`seg${lit.includes(k) ? ' seg--on' : ''}`} />
      ))}
    </svg>
  )
}

function Group({ value, digits, unit }: { value: number; digits: number; unit: string }) {
  const text = String(value).padStart(digits, '0').slice(-digits)
  return (
    <div className="led__group">
      <div className="led__digits">
        {[...text].map((d, i) => (
          <Digit key={i} value={Number(d)} />
        ))}
      </div>
      <span className="led__unit">{unit}</span>
    </div>
  )
}

/** The pace clock, ticking each second; screen readers get one sentence, updated each minute. */
function Countdown() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(timer)
  }, [])
  const left = timeLeft(now, nextMonday(now))
  const spoken = useMemo(
    () => `${left.days} days, ${left.hours} hours and ${left.minutes} minutes until Monday`,
    [left.days, left.hours, left.minutes],
  )
  return (
    <>
      <div className="led" aria-hidden="true">
        <Group value={left.days} digits={1} unit="Days" />
        <span className="led__colon" />
        <Group value={left.hours} digits={2} unit="Hours" />
        <span className="led__colon" />
        <Group value={left.minutes} digits={2} unit="Minutes" />
        <span className="led__colon" />
        <Group value={left.seconds} digits={2} unit="Seconds" />
      </div>
      <p className="visually-hidden" role="timer">
        {spoken}
      </p>
    </>
  )
}

export function Deck({ ctas, footer }: { ctas: ReactNode; footer?: ReactNode }) {
  return (
    <section className="deck" aria-labelledby="next-block">
      <div className="deck__lines" aria-hidden="true" />
      <ol className="blocks" aria-hidden="true">
        {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ol>
      <div className="poolside">
        <KitZone zone="left" />
        <KitZone zone="right" />
        <KitZone zone="below" />
        <div className="board reveal">
          <h2 id="next-block">Your next block starts on Monday.</h2>
          <Countdown />
          <div className="ctas">{ctas}</div>
        </div>
      </div>
      {footer}
    </section>
  )
}
