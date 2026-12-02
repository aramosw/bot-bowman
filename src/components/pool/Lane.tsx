import { useSyncExternalStore, type CSSProperties, type ReactNode } from 'react'

/** A bead's colour along a 25 m rope: red for the 5 m at each wall, yellow at the 15 m marks. */
function beadColour(f: number, i: number): string {
  if (f < 0.2 || f >= 0.8) return 'red'
  if (Math.abs(f - 0.4) < 0.012 || Math.abs(f - 0.6) < 0.012) return 'yellow'
  return i % 2 ? 'white' : ''
}

/** One bead every 16 px across the window, worked out in the first render so the rope is in the first paint. */
const BEAD_STEP = 16
function beadCount() {
  return Math.max(20, Math.round(window.innerWidth / BEAD_STEP))
}
function subscribe(onChange: () => void) {
  window.addEventListener('resize', onChange)
  return () => window.removeEventListener('resize', onChange)
}

/** A lane rope across the lane, as beads on a cable. Each bead has its index, for the wave (styles/pool.css). */
function LaneRope() {
  const count = useSyncExternalStore(subscribe, beadCount)
  return (
    <div className="hrope" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => {
        const colour = beadColour((i + 0.5) / count, i)
        return (
          <i
            key={i}
            className={`bead${colour ? ` bead--${colour}` : ''}`}
            style={{ left: `${((i + 0.5) * 100) / count}%`, '--i': i } as CSSProperties}
          />
        )
      })}
    </div>
  )
}

interface Props {
  no: number
  /** A rope above this lane (every lane but the first). */
  rope?: boolean
  /** Copy on the right on wide screens. */
  flip?: boolean
  hero?: boolean
  /** Two columns: copy and an example. */
  split?: boolean
  /** Copy straight on the water, with a wide example below it. */
  open?: boolean
  /** Kit floating in the lane. */
  drift?: ReactNode
  /** For links to the lane from the footer. */
  id?: string
  children: ReactNode
}

/**
 * One section of the landing page as a lane of the pool, seen from above. Its starting block stands on
 * the deck past the right-hand wall, in view when the pool pans across for signing in.
 */
export function Lane({ no, rope = true, flip, hero, split, open, drift, id, children }: Props) {
  return (
    <section id={id} className={`lane${hero ? ' hero' : ''}${flip ? ' lane--flip' : ''}`}>
      {rope && <LaneRope />}
      <div className="floor" aria-hidden="true">
        <div className="floor__line" />
        <span className="laneno">{no}</span>
      </div>
      <span className="lblock" aria-hidden="true">
        {no}
      </span>
      {drift}
      <div className={`lane__inner${split ? ' lane__inner--split' : ''}${open ? ' lane__inner--open' : ''}`}>{children}</div>
    </section>
  )
}
