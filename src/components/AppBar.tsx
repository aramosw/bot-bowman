import { href, type Route } from '../routes'
import { SyncDot } from './SyncStatus'

const LINKS: Array<{ label: string; route: Route }> = [
  { label: 'Week', route: { name: 'home' } },
  { label: 'Plan', route: { name: 'plan' } },
  { label: 'Import', route: { name: 'import' } },
  { label: 'Settings', route: { name: 'settings' } },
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
  import: 'import',
  settings: 'settings',
}

export function AppBar({ route }: { route: Route }) {
  const active = SECTION[route.name]
  return (
    <header className="app-bar">
      <span className="app-bar__brand">
        <a className="app-name" href={href({ name: 'home' })}>
          Bot Bowman
        </a>
        <SyncDot />
      </span>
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
    </header>
  )
}
