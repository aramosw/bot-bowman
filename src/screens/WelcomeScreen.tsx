import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { Icon, type IconName } from '../components/Icon'
import { Deck, KitZone } from '../components/pool/Deck'
import { CoachExample, FatigueExamples, OfflineExample, SwimSetExample, WeekExample } from '../components/pool/Examples'
import { Kit, KitSymbols, type KitName } from '../components/pool/Kit'
import { Lane } from '../components/pool/Lane'
import { PoolWater } from '../components/pool/PoolWater'
import { Wordmark } from '../components/Wordmark'
import type { AuthState } from '../hooks/useAuth'
import { heldPalette, holdPalette, type Palette } from '../lib/palette'
import { href } from '../routes'
import { AuthScreen, type AuthMode } from './AuthScreen'

const FEATURES: Array<{ icon: IconName; colour?: string; title: string; body: string; soon?: string }> = [
  {
    icon: 'calendar',
    title: 'Calendar',
    body: 'Day, week and month views of your training blocks. Every session in its slot, with its status at a glance. Move a session within its week in a tap.',
  },
  {
    icon: 'dumbbell',
    colour: 'var(--gym)',
    title: 'Gym Logging',
    body: 'Set by set, with last time’s numbers beside you. Substitute, skip or add an exercise, then finish with session RPE and load.',
  },
  {
    icon: 'waves',
    title: 'Swim Logging',
    body: 'Built for wet hands on the pool deck. Log a whole set as planned, as a summary or rep by rep, from the pace clock or video.',
  },
  {
    icon: 'stopwatch',
    colour: 'var(--test)',
    title: 'Tests',
    body: 'Test weeks with a checklist, your results, and the numbers worked out from them.',
  },
  {
    icon: 'pulse',
    colour: 'var(--warn)',
    title: 'Fatigue Signals',
    body: 'Jump drops, slowing reps, rising stroke counts and load spikes, read from what you log.',
  },
  {
    icon: 'chat',
    title: 'AI Coach',
    body: 'Debriefs after a session and proposes changes to your plan with the evidence behind them. You accept or reject each one.',
    soon: 'Coach credits coming soon',
  },
]

const STEPS = [
  { title: 'Plan', body: 'Build your blocks, week types and sessions, or start from the starter plan and change it.' },
  { title: 'Log', body: 'Readiness in the morning, then each gym and swim session as you finish it.' },
  { title: 'Review', body: 'Watch the signals, enter test results, and adjust the next week.' },
]

/** The headline, a word at a time (styles/pool.css staggers them by `--d`). */
const HEADLINE = ['Sets', 'in', 'the', 'gym.', null, 'Splits', 'in', 'the', 'pool.'] as const
/** Each word's place in the headline, counting words only (not the line break). */
const WORD_AT = HEADLINE.map((word, i) => (word === null ? -1 : HEADLINE.slice(0, i).filter((w) => w !== null).length))
function Headline() {
  return (
    <h1>
      {HEADLINE.map((word, i) =>
        word === null ? (
          <br key={i} />
        ) : (
          <span key={i}>
            <span className={`w${word === 'Splits' ? ' accent' : ''}`} style={{ '--d': WORD_AT[i] } as CSSProperties}>
              {word}
            </span>
            {HEADLINE[i + 1] ? ' ' : ''}
          </span>
        ),
      )}
    </h1>
  )
}

/** Kit floating in a lane, at 1.5 px per cm. `turn` is its resting angle. */
function Drift({ name, colour, turn, style }: { name: KitName; colour: string; turn: number; style: CSSProperties }) {
  return (
    <div className="drift" style={{ '--s': 1.5, '--r': `${turn}deg`, ...style } as CSSProperties} aria-hidden="true">
      <Kit name={name} colour={colour} />
    </div>
  )
}

