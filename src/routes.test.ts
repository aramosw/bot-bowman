import { describe, expect, it } from 'vitest'
import { href, parseHash, type Route } from './routes'

describe('routes', () => {
  it.each<[string, Route]>([
    ['', { name: 'home' }],
    ['#/', { name: 'home' }],
    ['#/log/ps-2026-12-07-am', { name: 'log', plannedSessionId: 'ps-2026-12-07-am' }],
    ['#/log/new', { name: 'newLog' }],
    ['#/session/abc', { name: 'session', sessionId: 'abc' }],
    ['#/plan', { name: 'plan' }],
    ['#/plan/tpl-LA', { name: 'template', templateId: 'tpl-LA' }],
    ['#/readiness', { name: 'readiness' }],
    ['#/tests/week-1-0', { name: 'tests', weekPlanId: 'week-1-0' }],
    ['#/tests', { name: 'home' }],
    ['#/niggles', { name: 'niggles' }],
    ['#/nowhere', { name: 'home' }],
  ])('%s', (hash, route) => {
    expect(parseHash(hash)).toEqual(route)
  })

  it('round-trips', () => {
    const route: Route = { name: 'log', plannedSessionId: 'ps-2026-12-07-am' }
    expect(parseHash(href(route))).toEqual(route)
  })
})
