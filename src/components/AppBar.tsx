import { href, isFocusRoute, type Route } from '../routes'
import { Icon, type IconName } from './Icon'
import { Caustics, useWaterSlotRef } from './pool/Water'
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

/** The water at the top of the screen: the logo, the main links on the laptop and the sync state, then
    the screen's own header (WaterHeader). Below it the gutter, then the deck. The tab bar on the phone. */
export function AppBar({ route }: { route: Route }) {
  const active = SECTION[route.name]
  const focus = isFocusRoute(route)
  const slot = useWaterSlotRef()

  return (
    <>
      <header className={`pool-head${focus ? ' pool-head--focus' : ''}`}>
        <Caustics />
        <div className="pool-head__inner">
          <div className="app-bar">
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
          </div>
          <div className="pool-head__slot" ref={slot} />
        </div>
      </header>
      <div className="gutter" aria-hidden="true" />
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
