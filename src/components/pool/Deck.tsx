// The deck along the side of the pool: a seven-segment pace clock counting down to Monday, with
// training kit to scale all round it. (The starting blocks are at the end of each lane, on the deck past
// the right-hand wall: see Lane.)
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { litSegments, nextMonday, SEGMENTS, timeLeft } from '../../lib/countdown'
import { DeckScene } from './DeckScene'
import { Kit, type KitName } from './Kit'

/** [kit, x %, y %, turn, colour], placed by centre within a zone. */
type Placed = [KitName, number, number, number, string]

const KIT: Record<'left' | 'right' | 'below' | 'auth', Placed[]> = {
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
  /** Round the sign-in card, on the deck at the end of the pool. */
  auth: [
    ['towel', 46, 6, -5, '#1d4fae'],
    ['bottle', 74, 7, 64, '#22c55e'],
    ['cap', 88, 9, 18, '#ef4444'],
    ['kickboard', 92, 30, 8, '#ffc53d'],
    ['kickboard', 94, 33, 16, '#1d6fe0'],
    ['fins', 93, 62, -14, '#14b8a6'],
    ['paddles', 91, 84, 22, '#f97316'],
    ['bag', 64, 92, -6, '#1d6fe0'],
    ['buoy', 42, 93, 30, '#ffc53d'],
    ['suit', 26, 91, -10, '#ef4444'],
    ['bottle', 30, 6, -20, '#ef4444'],
  ],
}

/** Each piece's place in the scatter as the deck comes into view: an order, and a sideways start. */
function scatter(i: number): CSSProperties {
  return { '--i': i, '--fx': `${((i * 37) % 60) - 30}px` } as CSSProperties
}

export function KitZone({ zone, first = 0 }: { zone: keyof typeof KIT; first?: number }) {
  return (
    <div className={`kitzone kitzone--${zone}${zone === 'auth' ? '' : ' reveal reveal--late'}`} aria-hidden="true">
      {KIT[zone].map(([name, x, y, turn, colour], i) => (
        <Kit
          key={i}
          name={name}
          colour={colour}
          style={{ left: `${x}%`, top: `${y}%`, transform: `translate(-50%, -50%) rotate(${turn}deg)`, ...scatter(first + i) }}
        />
      ))}
    </div>
  )
}

/** A digit; keyed by its value, so a change redraws it and it flicks as it lights (styles/pool.css). */
function Digit({ value }: { value: number }) {
  const lit = litSegments(value)
  return (
    <svg viewBox="0 0 36 64" key={value}>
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
 * The pace clock, ticking each second; screen readers get one sentence, updated each minute. As the
 * board comes into view its digits spin for a moment before settling on the time.
 */
function Countdown() {
  const [now, setNow] = useState(() => new Date())
  const [spin, setSpin] = useState<number[] | null>(null)
  const led = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(timer)
  }, [])
  useEffect(() => {
    const el = led.current
    if (!el || !('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let timer = 0
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        window.clearInterval(timer)
        const until = performance.now() + 750
        timer = window.setInterval(() => {
          if (performance.now() > until) {
            window.clearInterval(timer)
            setSpin(null)
            return
          }
          setSpin([0, 1, 2, 3].map(() => Math.floor(Math.random() * 100)))
        }, 50)
      },
      { threshold: 0.6 },
    )
    io.observe(el)
    return () => {
      io.disconnect()
      window.clearInterval(timer)
    }
  }, [])
  const left = timeLeft(now, nextMonday(now))
  const shown = spin ?? [left.days, left.hours, left.minutes, left.seconds]
  const spoken = useMemo(
    () => `${left.days} days, ${left.hours} hours and ${left.minutes} minutes until Monday`,
    [left.days, left.hours, left.minutes],
  )
  return (
    <>
      <div className="led" aria-hidden="true" ref={led}>
        <Group value={shown[0]} digits={1} unit="Days" />
        <span className="led__colon" />
        <Group value={shown[1]} digits={2} unit="Hours" />
        <span className="led__colon" />
        <Group value={shown[2]} digits={2} unit="Minutes" />
        <span className="led__colon" />
        <Group value={shown[3]} digits={2} unit="Seconds" />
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
      <DeckScene />
      <div className="poolside">
        <KitZone zone="left" first={0} />
        <KitZone zone="right" first={KIT.left.length} />
        <KitZone zone="below" first={KIT.left.length + KIT.right.length} />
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
