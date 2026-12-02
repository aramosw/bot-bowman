// The deck along the side of the pool: a seven-segment pace clock counting down to Monday, with
// training kit to scale all round it. (The starting blocks are at the end of each lane, on the deck past
// the right-hand wall: see Lane.)
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { litSegments, nextMonday, SEGMENTS, timeLeft } from '../../lib/countdown'
import { Kit, type KitName } from './Kit'
import { KIT_COLOURS } from './kitColours'

const { red, yellow, blue, navy, teal } = KIT_COLOURS

/** [kit, x %, y %, turn, colour], placed by centre within a zone. */
type Placed = [KitName, number, number, number, string]

const KIT: Record<'left' | 'right' | 'below' | 'auth', Placed[]> = {
  left: [
    ['mat', 30, 48, -6, teal],
    ['kickboard', 78, 14, -10, yellow],
    ['kickboard', 81, 17, -4, blue],
    ['kickboard', 84, 20, 4, red],
    ['fins', 78, 54, 24, teal],
    ['bottle', 52, 76, 62, red],
  ],
  right: [
    ['mat', 70, 52, 5, navy],
    ['towel', 26, 16, -8, blue],
    ['paddles', 26, 48, 18, red],
    ['buoy', 24, 78, -32, yellow],
    ['cap', 46, 92, 20, red],
  ],
  below: [
    ['suit', 6, 50, -8, blue],
    ['kickboard', 17, 44, -14, teal],
    ['buoy', 26, 52, 24, red],
    ['fins', 35, 46, -18, yellow],
    ['towel', 46, 52, 6, red],
    ['bottle', 55, 40, 70, teal],
    ['paddles', 72, 46, -24, blue],
    ['suit', 82, 52, 10, red],
    ['cap', 90, 38, -16, yellow],
    ['kickboard', 96, 56, 18, navy],
  ],
  /** Round the sign-in card, on the deck at the end of the pool. */
  auth: [
    ['towel', 46, 6, -5, navy],
    ['bottle', 74, 7, 64, teal],
    ['cap', 88, 9, 18, red],
    ['kickboard', 92, 30, 8, yellow],
    ['kickboard', 94, 33, 16, blue],
    ['fins', 93, 62, -14, teal],
    ['paddles', 91, 84, 22, red],
    ['buoy', 42, 93, 30, yellow],
    ['suit', 26, 91, -10, red],
    ['bottle', 30, 6, -20, red],
  ],
}

export function KitZone({ zone }: { zone: keyof typeof KIT }) {
  return (
    <div className={`kitzone kitzone--${zone}${zone === 'auth' ? '' : ' reveal reveal--late'}`} aria-hidden="true">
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

/**
 * The pace clock, ticking each second; screen readers get one sentence, updated each minute. On a
 * Sunday the days column goes, rather than showing 0.
 */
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
        {left.days > 0 && (
          <>
            <Group value={left.days} digits={1} unit="Days" />
            <span className="led__colon" />
          </>
        )}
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
      <div className="poolside">
        <KitZone zone="left" />
        <KitZone zone="right" />
        <KitZone zone="below" />
        <div className="board reveal">
          <h2 id="next-block">New week, new block. Start on Monday.</h2>
          <Countdown />
          <div className="ctas">{ctas}</div>
        </div>
      </div>
      {footer}
    </section>
  )
}
