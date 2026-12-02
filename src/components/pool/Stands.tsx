// The end of every app screen: gear left on the deck by the rail, then the viewing deck's stands,
// two rows of seats (the tab bar covers what's below them on the phone). The shell pushes these to
// the bottom, so a short screen still fills the phone and a long one ends where its content ends.
//
// Each screen has its own few pieces of kit, as drawn on the design canvas: placed on a 390 px phone,
// those on the right half measured from the right edge so they stay by it on wider screens. On the
// laptop, one spread along the deck, placed as a share of its width.
import type { CSSProperties } from 'react'
import type { Route } from '../../routes'

type KitFile =
  | 'bottle-red'
  | 'bottle-teal'
  | 'buoy-yellow'
  | 'cap-red'
  | 'dumbbell-blue'
  | 'dumbbell-red'
  | 'fins-teal'
  | 'kickboard-blue'
  | 'kickboard-red'
  | 'kickboard-yellow'
  | 'mat-teal'
  | 'paddles-red'
  | 'towel-navy'
  | 'towel-red'

/** One piece: drawing, left, top and width in px, turn in degrees. */
type Piece = [KitFile, number, number, number, number]

const PHONE_WIDTH = 390
const LAPTOP_WIDTH = 1440

export type Scene =
  | 'week'
  | 'day'
  | 'month'
  | 'readiness'
  | 'tests'
  | 'gym'
  | 'swim'
  | 'coachHome'
  | 'coach'
  | 'chat'
  | 'niggles'
  | 'plan'
  | 'template'
  | 'block'
  | 'settings'
  | 'start'

const SCENES: Record<Scene, Piece[]> = {
  week: [
    ['towel-navy', 18, 22, 48, -6],
    ['bottle-teal', 78, 30, 10, 9],
    ['dumbbell-red', 116, 72, 41, -4],
    ['dumbbell-blue', 166, 64, 41, 7],
    ['kickboard-blue', 260, 26, 36, 14],
    ['kickboard-yellow', 252, 18, 36, 8],
    ['fins-teal', 320, 44, 31, -12],
  ],
  day: [
    ['towel-red', 22, 34, 48, 5],
    ['bottle-teal', 86, 30, 10, -8],
    ['dumbbell-blue', 150, 58, 41, -12],
    ['buoy-yellow', 272, 30, 17, 10],
    ['cap-red', 312, 48, 24, -16],
  ],
  month: [
    ['kickboard-blue', 26, 26, 36, -10],
    ['fins-teal', 86, 40, 31, 8],
    ['towel-navy', 236, 32, 48, 4],
    ['bottle-red', 300, 36, 10, -6],
    ['dumbbell-red', 320, 74, 41, 9],
  ],
  readiness: [
    ['bottle-teal', 30, 34, 10, -12],
    ['towel-navy', 58, 30, 48, 9],
    ['mat-teal', 250, -60, 62, 80],
  ],
  tests: [
    ['kickboard-red', 24, 28, 36, -6],
    ['cap-red', 82, 46, 24, 18],
    ['towel-red', 254, 30, 48, -4],
    ['bottle-teal', 320, 34, 10, 10],
  ],
  gym: [
    ['mat-teal', 40, -54, 66, 84],
    ['dumbbell-blue', 176, 40, 41, -8],
    ['dumbbell-blue', 184, 64, 41, -3],
    ['towel-red', 262, 34, 48, 7],
    ['bottle-red', 330, 40, 10, -10],
  ],
  swim: [
    ['kickboard-blue', 24, 30, 36, -4],
    ['kickboard-red', 28, 24, 36, 3],
    ['buoy-yellow', 82, 44, 17, 16],
    ['fins-teal', 122, 32, 31, -9],
    ['paddles-red', 172, 52, 50, 5],
    ['cap-red', 240, 40, 24, -20],
    ['towel-navy', 280, 30, 48, -5],
    ['bottle-teal', 346, 40, 10, 8],
  ],
  coachHome: [
    ['towel-navy', 20, 30, 48, -5],
    ['bottle-teal', 82, 36, 10, 9],
    ['fins-teal', 270, 34, 31, 16],
    ['buoy-yellow', 324, 44, 17, -8],
  ],
  coach: [
    ['towel-red', 30, 34, 48, -8],
    ['bottle-teal', 96, 40, 10, 12],
    ['buoy-yellow', 318, 36, 17, -14],
  ],
  chat: [
    ['fins-teal', 30, 36, 31, -10],
    ['kickboard-blue', 300, 30, 36, 12],
  ],
  niggles: [
    ['paddles-red', 34, 40, 50, -14],
    ['towel-red', 236, 30, 48, 6],
    ['bottle-teal', 302, 40, 10, -10],
  ],
  plan: [
    ['dumbbell-blue', 26, 40, 41, -10],
    ['dumbbell-blue', 32, 64, 41, -4],
    ['bottle-teal', 96, 36, 10, 6],
    ['paddles-red', 230, 50, 50, -8],
    ['towel-navy', 300, 30, 48, 6],
  ],
  template: [
    ['dumbbell-red', 24, 46, 41, 8],
    ['bottle-red', 86, 32, 10, -8],
    ['mat-teal', 210, -56, 64, 94],
  ],
  block: [
    ['kickboard-yellow', 24, 30, 36, 6],
    ['buoy-yellow', 76, 46, 17, -12],
    ['dumbbell-blue', 250, 56, 41, 4],
    ['towel-red', 310, 28, 48, -9],
  ],
  settings: [
    ['kickboard-red', 28, 26, 36, 10],
    ['buoy-yellow', 84, 44, 17, -6],
    ['dumbbell-blue', 220, 52, 41, -4],
    ['towel-navy', 296, 30, 48, 8],
  ],
  start: [
    ['towel-navy', 24, 28, 48, -7],
    ['bottle-teal', 86, 36, 10, 8],
    ['cap-red', 120, 54, 24, -20],
    ['dumbbell-blue', 250, 44, 41, 6],
    ['fins-teal', 318, 30, 31, -12],
  ],
}

