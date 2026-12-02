// The side deck when the pool has panned across for signing in, seen from below the board: where the
// board was there's now a poolside scene, put out a moment after the pan lands. Pool rules (with a few
// of ours), a pace clock keeping real time, a medal, dumbbells and a shaker, a bench, flip-flops, a
// lost-property crate, and wet footprints from the pool edge to the card. Decoration only: hidden from
// screen readers, and from phones, where the card takes the whole deck.
import { useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'

const RULES = ['No running', 'No bombing', 'No petting', 'No junk yardage', 'No skipping leg day']

const INK = 'rgb(15 55 105)'
const LABEL = { fontFamily: 'Barlow Condensed, sans-serif', fontWeight: 700 } as const

/** Flip-flop and footprint, drawn from above in centimetres-ish units like the kit. */
function SceneSymbols() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <defs>
        <symbol id="kit-flipflop" viewBox="0 0 12 28">
          <path
            d="M6 1 C10 1 11.5 5 11 10 C10.6 14 9.6 17 10 21 C10.4 25 8.6 27 6 27 C3.4 27 1.6 25 2 21 C2.4 17 1.4 14 1 10 C.5 5 2 1 6 1Z"
            fill="var(--kit, #1d6fe0)"
            stroke="rgb(0 0 0 / .2)"
            strokeWidth=".4"
          />
          <path d="M6 6.5 L2.6 13 M6 6.5 L9.4 13" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" fill="none" />
          <circle cx="6" cy="6.5" r="1.2" fill="#fff" />
        </symbol>
        <symbol id="kit-foot" viewBox="0 0 16 36">
          <path d="M4 14 C4 9 13 8.5 13.4 14 C13.8 19 12.6 22 12.4 26 C12.2 32 4.2 33.5 4 28 C3.9 25 6.2 22.5 6 19 C5.9 17 4 16.5 4 14Z" fill={INK} />
          <ellipse cx="5.2" cy="5.6" rx="2.3" ry="2.8" fill={INK} />
          <circle cx="8.8" cy="4.2" r="1.55" fill={INK} />
          <circle cx="11.3" cy="5.2" r="1.35" fill={INK} />
          <circle cx="13.2" cy="7" r="1.15" fill={INK} />
          <circle cx="14.6" cy="9.3" r="1" fill={INK} />
        </symbol>
      </defs>
    </svg>
  )
}

/** A portable pace clock lying on the deck; its hands start where they should be now and keep time. */
function PaceClock({ style }: { style: CSSProperties }) {
  const [start] = useState(() => {
    const now = new Date()
    const s = now.getSeconds() + now.getMilliseconds() / 1000
    return { '--sec': `${-s}s`, '--min': `${-(now.getMinutes() * 60 + s)}s` } as CSSProperties
  })
  return (
    <div className="paceclock" style={{ ...style, ...start }}>
      <svg viewBox="0 0 100 100">
        <circle cx="50" cy="50" r="49" fill="#111827" />
        <circle cx="50" cy="50" r="45.5" fill="#fbfbf7" />
        {Array.from({ length: 60 }, (_, i) => {
          const a = (i * 6 * Math.PI) / 180
          const inner = i % 5 ? 41 : 37
          return (
            <line
              key={i}
              x1={50 + 44 * Math.sin(a)}
              y1={50 - 44 * Math.cos(a)}
              x2={50 + inner * Math.sin(a)}
              y2={50 - inner * Math.cos(a)}
              stroke="#111827"
              strokeWidth={i % 5 ? 0.7 : 1.6}
            />
          )
        })}
        {Array.from({ length: 12 }, (_, i) => {
          const n = (i + 1) * 5
          const a = (n * 6 * Math.PI) / 180
          return (
            <text
              key={n}
              x={50 + 30 * Math.sin(a)}
              y={50 - 30 * Math.cos(a) + 3}
              textAnchor="middle"
              fontSize={n % 15 ? 7 : 9}
              fill={n === 60 ? '#ef4444' : '#111827'}
              style={LABEL}
            >
              {n}
            </text>
          )
        })}
      </svg>
      <i className="paceclock__hand paceclock__hand--min" />
      <i className="paceclock__hand" />
      <i className="paceclock__pin" />
    </div>
  )
}

