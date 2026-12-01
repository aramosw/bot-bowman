// Training kit seen from above, drawn in centimetres so everything is to scale: the symbol's size in
// cm times `--s` (pixels per cm, set on a parent) gives its size on the page. Colour from `colour`.
import type { CSSProperties } from 'react'

const SIZES = {
  kickboard: [30, 45],
  buoy: [14, 24],
  fins: [26, 38],
  paddles: [42, 23],
  suit: [34, 40],
  towel: [40, 28],
  bag: [34, 48],
  bottle: [8, 26],
  cap: [20, 24],
  mat: [60, 180],
} as const

export type KitName = keyof typeof SIZES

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
    <path d="M3 4 C3 1.2 9 1.2 9 4 L9.6 16 L11.2 34 C11.2 37.2 .8 37.2 .8 34 L2.4 16 Z" fill="var(--kit)" stroke="rgb(0 0 0 / .2)" strokeWidth=".4" />
    <ellipse cx="6" cy="8.5" rx="2.3" ry="4.6" fill="rgb(0 0 0 / .35)" />
    <path d="M2.6 17 L1.2 34 M9.4 17 L10.8 34" stroke="rgb(0 0 0 / .25)" strokeWidth=".9" />
    <rect x="5.2" y="22" width="1.6" height="8" rx=".8" fill="rgb(0 0 0 / .3)" />
  </>
)

const PADDLE = (
  <>
    <path d="M9 1 C14 .6 19 4 19 10.4 C19 16.4 16 21.4 10 21.8 C5 22.1 1.5 18.4 1.5 12.4 C1.5 6.2 4 1.5 9 1 Z" fill="var(--kit)" stroke="rgb(0 0 0 / .2)" strokeWidth=".4" />
    <rect x="5" y="5" width="9" height="3.6" rx="1.8" fill="none" stroke="#111827" strokeWidth=".7" opacity=".7" />
    <path d="M6 16.5 Q10 19.5 14 16.5" stroke="#111827" strokeWidth=".7" fill="none" opacity=".7" />
    <g fill="rgb(255 255 255 / .45)">
      <circle cx="7" cy="11.5" r=".7" />
      <circle cx="10" cy="11.5" r=".7" />
      <circle cx="13" cy="11.5" r=".7" />
      <circle cx="8.5" cy="14" r=".7" />
      <circle cx="11.5" cy="14" r=".7" />
    </g>
  </>
)

