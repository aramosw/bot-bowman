import { useEffect, useRef, useState, type ReactNode } from 'react'

/** A float's colour along a 25 m rope: red for the 5 m at each wall, yellow at the 15 m marks. */
function floatColour(f: number): string {
  if (f < 0.2 || f >= 0.8) return 'red'
  if (Math.abs(f - 0.4) < 0.012 || Math.abs(f - 0.6) < 0.012) return 'yellow'
  return ''
}

/** A lane rope across the page, one float about every 24 px. */
function LaneRope() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  const n = Math.max(20, Math.floor(width / 24))
  const step = width / n
  return (
    <div className="hrope" ref={ref} aria-hidden="true">
      {width > 0 &&
        Array.from({ length: n }, (_, i) => {
          const colour = floatColour((i + 0.5) / n) || (i % 2 ? 'white' : '')
          return <i key={i} className={`float${colour ? ` float--${colour}` : ''}`} style={{ left: i * step + 2, width: step - 4 }} />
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
  /** Kit floating in the lane. */
  drift?: ReactNode
  children: ReactNode
}

/** One section of the landing page as a lane of the pool, seen from above. */
export function Lane({ no, rope = true, flip, hero, split, drift, children }: Props) {
  return (
    <section className={`lane${hero ? ' hero' : ''}${flip ? ' lane--flip' : ''}`}>
      {rope && <LaneRope />}
      <div className="floor" aria-hidden="true">
        <div className="floor__line" />
        <span className="laneno">{no}</span>
      </div>
      {drift}
      <div className={`lane__inner${split ? ' lane__inner--split' : ''}`}>{children}</div>
    </section>
  )
}
