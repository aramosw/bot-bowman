import { useLayoutEffect, useRef } from 'react'
import { href, isFocusRoute, type Route } from '../routes'
import { Icon, type IconName } from './Icon'
import { SyncDot } from './SyncStatus'
import { Wordmark } from './Wordmark'

const LINKS: Array<{ label: string; route: Route; icon: IconName }> = [
  { label: 'Calendar', route: { name: 'home' }, icon: 'calendar' },
  { label: 'Plan', route: { name: 'plan' }, icon: 'list' },
  { label: 'Coach', route: { name: 'coach' }, icon: 'chat' },
  { label: 'Settings', route: { name: 'settings' }, icon: 'sliders' },
]

const SECTION: Record<Route['name'], Route['name']> = {
  home: 'home',
  calendar: 'home',
  log: 'home',
  newLog: 'home',
  session: 'home',
  readiness: 'home',
  tests: 'home',
  niggles: 'home',
  plan: 'plan',
  template: 'plan',
  block: 'plan',
  settings: 'settings',
  coach: 'coach',
  chat: 'coach',
  debrief: 'coach',
  evidence: 'coach',
  welcome: 'home',
  signIn: 'settings',
  signUp: 'settings',
  reset: 'settings',
  start: 'home',
  guide: 'settings',
}

export function AppBar({ route }: { route: Route }) {
  const active = SECTION[route.name]
  const focus = isFocusRoute(route)
  const bar = useRef<HTMLElement>(null)

  // Publish the bar's height, so headers pinned below it (the calendar's) sit right under it.
  useLayoutEffect(() => {
    const el = bar.current
    if (!el) return
    const publish = () => document.documentElement.style.setProperty('--app-bar-h', `${el.offsetHeight}px`)
    publish()
    const observer = new ResizeObserver(publish)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  return (
    <>
      <header ref={bar} className={`app-bar${focus ? ' app-bar--focus' : ''}`}>
        <a className="app-name" href={href({ name: 'home' })}>
          <Wordmark />
        </a>
        <nav className="app-nav" aria-label="Main">
          {LINKS.map((l) => (
            <a
              key={l.label}
              href={href(l.route)}
              className={`app-nav__link${active === l.route.name ? ' app-nav__link--active' : ''}`}
              aria-current={active === l.route.name ? 'page' : undefined}
            >
              {l.label}
            </a>
          ))}
        </nav>
        <SyncDot />
      </header>
      {!focus && (
        <nav className="tab-bar" aria-label="Main">
          {LINKS.map((l) => (
            <a
              key={l.label}
              href={href(l.route)}
              className={`tab-bar__link${active === l.route.name ? ' tab-bar__link--active' : ''}`}
              aria-current={active === l.route.name ? 'page' : undefined}
            >
              <Icon name={l.icon} size={22} />
              {l.label}
            </a>
          ))}
        </nav>
      )}
    </>
  )
}