/** Wet footprints along a curve from the pool edge (top) to where the card sits when the page is at the bottom. */
function useFootprints(box: RefObject<HTMLDivElement | null>) {
  const [prints, setPrints] = useState<{ w: number; h: number; steps: Array<{ x: number; y: number; turn: number; side: number; o: number }> }>()
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const lay = () => {
      const w = el.clientWidth
      const h = el.clientHeight
      if (!w || !h) return
      const page = el.closest<HTMLElement>('.poolpage')
      const bar = page ? parseFloat(getComputedStyle(page).getPropertyValue('--barh')) || 73 : 73
      const visible = Math.min(h, window.innerHeight - bar)
      const cardY = Math.max(40, h - visible / 2 + 30)
      const P = [
        [w * 0.57, -10],
        [w * 0.55, h - visible + visible * 0.45],
        [w * 0.6, cardY + 50],
        [w + 6, cardY],
      ]
      const at = (t: number) => {
        const u = 1 - t
        return [0, 1].map((k) => u * u * u * P[0][k] + 3 * u * u * t * P[1][k] + 3 * u * t * t * P[2][k] + t * t * t * P[3][k])
      }
      const samples: Array<{ len: number; p: number[]; prev: number[] }> = []
      let len = 0
      let prev = at(0)
      for (let i = 1; i <= 400; i++) {
        const p = at(i / 400)
        len += Math.hypot(p[0] - prev[0], p[1] - prev[1])
        samples.push({ len, p, prev })
        prev = p
      }
      const stride = 44
      const n = Math.floor(len / stride)
      const steps = []
      let j = 0
      for (let k = 0; k < n; k++) {
        while (j < samples.length - 1 && samples[j].len < (k + 0.5) * stride) j++
        const { p, prev: q } = samples[j]
        const angle = Math.atan2(p[1] - q[1], p[0] - q[0])
        const side = k % 2 ? 1 : -1
        const x = p[0] - Math.sin(angle) * 10 * side
        const y = p[1] + Math.cos(angle) * 10 * side
        if (x > w - 4) continue
        steps.push({ x, y, turn: (angle * 180) / Math.PI + 90, side, o: 0.08 + (0.34 * k) / n })
      }
      setPrints({ w, h, steps })
    }
    lay()
    const ro = new ResizeObserver(lay)
    ro.observe(el)
    window.addEventListener('resize', lay)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', lay)
    }
  }, [box])
  return prints
}