const LAPTOP: Piece[] = [
  ['mat-teal', 120, -50, 70, 86],
  ['dumbbell-blue', 300, 40, 44, -6],
  ['dumbbell-red', 352, 50, 44, 4],
  ['towel-navy', 620, 30, 54, -4],
  ['bottle-teal', 690, 36, 11, 10],
  ['kickboard-red', 1010, 28, 40, -8],
  ['kickboard-yellow', 1018, 20, 40, 2],
  ['fins-teal', 1082, 40, 34, 14],
  ['paddles-red', 1140, 52, 54, -6],
  ['cap-red', 1230, 38, 26, 18],
]

/** Which kit lies by the rail on a route's screen. */
export function sceneOf(route: Route): Scene {
  switch (route.name) {
    case 'calendar':
      return route.view === 'day' ? 'day' : route.view === 'month' ? 'month' : 'week'
    case 'log':
    case 'session':
    case 'newLog':
      return 'gym'
    case 'readiness':
      return 'readiness'
    case 'tests':
    case 'analytics':
      return 'tests'
    case 'coach':
      return 'coachHome'
    case 'debrief':
    case 'evidence':
      return 'coach'
    case 'chat':
      return 'chat'
    case 'niggles':
      return 'niggles'
    case 'plan':
      return 'plan'
    case 'template':
      return 'template'
    case 'block':
      return 'block'
    case 'settings':
    case 'guide':
      return 'settings'
    case 'start':
      return 'start'
    default:
      return 'week'
  }
}

function phoneStyle([, left, top, width, turn]: Piece): CSSProperties {
  const centre = left + width / 2
  const side = centre > PHONE_WIDTH / 2 ? { right: PHONE_WIDTH - left - width } : { left }
  return { ...side, top, width, transform: `rotate(${turn}deg)` }
}

function laptopStyle([, left, top, width, turn]: Piece): CSSProperties {
  return { left: `${(left / LAPTOP_WIDTH) * 100}%`, top, width, transform: `rotate(${turn}deg)` }
}

export function Stands({ scene }: { scene: Scene }) {
  return (
    <>
      <div className="kitrow" aria-hidden="true">
        {SCENES[scene].map((p, i) => (
          <img key={`p${i}`} className="gear gear--phone" src={`/kit/${p[0]}.svg`} alt="" style={phoneStyle(p)} />
        ))}
        {LAPTOP.map((p, i) => (
          <img key={`l${i}`} className="gear gear--laptop" src={`/kit/${p[0]}.svg`} alt="" style={laptopStyle(p)} />
        ))}
      </div>
      <div className="stands" aria-hidden="true" />
    </>
  )
}