/** Fades each lane's panels up as they scroll into view; everything shows at once when motion is reduced. */
function useReveal() {
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = root.current
    if (!el || !('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const below = Array.from(el.querySelectorAll<HTMLElement>('.reveal')).filter((i) => i.getBoundingClientRect().top > window.innerHeight * 0.9)
    below.forEach((i) => i.classList.add('reveal--waiting'))
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue
          e.target.classList.remove('reveal--waiting')
          io.unobserve(e.target)
        }
      },
      { rootMargin: '0px 0px -8% 0px' },
    )
    below.forEach((i) => io.observe(i))
    // The ropes' wave runs only on ropes in view, so the beads off screen cost nothing.
    const ropes = new IntersectionObserver(
      (entries) => {
        for (const e of entries) e.target.classList.toggle('is-live', e.isIntersecting)
      },
      { rootMargin: '60px 0px' },
    )
    el.querySelectorAll('.hrope').forEach((r) => ropes.observe(r))
    // Lanes and the deck as they arrive: lane numbers slide in, the deck's kit scatters into place.
    // Leaving downwards (scrolling back up past one) resets it for next time.
    const seen = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) e.target.classList.add('is-seen')
          else if (e.boundingClientRect.top > 0) e.target.classList.remove('is-seen')
        }
      },
      { threshold: 0.12 },
    )
    el.querySelectorAll('.lane, .deck').forEach((l) => seen.observe(l))
    return () => {
      io.disconnect()
      ropes.disconnect()
      seen.disconnect()
    }
  }, [])
  return root
}

/**
 * The landing page for signed-out visitors (AUTH-7), seen from above a big pool: a lane per section
 * in the order of How It Works, then the deck with the countdown to Monday.
 */