export function DeckScene() {
  const box = useRef<HTMLDivElement>(null)
  const prints = useFootprints(box)
  return (
    <>
      <SceneSymbols />
      <div className="deckscene deckscene--prints" ref={box} aria-hidden="true">
        {prints && (
          <svg className="prints" viewBox={`0 0 ${prints.w} ${prints.h}`} preserveAspectRatio="none">
            {prints.steps.map((s, k) => (
              <use
                key={k}
                href="#kit-foot"
                x="-9"
                y="-20"
                width="18"
                height="40"
                style={{ '--k': k, '--o': s.o } as CSSProperties}
                transform={`translate(${s.x.toFixed(1)} ${s.y.toFixed(1)}) rotate(${s.turn.toFixed(1)}) scale(${s.side} 1)`}
              />
            ))}
          </svg>
        )}
      </div>
      <div className="deckscene" aria-hidden="true">
        <div className="rules" style={{ left: '4%', top: '6%', '--r': '-3deg', '--i': 0 } as CSSProperties}>
          <p className="rules__head">Pool Rules</p>
          <ul className="rules__list">
            {RULES.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
          <p className="rules__foot">Log it before you’re dry.</p>
        </div>
        <PaceClock style={{ left: '64%', top: '3%', '--i': 1 } as CSSProperties} />
        {/* A medal for first place */}
        <svg className="shade" style={{ left: '12%', top: '60%', '--i': 2, transform: 'rotate(-14deg)' } as CSSProperties} viewBox="0 0 34 56" width="40" height="66">
          <path d="M6 0 L15 30 L19 30 L10 0 Z" fill="#1d4fae" />
          <path d="M28 0 L19 30 L15 30 L24 0 Z" fill="#ef4444" />
          <circle cx="17" cy="40" r="13" fill="#e8a400" />
          <circle cx="17" cy="40" r="9.5" fill="#ffc53d" />
          <text x="17" y="44.5" textAnchor="middle" fontSize="12" fill="#8a5a00" style={LABEL}>
            1
          </text>
        </svg>
        {/* Dumbbells and a shaker: the gym, poolside */}
        <svg className="shade" style={{ left: '68%', top: '63%', '--i': 3 } as CSSProperties} viewBox="0 0 76 52" width="95" height="65">
          {[
            ['rotate(-8 26 14)', 0],
            ['rotate(6 26 38)', 24],
          ].map(([turn, dy]) => (
            <g key={dy} transform={`${turn} translate(0 ${dy})`}>
              <rect x="9" y="12" width="34" height="4" rx="2" fill="#9ca3af" />
              <rect x="5" y="5" width="7" height="18" rx="2" fill="#1f2937" />
              <rect x="40" y="5" width="7" height="18" rx="2" fill="#1f2937" />
              <rect x="1.5" y="8" width="4" height="12" rx="1.5" fill="#374151" />
              <rect x="46.5" y="8" width="4" height="12" rx="1.5" fill="#374151" />
            </g>
          ))}
          <circle cx="64" cy="30" r="10.5" fill="#1a5cff" />
          <circle cx="64" cy="30" r="8" fill="#111827" />
          <rect x="60.5" y="21" width="7" height="5" rx="1.5" fill="#ffc53d" />
          <circle cx="61" cy="27" r="2.2" fill="rgb(255 255 255 / .18)" />
        </svg>
        {/* A bench with a towel, a bag and a bottle */}
        <svg className="shade" style={{ left: '25%', bottom: '13%', '--i': 4 } as CSSProperties} viewBox="0 0 180 46" width="225" height="58">
          <rect x="0" y="4" width="180" height="17" rx="3" fill="#b7835a" />
          <rect x="0" y="25" width="180" height="17" rx="3" fill="#a8764e" />
          <path d="M0 12 H180 M0 33 H180" stroke="rgb(0 0 0 / .1)" strokeWidth=".8" />
          <rect x="10" y="0" width="7" height="46" rx="2" fill="#5b4636" />
          <rect x="163" y="0" width="7" height="46" rx="2" fill="#5b4636" />
          <use href="#kit-towel" x="28" y="2" width="52" height="38" style={{ '--kit': '#ef4444' } as CSSProperties} />
          <use href="#kit-bag" x="120" y="-14" width="34" height="48" style={{ '--kit': '#22c55e' } as CSSProperties} />
          <use href="#kit-bottle" x="98" y="10" width="8" height="26" style={{ '--kit': '#1a5cff' } as CSSProperties} />
        </svg>
        {/* Flip-flops under the bench */}
        <svg className="shade" style={{ left: '31%', bottom: '1%', '--i': 5 } as CSSProperties} viewBox="0 0 34 34" width="42" height="42">
          <use href="#kit-flipflop" x="0" y="2" width="12" height="28" style={{ '--kit': '#ec4899' } as CSSProperties} transform="rotate(-10 6 16)" />
          <use href="#kit-flipflop" x="16" y="0" width="12" height="28" style={{ '--kit': '#ec4899' } as CSSProperties} transform="rotate(8 22 14) translate(44 0) scale(-1 1)" />
        </svg>
        {/* Lost property: a cap, one flip-flop, a bottle, and a rubber duck */}
        <svg className="shade" style={{ left: '5%', bottom: '5%', '--i': 6, transform: 'rotate(-4deg)' } as CSSProperties} viewBox="0 0 64 52" width="128" height="104">
          <rect x="1" y="1" width="62" height="48" rx="3" fill="#1d4fae" />
          <rect x="4" y="4" width="56" height="42" rx="2" fill="#163f8f" />
          <path d="M4 18 H60 M4 32 H60" stroke="rgb(255 255 255 / .12)" strokeWidth="1" />
          <use href="#kit-cap" x="7" y="7" width="17" height="21" style={{ '--kit': '#ef4444' } as CSSProperties} />
          <use href="#kit-flipflop" x="29" y="8" width="11" height="26" style={{ '--kit': '#14b8a6' } as CSSProperties} transform="rotate(24 34 21)" />
          <use href="#kit-bottle" x="46" y="9" width="7" height="24" style={{ '--kit': '#22c55e' } as CSSProperties} />
          <g transform="translate(14 36) rotate(-18)">
            <ellipse cx="0" cy="0" rx="7" ry="5" fill="#ffc53d" />
            <path d="M-6 0 L-9 -2 L-9 2 Z" fill="#f5b301" />
            <circle cx="5.5" cy="-.5" r="3.6" fill="#ffd24d" />
            <path d="M8.6 -1.4 L11.2 -.4 L8.6 .8 Z" fill="#f97316" />
            <circle cx="6.4" cy="-1.8" r=".6" fill="#111827" />
          </g>
          <rect x="24" y="42.5" width="34" height="7.5" rx="1.5" fill="#fff" />
          <text x="41" y="47.6" textAnchor="middle" fontSize="3.6" letterSpacing=".35" fill="#0b1220" style={LABEL}>
            LOST PROPERTY
          </text>
        </svg>
      </div>
    </>
  )
}
