// Hash routes (#/plan, #/log/<id>, …): work offline under the service worker, no server rewrites.
import { useSyncExternalStore } from 'react'

export type Route =
  | { name: 'home' }
  | { name: 'log'; plannedSessionId: string }
  | { name: 'newLog' }
  | { name: 'session'; sessionId: string }
  | { name: 'readiness' }
  | { name: 'plan' }
  | { name: 'template'; templateId: string }
  | { name: 'tests'; weekPlanId: string }
  | { name: 'settings' }
  | { name: 'niggles' }

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent)
  const [first, second] = parts
  switch (first) {
    case 'log':
      if (second === 'new') return { name: 'newLog' }
      return second ? { name: 'log', plannedSessionId: second } : { name: 'home' }
    case 'session':
      return second ? { name: 'session', sessionId: second } : { name: 'home' }
    case 'readiness':
      return { name: 'readiness' }
    case 'plan':
      return second ? { name: 'template', templateId: second } : { name: 'plan' }
    case 'tests':
      return second ? { name: 'tests', weekPlanId: second } : { name: 'home' }
    case 'settings':
      return { name: 'settings' }
    case 'niggles':
      return { name: 'niggles' }
    default:
      return { name: 'home' }
  }
}

/** Logging and entry screens: no tab bar, and on the phone no top bar either. */
const FOCUS = new Set<Route['name']>(['log', 'session', 'newLog', 'readiness', 'tests', 'niggles'])

export function isFocusRoute(route: Route): boolean {
  return FOCUS.has(route.name)
}

export function href(route: Route): string {
  switch (route.name) {
    case 'home':
      return '#/'
    case 'log':
      return `#/log/${encodeURIComponent(route.plannedSessionId)}`
    case 'newLog':
      return '#/log/new'
    case 'session':
      return `#/session/${encodeURIComponent(route.sessionId)}`
    case 'template':
      return `#/plan/${encodeURIComponent(route.templateId)}`
    case 'tests':
      return `#/tests/${encodeURIComponent(route.weekPlanId)}`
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
