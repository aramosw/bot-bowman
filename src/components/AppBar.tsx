import { href, type Route } from '../routes'
import { Icon, type IconName } from './Icon'
import { SyncDot } from './SyncStatus'

const LINKS: Array<{ label: string; route: Route; icon: IconName }> = [
  { label: 'Calendar', route: { name: 'home' }, icon: 'calendar' },
  { label: 'Plan', route: { name: 'plan' }, icon: 'list' },
  { label: 'Settings', route: { name: 'settings' }, icon: 'sliders' },
]

const SECTION: Record<Route['name'], Route['name']> = {
  home: 'home',
  log: 'home',
  newLog: 'home',
  session: 'home',
  readiness: 'home',
  tests: 'home',
  niggles: 'home',
  plan: 'plan',
  template: 'plan',
  settings: 'settings',
}

/** Logging and entry screens: no tab bar, and on the phone no top bar either. */
const FOCUS = new Set<Route['name']>(['log', 'session', 'newLog', 'readiness', 'tests', 'niggles'])

export function isFocusRoute(route: Route): boolean {
  return FOCUS.has(route.name)
}

export function AppBar({ route }: { route: Route }) {
  const active = SECTION[route.name]
  const focus = isFocusRoute(route)
  return (
    <>
      <header className={`app-bar${focus ? ' app-bar--focus' : ''}`}>
        <a className="app-name" href={href({ name: 'home' })}>
          Bot Bowman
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
