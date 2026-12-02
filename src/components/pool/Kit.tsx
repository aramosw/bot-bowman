// Training kit seen from above, drawn in centimetres so everything is to scale: the symbol's size in
// cm times `--s` (pixels per cm, set on a parent) gives its size on the page. Colour from `colour`,
// taken from the rope's colours (kitColours.ts).
//
// One level of detail for all of it: a shape, one or two features, one highlight from the top left,
// and ink (#14213d) for the dark parts. Shadows come from the page (styles/pool.css), the same for all.
import type { CSSProperties } from 'react'

const SIZES = {
  kickboard: [30, 45],
  buoy: [14, 24],
  fins: [26, 38],
  paddles: [42, 23],
  suit: [34, 40],
  towel: [40, 28],
  bottle: [8, 26],
  cap: [20, 24],
  mat: [60, 180],
} as const

export type KitName = keyof typeof SIZES

const INK = '#14213d'
const HIGHLIGHT = 'rgb(255 255 255 / .45)'

interface Props {
  name: KitName
  colour: string
  style?: CSSProperties
}

export function Kit({ name, colour, style }: Props) {
  const [w, h] = SIZES[name]
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      aria-hidden="true"
      style={{ width: `calc(${w}px * var(--s, 1.25))`, height: `calc(${h}px * var(--s, 1.25))`, '--kit': colour, ...style } as CSSProperties}
    >
      <use href={`#kit-${name}`} />
    </svg>
  )
}

const FIN = (
  <>
    <path d="M2.4 15 L1 33 C1 36.6 11 36.6 11 33 L9.6 15 Z" fill="var(--kit)" />
    <rect x="2.6" y="1.5" width="6.8" height="16" rx="3.4" fill={INK} />
    <path d="M3.8 19 L2.9 31" stroke={HIGHLIGHT} strokeWidth="1.3" strokeLinecap="round" />
  </>
)

const PADDLE = (
  <>
    <path d="M9 1 C14 .6 19 4 19 10.4 C19 16.4 16 21.4 10 21.8 C5 22.1 1.5 18.4 1.5 12.4 C1.5 6.2 4 1.5 9 1 Z" fill="var(--kit)" />
    <rect x="5" y="9.4" width="10" height="3.2" rx="1.6" fill={INK} opacity=".8" />
    <path d="M5 6.2 C6.4 4 8.4 3.2 11 3.3" stroke={HIGHLIGHT} strokeWidth="1.4" fill="none" strokeLinecap="round" />
  </>
)

/** The kit drawings, once per page; `Kit` uses them. Also a wet footprint (`#kit-foot`), for the deck. */
export function KitSymbols() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <defs>
        <symbol id="kit-kickboard" viewBox="0 0 30 45">
          <path d="M3 13 C3 5.5 8.5 1.5 15 1.5 C21.5 1.5 27 5.5 27 13 V40 C27 42.6 25 44 22.5 44 H7.5 C5 44 3 42.6 3 40 Z" fill="var(--kit)" />
          <path d="M3 31 H27 V40 C27 42.6 25 44 22.5 44 H7.5 C5 44 3 42.6 3 40 Z" fill="rgb(0 0 0 / .1)" />
          <path d="M7 11.5 C8 7.4 11 5.2 15 5.2" stroke={HIGHLIGHT} strokeWidth="1.6" fill="none" strokeLinecap="round" />
        </symbol>
        {/* A pull buoy from above: a foam block with a band round its middle */}
        <symbol id="kit-buoy" viewBox="0 0 14 24">
          <rect x="1" y="1" width="12" height="22" rx="2.6" fill="var(--kit)" />
          <rect x="1" y="10.2" width="12" height="3.6" fill="rgb(255 255 255 / .85)" />
          <path d="M3 3.4 V8" stroke="rgb(255 255 255 / .35)" strokeWidth="1" strokeLinecap="round" />
        </symbol>
        <symbol id="kit-fins" viewBox="0 0 26 38">
          <g>{FIN}</g>
          <g transform="translate(14 .6) rotate(4 6 19)">{FIN}</g>
        </symbol>
        <symbol id="kit-paddles" viewBox="0 0 42 23">
          <g>{PADDLE}</g>
          <g transform="translate(41.5 0) scale(-1 1)">{PADDLE}</g>
        </symbol>
        <symbol id="kit-suit" viewBox="0 0 34 40">
          <path d="M3 1 H31 L32.2 22 L30 39 H19.6 L17 13.5 L14.4 39 H4 L1.8 22 Z" fill={INK} />
          <rect x="3" y="1" width="28" height="4.2" fill="var(--kit)" />
          <path d="M6.4 8 L5.4 22" stroke="rgb(255 255 255 / .16)" strokeWidth="1.5" strokeLinecap="round" />
        </symbol>
        <symbol id="kit-towel" viewBox="0 0 40 28">
          <rect x=".5" y="2" width="38" height="25" rx="2.2" fill="var(--kit)" />
          <rect x=".5" y="12" width="38" height="3.6" fill="rgb(255 255 255 / .85)" />
          <path d="M3 4.4 H35" stroke="rgb(255 255 255 / .35)" strokeWidth="1" strokeLinecap="round" />
        </symbol>
        <symbol id="kit-bottle" viewBox="0 0 8 26">
          <rect x=".5" y="5" width="7" height="20.5" rx="3" fill="var(--kit)" />
          <rect x=".5" y="11" width="7" height="6" fill="rgb(255 255 255 / .7)" />
          <rect x="1.5" y="1.5" width="5" height="4" rx="1" fill="#111827" />
          <rect x="3" y="0" width="2" height="2" rx=".5" fill="#111827" />
          <rect x="1.4" y="6" width="1.2" height="18" rx=".6" fill="rgb(255 255 255 / .25)" />
        </symbol>
        <symbol id="kit-cap" viewBox="0 0 20 24">
          <ellipse cx="10" cy="12" rx="9" ry="11" fill="var(--kit)" />
          <ellipse cx="6.6" cy="7.5" rx="2.6" ry="4" fill="rgb(255 255 255 / .25)" />
        </symbol>
        <symbol id="kit-mat" viewBox="0 0 60 180">
          <rect x="2" y="2" width="56" height="176" rx="5" fill="var(--kit)" />
          <path d="M9 10 V170" stroke="rgb(255 255 255 / .22)" strokeWidth="2.2" strokeLinecap="round" />
        </symbol>
        {/* A wet footprint: the ball of the foot and the heel, no toes */}
        <symbol id="kit-foot" viewBox="0 0 16 36">
          <ellipse cx="8.4" cy="12.5" rx="4.6" ry="6.8" fill="rgb(15 55 105)" />
          <ellipse cx="7.6" cy="27.5" rx="3.5" ry="4.3" fill="rgb(15 55 105)" />
        </symbol>
      </defs>
    </svg>
  )
}