export function WelcomeScreen({ auth, panel = null }: { auth: AuthState; panel?: AuthMode | null }) {
  const signedIn = auth.status === 'signed-in'
  const root = useReveal()
  const settled = useSettled()
  useBarHeight(root)
  useScrollLock(!!panel)

  const ctas = signedIn ? (
    <a className="button button--primary button--large" href={href({ name: 'home' })}>
      Open Your Calendar
    </a>
  ) : (
    <>
      <a className="button button--primary button--large" href={href({ name: 'signUp' })}>
        Get Started
        <span className="arrow" aria-hidden="true">
          →
        </span>
      </a>
      <a className="button button--large" href={href({ name: 'signIn' })}>
        Sign In
      </a>
    </>
  )

  return (
    <div className={`poolpage${panel ? ' auth-on' : ''}${settled ? '' : ' no-anim'}`} ref={root}>
      <KitSymbols />
      <LandingBar signedIn={signedIn} current={panel} />

      <div className="world">
        <PoolWater />
        <div className="pool" inert={!!panel}>
          <div className="lanes">
            <div className="poolend" aria-hidden="true" />
            <Lane no={1} rope={false} hero>
              <div className="copy panel">
                <Headline />
                <p>Plan your training, log every session in seconds, keep your workload in check and get suggestions on what to change next.</p>
                <div className="ctas">{ctas}</div>
                <ul className="proof">
                  <li>Works offline</li>
                  <li>Syncs your phone and laptop</li>
                  <li>Swim and gym in one log</li>
                </ul>
              </div>
            </Lane>

            <Lane no={2} id="how">
              <div className="sheet reveal">
                <div className="sheet__head">
                  <p className="eyebrow">How it works</p>
                  <h2>Plan, log, review. Repeat each week.</h2>
                </div>
                <ol className="steps">
                  {STEPS.map((s, i) => (
                    <li key={s.title}>
                      <span className="steps__no">{String(i + 1).padStart(2, '0')}</span>
                      <h3>{s.title}</h3>
                      <p>{s.body}</p>
                    </li>
                  ))}
                </ol>
              </div>
            </Lane>

            <Lane no={3} split>
              <div className="copy panel reveal">
                <p className="eyebrow">Fits around your training</p>
                <h2>Bring the training you already do</h2>
                <p>Club sessions, a coach’s programme or your own gym split: put your sessions on the days and times you train, and the calendar takes it from there.</p>
              </div>
              <div className="example reveal reveal--late">
                <WeekExample />
              </div>
            </Lane>

            <Lane no={4} split flip drift={<Drift name="kickboard" colour="#1d6fe0" turn={18} style={{ right: '3%', top: '18%' }} />}>
              <div className="copy panel reveal">
                <p className="eyebrow">Logging</p>
                <h2>Log it before you’re dry</h2>
                <p>Tap As Planned for the warm-up, then enter the main set rep by rep from the pace clock. Last week’s times sit beside this week’s.</p>
              </div>
              <div className="example reveal reveal--late">
                <SwimSetExample />
              </div>
            </Lane>

            <Lane no={5} split id="offline">
              <div className="copy panel reveal">
                <p className="eyebrow">Works offline</p>
                <h2>No signal at the pool? Log anyway.</h2>
                <p>Everything saves on your phone first, so poolside and basement gyms don’t matter. It syncs to your account, and your laptop, as soon as you’re back online.</p>
              </div>
              <div className="example reveal reveal--late">
                <OfflineExample />
              </div>
            </Lane>

            <Lane no={6} split flip drift={<Drift name="buoy" colour="#ffc53d" turn={-24} style={{ left: '3%', bottom: '16%', animationDuration: '7s' }} />}>
              <div className="copy panel reveal">
                <p className="eyebrow">Fatigue</p>
                <h2>See fatigue before it costs you</h2>
                <p>Your jumps, rep times and stroke counts are checked against your recent sessions. When they slip, you see which ones and by how much.</p>
              </div>
              <div className="example reveal reveal--late">
                <FatigueExamples />
              </div>
            </Lane>

            <Lane
              no={7}
              split
              drift={
                <>
                  <Drift name="kickboard" colour="#ef4444" turn={30} style={{ right: '4%', top: '30%', animationDuration: '8s' }} />
                  <Drift name="buoy" colour="#22c55e" turn={60} style={{ left: '4%', top: '22%', animationDuration: '9s' }} />
                </>
              }
            >
              <div className="copy panel reveal">
                <p className="eyebrow">AI coach</p>
                <h2>Suggestions you can check</h2>
                <p>Ask the coach about a missed session or a heavy week. Each change comes with its reasoning, and nothing moves until you accept it.</p>
              </div>
              <div className="example reveal reveal--late">
                <CoachExample />
              </div>
            </Lane>

            <Lane no={8}>
              <div className="sheet reveal">
                <div className="sheet__head">
                  <p className="eyebrow">Everything in one place</p>
                  <h2>One home for the pool and the gym</h2>
                </div>
                <ul className="features">
                  {FEATURES.map((f) => (
                    <li key={f.title} style={f.colour ? ({ '--k': f.colour } as CSSProperties) : undefined}>
                      <span className="features__icon">
                        <Icon name={f.icon} size={20} />
                      </span>
                      <h3>{f.title}</h3>
                      <p>{f.body}</p>
                      {f.soon && <span className="features__soon">{f.soon}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            </Lane>

          </div>
          <Deck ctas={ctas} footer={<PoolFooter signedIn={signedIn} />} />
        </div>
      </div>
      <EndDeck panel={panel} auth={auth} />
      {import.meta.env.DEV && <PaletteSwitcher />}
    </div>
  )
}

/** False for the first frames, so a page opened straight onto Sign In starts there instead of panning in. */
function useSettled() {
  const [settled, setSettled] = useState(false)
  useEffect(() => {
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setSettled(true))
    })
    return () => cancelAnimationFrame(frame)
  }, [])
  return settled
}

/** Keeps `--barh` at the top bar's height: the pool runs on under the bar, and the card sits below it. */
function useBarHeight(root: RefObject<HTMLDivElement | null>) {
  useLayoutEffect(() => {
    const el = root.current
    const bar = el?.querySelector<HTMLElement>('.landing__bar')
    if (!el || !bar) return
    const update = () => el.style.setProperty('--barh', `${bar.offsetHeight}px`)
    update()
    const ro = new ResizeObserver(update)
    ro.observe(bar)
    return () => ro.disconnect()
  }, [root])
}

/** While the end deck is open the page holds still where it was, so closing it returns to the same lane. */
function useScrollLock(locked: boolean) {
  useEffect(() => {
    document.documentElement.classList.toggle('pool-locked', locked)
    return () => document.documentElement.classList.remove('pool-locked')
  }, [locked])
}

/**
 * The deck at the end of the pool, for Sign In, Create Account and Reset: the card, with kit round it.
 * It rides in from the right as the pool pans across, and keeps the last card while it rides out.
 */
function EndDeck({ panel, auth }: { panel: AuthMode | null; auth: AuthState }) {
  const [shown, setShown] = useState(panel)
  if (panel && panel !== shown) setShown(panel)
  const layer = useRef<HTMLDivElement>(null)
  // Once the pan has landed, move focus to the card's heading (not its first field: on a phone the
  // keyboard would cover the card before the reader has seen it).
  useEffect(() => {
    if (!panel) return
    const timer = window.setTimeout(() => layer.current?.querySelector<HTMLElement>('.auth__title')?.focus({ preventScroll: true }), 1100)
    return () => window.clearTimeout(timer)
  }, [panel])
  return (
    <div className="authlayer" ref={layer} inert={!panel}>
      <KitZone zone="auth" />
      {shown && <AuthScreen key={shown} mode={shown} auth={auth} />}
    </div>
  )
}

/** Scrolls to a lane of the landing page (the address holds the route, so these aren't hash links). */
function toLane(id: string) {
  const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  document.getElementById(id)?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto' })
}

const YEAR = new Date().getFullYear()

/** The footer, on the deck under the board. */
function PoolFooter({ signedIn }: { signedIn: boolean }) {
  return (
    <footer className="poolfoot">
      <div className="poolfoot__top">
        <div className="poolfoot__brand">
          <a className="landing__wordmark" href={href({ name: 'welcome' })}>
            <Wordmark />
          </a>
          <p>Sets in the gym. Splits in the pool.</p>
        </div>
        <nav className="poolfoot__cols" aria-label="Footer">
          <div>
            <h3>Product</h3>
            <button type="button" onClick={() => toLane('how')}>
              How It Works
            </button>
            <button type="button" onClick={() => toLane('offline')}>
              Works Offline
            </button>
            <a href={href({ name: 'guide' })}>Guide</a>
          </div>
          <div>
            <h3>Account</h3>
            {signedIn ? (
              <a href={href({ name: 'home' })}>Open App</a>
            ) : (
              <>
                <a href={href({ name: 'signIn' })}>Sign In</a>
                <a href={href({ name: 'signUp' })}>Create Account</a>
              </>
            )}
          </div>
        </nav>
      </div>
      <div className="poolfoot__base">
        <span>© {YEAR} Set &amp; Split</span>
        <span>Saves on your phone first · Syncs when you’re back online</span>
      </div>
    </footer>
  )
}

const PALETTES: Array<{ id: Palette | null; label: string }> = [
  { id: null, label: 'Auto' },
  { id: 'chlorine', label: 'Chlorine' },
  { id: 'night', label: 'Night Swim' },
]

/** Development only: hold a palette (otherwise it follows the clock, Night Swim from 17:00 to 05:00). */
function PaletteSwitcher() {
  const [palette, setPalette] = useState(heldPalette)
  return (
    <div className="palette-switch" role="group" aria-label="Palette (development only)">
      {PALETTES.map((p) => (
        <button
          key={p.label}
          type="button"
          aria-pressed={palette === p.id}
          onClick={() => {
            holdPalette(p.id)
            setPalette(p.id)
          }}
        >
          {p.label}
        </button>
      ))}
    </div>
  )
}

/** The landing page's top bar, also above the guide for signed-out visitors. */
export function LandingBar({ signedIn, current }: { signedIn: boolean; current?: AuthMode | null }) {
  // The bar takes its background and hairline once the page has moved.
  const bar = useRef<HTMLElement>(null)
  useEffect(() => {
    let queued = false
    const update = () => {
      queued = false
      bar.current?.classList.toggle('is-scrolled', window.scrollY > 4)
    }
    const onScroll = () => {
      if (queued) return
      queued = true
      requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  return (
    <header className="landing__bar" ref={bar}>
      <a className="landing__wordmark" href={href({ name: 'welcome' })}>
        <Wordmark />
      </a>
      <nav className="landing__nav" aria-label="Site">
        <a href={href({ name: 'guide' })}>Guide</a>
        {signedIn ? (
          <a className="button button--primary" href={href({ name: 'home' })}>
            Open App
          </a>
        ) : (
          <>
            <a href={href({ name: 'signIn' })} aria-current={current === 'signIn' ? 'page' : undefined}>
              Sign In
            </a>
            <a className="button button--primary" href={href({ name: 'signUp' })} aria-current={current === 'signUp' ? 'page' : undefined}>
              Create Account
            </a>
          </>
        )}
      </nav>
    </header>
  )
}
