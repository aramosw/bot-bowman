import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { href, isFocusRoute, type Route } from '../routes'
import { Icon, type IconName } from './Icon'
import { Caustics, useWaterSlotRef } from './pool/Water'
import { SyncDot } from './SyncStatus'
import { Wordmark } from './Wordmark'

/** `wide`: left off the phone's tab bar (its charts are for a bigger screen); tablets and laptops keep it. */
const LINKS: Array<{ label: string; route: Route; icon: IconName; wide?: boolean }> = [
  { label: 'Calendar', route: { name: 'home' }, icon: 'calendar' },
  { label: 'Plan', route: { name: 'plan' }, icon: 'list' },
  { label: 'Analytics', route: { name: 'analytics' }, icon: 'chart', wide: true },
  { label: 'Coach', route: { name: 'coach' }, icon: 'chat' },
  { label: 'Settings', route: { name: 'settings' }, icon: 'sliders' },
]
const PHONE_LINKS = LINKS.filter((l) => !l.wide)

const SECTION: Record<Route['name'], Route['name']> = {
  home: 'home',
  calendar: 'home',
  log: 'home',
  print: 'home',
  newLog: 'home',
  session: 'home',
  readiness: 'home',
  tests: 'analytics',
  analytics: 'analytics',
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

/** The tab a route belongs to; a change of section is a change of tab. */
export function sectionOf(route: Route): Route['name'] {
  return SECTION[route.name]
}

/** Where the laptop nav's pill sits: over the active link, measured, so it can slide between links. */
function usePill(active: string) {
  const nav = useRef<HTMLElement>(null)
  const [pill, setPill] = useState<CSSProperties | undefined>()
  const [moved, setMoved] = useState(false)
  useLayoutEffect(() => {
    const place = () => {
      const link = nav.current?.querySelector<HTMLElement>('[aria-current="page"]')
      if (!link) return setPill(undefined)
      setPill({ width: link.offsetWidth, transform: `translateX(${link.offsetLeft}px)` })
    }
    place()
    window.addEventListener('resize', place)
    // Fonts load late and change the links' widths.
    void document.fonts?.ready.then(place)
    return () => window.removeEventListener('resize', place)
  }, [active])
  // No slide on the first placing, only when the section changes after.
  useLayoutEffect(() => {
    if (pill && !moved) requestAnimationFrame(() => setMoved(true))
  }, [pill, moved])
  return { nav, pill, moved }
}

/** The water at the top of the screen: the logo, the main links on the laptop and the sync state, then
    the screen's own header (WaterHeader). Below it the gutter, then the deck. The tab bar on the phone. */
export function AppBar({ route }: { route: Route }) {
  const active = SECTION[route.name]
  const focus = isFocusRoute(route)
  const slot = useWaterSlotRef()
  const { nav, pill, moved } = usePill(active)
  const tab = LINKS.findIndex((l) => l.route.name === active)
  const phoneTab = PHONE_LINKS.findIndex((l) => l.route.name === active)

  return (
    <>
      <header className={`pool-head${focus ? ' pool-head--focus' : ''}`}>
        <Caustics />
        <div className="pool-head__inner">
          <div className="app-bar">
            <a className="app-name" href={href({ name: 'home' })}>
              <Wordmark />
            </a>
            <nav className="app-nav" aria-label="Main" ref={nav}>
              {pill && <span className={`app-nav__pill${moved ? ' app-nav__pill--moves' : ''}`} style={pill} aria-hidden="true" />}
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
        <nav
          className={`tab-bar${phoneTab < 0 ? ' tab-bar--none-on-phone' : ''}`}
          aria-label="Main"
          style={{ '--tab': Math.max(0, tab), '--tab-phone': Math.max(0, phoneTab) } as CSSProperties}
        >
          {tab >= 0 && <span className="tab-bar__float" aria-hidden="true" />}
          {LINKS.map((l) => (
            <a
              key={l.label}
              href={href(l.route)}
              className={`tab-bar__link${l.wide ? ' tab-bar__link--wide' : ''}${active === l.route.name ? ' tab-bar__link--active' : ''}`}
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
