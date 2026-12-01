// The landing page's pace clock: time left until the coming Monday, and the seven-segment digits.

/** 00:00 on the next Monday after `now` (a week on, if it is Monday already). */
export function nextMonday(now: Date): Date {
  const days = (8 - now.getDay()) % 7 || 7
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, 0, 0, 0)
}

export interface TimeLeft {
  days: number
  hours: number
  minutes: number
  seconds: number
}

export function timeLeft(now: Date, target: Date): TimeLeft {
  const left = Math.max(0, Math.floor((target.getTime() - now.getTime()) / 1000))
  return {
    days: Math.floor(left / 86400),
    hours: Math.floor((left % 86400) / 3600),
    minutes: Math.floor((left % 3600) / 60),
    seconds: left % 60,
  }
}

/** Segment shapes on a 36 × 64 digit: a top, b top right, c bottom right, d bottom, e bottom left, f top left, g middle. */
export const SEGMENTS: Record<string, string> = {
  a: '6,3 9,0 27,0 30,3 27,6 9,6',
  b: '32,5 35,8 35,27 32,30 29,27 29,8',
  c: '32,34 35,37 35,56 32,59 29,56 29,37',
  d: '6,61 9,58 27,58 30,61 27,64 9,64',
  e: '4,34 7,37 7,56 4,59 1,56 1,37',
  f: '4,5 7,8 7,27 4,30 1,27 1,8',
  g: '6,32 9,29 27,29 30,32 27,35 9,35',
}

const LIT = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg']

/** The segments lit for a digit 0–9. */
export function litSegments(digit: number): string {
  return LIT[digit] ?? ''
}
