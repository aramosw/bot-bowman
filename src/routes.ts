// Hash routes (#/plan, #/log/<id>, …): work offline under the service worker, no server rewrites.
import { useSyncExternalStore } from 'react'
import type { CalendarView } from './lib/calendar'
import { firstOfMonth, isIsoDate, isIsoMonth, mondayOf, monthOf, type IsoDate } from './lib/dates'

export type Route =
  | { name: 'home' }
  /** A day, week (keyed by its Monday) or month (keyed by its 1st) of the calendar. */
  | { name: 'calendar'; view: CalendarView; date: IsoDate }
  | { name: 'log'; plannedSessionId: string }
  /** A planned swim as a printable sheet (SWIM-9), without the app around it. */
  | { name: 'print'; plannedSessionId: string }
  | { name: 'newLog' }
  | { name: 'session'; sessionId: string }
  | { name: 'readiness' }
  | { name: 'plan' }
  | { name: 'template'; templateId: string }
  /** A block's editor; `new` creates one. */
  | { name: 'block'; blockId: string }
  | { name: 'tests'; weekPlanId: string }
  /** Tests, gym, swim and fatigue across a block (S7); the block on show, or the current one. */
  | { name: 'analytics'; blockId?: string }
  | { name: 'settings' }
  | { name: 'niggles' }
  /** The coach: pending proposals and conversations (S6). */
  | { name: 'coach' }
  | { name: 'chat'; conversationId: string }
  /** The debrief of a logged session (COACH-1). */
  | { name: 'debrief'; sessionId: string }
  | { name: 'evidence' }
  /** The landing page for signed-out visitors. */
  | { name: 'welcome' }
  | { name: 'signIn' }
  | { name: 'signUp' }
  /** Forgotten password: email, code, new password. */
  | { name: 'reset' }
  /** Get started after sign-up: welcome, plan, next steps. */
  | { name: 'start' }
  /** How to use each screen, and the weekly workflow. */
  | { name: 'guide' }

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent)
  const [first, second] = parts
  switch (first) {
    case 'day':
      return second && isIsoDate(second) ? { name: 'calendar', view: 'day', date: second } : { name: 'home' }
    case 'week':
      return second && isIsoDate(second) ? { name: 'calendar', view: 'week', date: mondayOf(second) } : { name: 'home' }
    case 'month':
      return second && isIsoMonth(second) ? { name: 'calendar', view: 'month', date: firstOfMonth(second) } : { name: 'home' }
    case 'log':
      if (second === 'new') return { name: 'newLog' }
      return second ? { name: 'log', plannedSessionId: second } : { name: 'home' }
    case 'print':
      return second ? { name: 'print', plannedSessionId: second } : { name: 'home' }
    case 'session':
      return second ? { name: 'session', sessionId: second } : { name: 'home' }
    case 'readiness':
      return { name: 'readiness' }
    case 'plan':
      return second ? { name: 'template', templateId: second } : { name: 'plan' }
    case 'tests':
      return second ? { name: 'tests', weekPlanId: second } : { name: 'home' }
    case 'block':
      return second ? { name: 'block', blockId: second } : { name: 'plan' }
    case 'analytics':
      return second ? { name: 'analytics', blockId: second } : { name: 'analytics' }
    case 'settings':
      return { name: 'settings' }
    case 'niggles':
      return { name: 'niggles' }
    case 'coach':
      return { name: 'coach' }
    case 'chat':
      return second ? { name: 'chat', conversationId: second } : { name: 'coach' }
    case 'debrief':
      return second ? { name: 'debrief', sessionId: second } : { name: 'coach' }
    case 'evidence':
      return { name: 'evidence' }
    case 'welcome':
      return { name: 'welcome' }
    case 'sign-in':
      return { name: 'signIn' }
    case 'sign-up':
      return { name: 'signUp' }
    case 'reset':
      return { name: 'reset' }
    case 'start':
      return { name: 'start' }
    case 'guide':
      return { name: 'guide' }
    default:
      return { name: 'home' }
  }
}

/** Logging and entry screens: no tab bar, and on the phone no top bar either. */
const FOCUS = new Set<Route['name']>([
  'log',
  'session',
  'newLog',
  'readiness',
  'tests',
  'niggles',
  'chat',
  'debrief',
  'start',
])

export function isFocusRoute(route: Route): boolean {
  return FOCUS.has(route.name)
}

/** Pages a signed-out visitor sees without the app shell: the landing page and the sign-in pages. */
const STANDALONE = new Set<Route['name']>(['welcome', 'signIn', 'signUp', 'reset'])

export function isStandaloneRoute(route: Route): boolean {
  return STANDALONE.has(route.name)
}

/** Pages open to a signed-out visitor who hasn't chosen to use the app without an account. */
const PUBLIC = new Set<Route['name']>([...STANDALONE, 'guide'])

export function isPublicRoute(route: Route): boolean {
  return PUBLIC.has(route.name)
}

export function href(route: Route): string {
  switch (route.name) {
    case 'home':
      return '#/'
    case 'calendar':
      if (route.view === 'month') return `#/month/${monthOf(route.date)}`
      return `#/${route.view}/${route.view === 'week' ? mondayOf(route.date) : route.date}`
    case 'log':
      return `#/log/${encodeURIComponent(route.plannedSessionId)}`
    case 'print':
      return `#/print/${encodeURIComponent(route.plannedSessionId)}`
    case 'newLog':
      return '#/log/new'
    case 'session':
      return `#/session/${encodeURIComponent(route.sessionId)}`
    case 'template':
      return `#/plan/${encodeURIComponent(route.templateId)}`
    case 'tests':
      return `#/tests/${encodeURIComponent(route.weekPlanId)}`
    case 'block':
      return `#/block/${encodeURIComponent(route.blockId)}`
    case 'analytics':
      return route.blockId ? `#/analytics/${encodeURIComponent(route.blockId)}` : '#/analytics'
    case 'chat':
      return `#/chat/${encodeURIComponent(route.conversationId)}`
    case 'debrief':
      return `#/debrief/${encodeURIComponent(route.sessionId)}`
    case 'signIn':
      return '#/sign-in'
    case 'signUp':
      return '#/sign-up'
    default:
      return `#/${route.name}`
  }
}

export function navigate(route: Route): void {
  window.location.hash = href(route)
}

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash)
  return parseHash(hash)
}