/** The kit drawings, once per page; `Kit` uses them. */
export function KitSymbols() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <defs>
        <symbol id="kit-kickboard" viewBox="0 0 30 45">
          <path d="M3 12 C3 5 8 1.5 15 1.5 C22 1.5 27 5 27 12 L27.4 13 C25.6 14 25.6 18 27.4 19 L27 40 C27 42.6 25 44 22.5 44 L7.5 44 C5 44 3 42.6 3 40 L2.6 19 C4.4 18 4.4 14 2.6 13 Z" fill="var(--kit)" stroke="rgb(0 0 0 / .18)" strokeWidth=".4" />
          <path d="M3 29 C10 25.5 20 25.5 27 29 L27 40 C27 42.6 25 44 22.5 44 L7.5 44 C5 44 3 42.6 3 40 Z" fill="rgb(255 255 255 / .32)" />
          <path d="M6 8 C9 4.5 21 4.5 24 8" stroke="rgb(255 255 255 / .4)" strokeWidth=".8" fill="none" strokeLinecap="round" />
        </symbol>
        <symbol id="kit-buoy" viewBox="0 0 14 24">
          <ellipse cx="7" cy="6.6" rx="6.3" ry="6.1" fill="var(--kit)" />
          <ellipse cx="7" cy="17.4" rx="6.3" ry="6.1" fill="#14213d" />
          <rect x="2.4" y="9.6" width="9.2" height="4.8" fill="#14213d" />
          <rect x="2.4" y="9.6" width="9.2" height="2.4" fill="var(--kit)" />
          <path d="M2.4 12 H11.6" stroke="rgb(255 255 255 / .35)" strokeWidth=".3" />
          <ellipse cx="4.6" cy="4.4" rx="1.8" ry="2.3" fill="rgb(255 255 255 / .3)" />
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
          <path d="M3 1 H31 L32.2 22 L30 39 H19.6 L17 13.5 L14.4 39 H4 L1.8 22 Z" fill="#0b1220" />
          <path d="M28.2 1 H31 L32.2 22 L30 39 H26.6 L29 22 Z" fill="var(--kit)" />
          <path d="M5.8 1 H3 L1.8 22 L4 39 H7.4 L5 22 Z" fill="var(--kit)" />
          <rect x="3" y="1" width="28" height="3.2" fill="#1f2937" />
          <path d="M15.6 4.2 L15.6 7 M18.4 4.2 L18.4 7" stroke="#e5e7eb" strokeWidth=".6" />
          <path d="M9 6 L12.5 30 M25 6 L21.5 30" stroke="rgb(255 255 255 / .14)" strokeWidth=".5" />
        </symbol>
        <symbol id="kit-towel" viewBox="0 0 40 28">
          <rect x=".5" y="2" width="38" height="25" rx="2" fill="var(--kit)" />
          <path d="M38.5 4 V25 M37.2 3 V26 M35.9 2.4 V26.6" stroke="rgb(0 0 0 / .18)" strokeWidth=".5" />
          <rect x=".5" y="7" width="38" height="2.6" fill="rgb(255 255 255 / .85)" />
          <rect x=".5" y="19.4" width="38" height="2.6" fill="rgb(255 255 255 / .85)" />
          <path d="M2 2 H36" stroke="rgb(255 255 255 / .35)" strokeWidth=".8" />
        </symbol>
        <symbol id="kit-bag" viewBox="0 0 34 48">
          <clipPath id="kit-bag-clip">
            <rect x="2" y="6" width="30" height="40" rx="6" />
          </clipPath>
          <rect x="2" y="6" width="30" height="40" rx="6" fill="#1e293b" />
          <g clipPath="url(#kit-bag-clip)" stroke="rgb(255 255 255 / .16)" strokeWidth=".5">
            <path d="M-10 6 L30 46 M-4 6 L36 46 M2 6 L42 46 M8 6 L48 46 M14 6 L54 46 M20 6 L60 46 M-16 6 L24 46 M-22 6 L18 46" />
            <path d="M44 6 L4 46 M38 6 L-2 46 M32 6 L-8 46 M26 6 L-14 46 M20 6 L-20 46 M50 6 L10 46 M56 6 L16 46 M62 6 L22 46" />
          </g>
          <rect x="2" y="38" width="30" height="8" rx="3" fill="var(--kit)" />
          <path d="M8 6 Q17 1 26 6" stroke="#cbd5e1" strokeWidth="1" fill="none" />
          <circle cx="17" cy="3.2" r="1.4" fill="var(--kit)" />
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
          <path d="M10 1.5 V22.5" stroke="rgb(0 0 0 / .12)" strokeWidth=".6" />
          <ellipse cx="6.6" cy="7.5" rx="2.6" ry="4" fill="rgb(255 255 255 / .25)" />
          <ellipse cx="10" cy="12" rx="9" ry="11" fill="none" stroke="rgb(0 0 0 / .15)" strokeWidth=".4" />
        </symbol>
        <symbol id="kit-mat" viewBox="0 0 60 180">
          <rect x="2" y="2" width="56" height="150" rx="3" fill="var(--kit)" />
          <path d="M8 2 V152 M52 2 V152" stroke="rgb(255 255 255 / .18)" strokeWidth="1" />
          <rect x="0" y="146" width="60" height="32" rx="16" fill="var(--kit)" />
          <rect x="0" y="146" width="60" height="32" rx="16" fill="rgb(0 0 0 / .2)" />
          <path d="M6 162 H54" stroke="rgb(255 255 255 / .2)" strokeWidth="1.5" />
        </symbol>
      </defs>
    </svg>
  )
}
