// The landing page's moving picture: a 25 m pool seen from above. Lane ropes run red for the 5 m at
// each wall with yellow floats at the 15 m marks; a swimmer in each lane goes wall to wall at their
// own pace, and their split flashes up as they touch. CSS only; still when motion is reduced.
import type { CSSProperties } from 'react'

const W = 1000
const LANE = 64
const LANES = [
  { split: 13.8, start: 0.15 },
  { split: 15.2, start: 0.55 },
  { split: 16.9, start: 0.3 },
  { split: 18.4, start: 0.8 },
]
const H = LANE * LANES.length

/** x of a distance along the 25 m pool, inside the walls. */
const at = (m: number) => 20 + (m / 25) * (W - 40)

function Rope({ y }: { y: number }) {
  const floats = []
  for (let m = 0; m < 25; m += 0.5) {
    const colour = m < 5 || m >= 20 ? 'red' : Math.abs(m - 10) < 0.25 || Math.abs(m - 15) < 0.25 ? 'yellow' : 'rope'
    floats.push(<rect key={m} className={`pool__float pool__float--${colour}`} x={at(m) + 1} y={y - 2.5} width={(W - 40) / 50 - 2} height={5} rx={2.5} />)
  }
  return <g>{floats}</g>
}

export function PoolLanes() {
  return (
    <div className="pool" aria-hidden="true">
      <svg className="pool__svg" viewBox={`0 0 ${W} ${H + 28}`} preserveAspectRatio="xMidYMid meet">
        <g className="pool__marks">
          <text x={at(0)} y={16}>0 m</text>
          <text x={at(10)} y={16} textAnchor="middle">
            15 m
          </text>
          <text x={at(15)} y={16} textAnchor="middle">
            15 m
          </text>
          <text x={at(25)} y={16} textAnchor="end">
            25 m
          </text>
        </g>
        <g transform="translate(0 28)">
          <line className="pool__wall" x1={at(0) - 6} y1={0} x2={at(0) - 6} y2={H} />
          <line className="pool__wall" x1={at(25) + 6} y1={0} x2={at(25) + 6} y2={H} />
          {LANES.slice(1).map((_, i) => (
            <Rope key={i} y={(i + 1) * LANE} />
          ))}
          {LANES.map((lane, i) => {
            const y = i * LANE + LANE / 2
            // One length takes split / 2 seconds here: the same order as the real times, a little quicker.
            const style = { '--d': `${lane.split / 2}s`, '--delay': `${-lane.start * lane.split}s`, '--far': `${at(25) - at(0) - 28}px` } as CSSProperties
            return (
              <g key={i} style={style}>
                <line className="pool__line" x1={at(1)} y1={y} x2={at(24)} y2={y} />
                <g className="pool__swimmer">
                  <rect x={at(0)} y={y - 5} width={28} height={10} rx={5} />
                </g>
                <text className="pool__split pool__split--far" x={at(25) - 4} y={y - 12} textAnchor="end">
                  {lane.split.toFixed(1)}
                </text>
                <text className="pool__split pool__split--near" x={at(0) + 4} y={y - 12}>
                  {(lane.split * 2 + 1.4).toFixed(1)}
                </text>
              </g>
            )
          })}
        </g>
      </svg>
    </div>
  )
}
