import { describe, expect, it } from 'vitest'
import { href, isPublicRoute, isStandaloneRoute, parseHash, type Route } from './routes'

describe('routes', () => {
  it.each<[string, Route]>([
    ['', { name: 'home' }],
    ['#/', { name: 'home' }],
    ['#/log/ps-2026-12-07-am', { name: 'log', plannedSessionId: 'ps-2026-12-07-am' }],
    ['#/log/new', { name: 'newLog' }],
    ['#/print/ps-2026-12-09-pm', { name: 'print', plannedSessionId: 'ps-2026-12-09-pm' }],
    ['#/print', { name: 'home' }],
    ['#/session/abc', { name: 'session', sessionId: 'abc' }],
    ['#/plan', { name: 'plan' }],
    ['#/plan/tpl-LA', { name: 'template', templateId: 'tpl-LA' }],
    ['#/readiness', { name: 'readiness' }],
    ['#/tests/week-1-0', { name: 'tests', weekPlanId: 'week-1-0' }],
    ['#/tests', { name: 'home' }],
    ['#/block/new', { name: 'block', blockId: 'new' }],
    ['#/block', { name: 'plan' }],
    ['#/niggles', { name: 'niggles' }],
    ['#/coach', { name: 'coach' }],
    ['#/chat/chat-1', { name: 'chat', conversationId: 'chat-1' }],
    ['#/chat', { name: 'coach' }],
    ['#/debrief/s-ps-1', { name: 'debrief', sessionId: 's-ps-1' }],
    ['#/evidence', { name: 'evidence' }],
    ['#/nowhere', { name: 'home' }],
    ['#/welcome', { name: 'welcome' }],
    ['#/sign-in', { name: 'signIn' }],
    ['#/sign-up', { name: 'signUp' }],
    ['#/reset', { name: 'reset' }],
    ['#/start', { name: 'start' }],
    ['#/guide', { name: 'guide' }],
    ['#/day/2026-12-09', { name: 'calendar', view: 'day', date: '2026-12-09' }],
    ['#/week/2026-12-09', { name: 'calendar', view: 'week', date: '2026-12-07' }],
    ['#/month/2026-12', { name: 'calendar', view: 'month', date: '2026-12-01' }],
    ['#/day/2026-02-30', { name: 'home' }],
    ['#/week', { name: 'home' }],
    ['#/month/2026-13', { name: 'home' }],
  ])('%s', (hash, route) => {
    expect(parseHash(hash)).toEqual(route)
  })

  it.each<Route>([
    { name: 'log', plannedSessionId: 'ps-2026-12-07-am' },
    { name: 'chat', conversationId: 'chat-1' },
    { name: 'debrief', sessionId: 's-ps-1' },
    { name: 'calendar', view: 'day', date: '2026-12-09' },
    { name: 'calendar', view: 'week', date: '2026-12-07' },
    { name: 'calendar', view: 'month', date: '2026-12-01' },
    { name: 'signIn' },
    { name: 'signUp' },
    { name: 'reset' },
    { name: 'start' },
    { name: 'guide' },
    { name: 'welcome' },
  ])('round-trips %o', (route) => {
    expect(parseHash(href(route))).toEqual(route)
  })

  it('writes weeks by their Monday and months by year and month', () => {
    expect(href({ name: 'calendar', view: 'week', date: '2026-12-10' })).toBe('#/week/2026-12-07')
    expect(href({ name: 'calendar', view: 'month', date: '2026-12-31' })).toBe('#/month/2026-12')
  })

  it('opens the landing, sign-in pages and guide to signed-out visitors, and nothing else', () => {
    expect(isPublicRoute({ name: 'guide' })).toBe(true)
    expect(isPublicRoute({ name: 'signUp' })).toBe(true)
    expect(isPublicRoute({ name: 'home' })).toBe(false)
    expect(isPublicRoute({ name: 'start' })).toBe(false)
    expect(isStandaloneRoute({ name: 'guide' })).toBe(false)
    expect(isStandaloneRoute({ name: 'welcome' })).toBe(true)
  })
})
