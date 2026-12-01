import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Icon, type IconName } from '../components/Icon'
import { CoachExample, FatigueExample, OfflineExample, SwimSetExample, WeekExample } from '../components/LandingExamples'
import { PoolLanes } from '../components/PoolLanes'
import type { AuthState } from '../hooks/useAuth'
import { href } from '../routes'

const FEATURES: Array<{ icon: IconName; kind: string; title: string; body: string; soon?: string }> = [
  {
    icon: 'calendar',
    kind: 'plan',
    title: 'Calendar',
    body: 'Day, week and month views of your training blocks. Every session in its slot, with its status at a glance. Move a session within its week in a tap.',
  },
  {
    icon: 'dumbbell',
    kind: 'gym',
    title: 'Gym Logging',
    body: 'Set by set, with last time’s numbers beside you. Substitute, skip or add an exercise, then finish with session RPE and load.',
  },
  {
    icon: 'waves',
    kind: 'swim',
    title: 'Swim Logging',
    body: 'Built for wet hands on the pool deck. Log a whole set as planned, as a summary or rep by rep, from the pace clock or video.',
  },
  {
    icon: 'stopwatch',
    kind: 'test',
    title: 'Tests',
    body: 'Test weeks with a checklist, your results, and the numbers worked out from them.',
  },
  {
    icon: 'pulse',
    kind: 'fatigue',
    title: 'Fatigue Signals',
    body: 'Jump drops, slowing reps, rising stroke counts and load spikes, read from what you log.',
  },
  {
    icon: 'chat',
    kind: 'coach',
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

/** How the app sits alongside an existing routine, each with a small example of the screen. */
const STORIES: Array<{ title: string; body: string; example: ReactNode }> = [
  {
    title: 'Your sessions, on your days',
    body: 'Club sessions, a coach’s programme or your own gym split: put them on the days and times you train, and the calendar takes it from there.',
    example: <WeekExample />,
  },
  {
    title: 'Log it before you’re dry',
    body: 'Tap As Planned for the warm-up, then enter the main set rep by rep from the pace clock. Last week’s times sit beside this week’s.',
    example: <SwimSetExample />,
  },
  {
    title: 'See fatigue before it costs you',
    body: 'Your jumps, rep times and stroke counts are checked against your recent sessions. When they slip, you see which ones and by how much.',
    example: <FatigueExample />,
  },
  {
    title: 'Suggestions you can check',
    body: 'Ask the coach about a missed session or a heavy week. Each change comes with its reasoning, and nothing moves until you accept it.',
    example: <CoachExample />,
  },
]

/** Fades sections in as they scroll into view; everything shows at once when motion is reduced. */
function useReveal() {
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = root.current
    if (!el || !('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const items = Array.from(el.querySelectorAll<HTMLElement>('.reveal'))
    const below = items.filter((i) => i.getBoundingClientRect().top > window.innerHeight * 0.9)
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
    return () => io.disconnect()
  }, [])
  return root
}

/** The landing page for signed-out visitors (AUTH-7): what the app does, and how to start. */
export function WelcomeScreen({ auth }: { auth: AuthState }) {
  const signedIn = auth.status === 'signed-in'
  const root = useReveal()

  const ctas = signedIn ? (
    <a className="button button--primary button--large" href={href({ name: 'home' })}>
      Open Your Calendar
    </a>
  ) : (
    <>
      <a className="button button--primary button--large" href={href({ name: 'signUp' })}>
        Get Started
      </a>
      <a className="button button--large" href={href({ name: 'signIn' })}>
        Sign In
      </a>
    </>
  )

  return (
    <div className="landing" ref={root}>
      <LandingBar signedIn={signedIn} />

      <section className="landing__hero">
        <p className="landing__kicker">For swimmers and gym-goers</p>
        <h1 className="landing__title">
          Sets in the gym.
          <br />
          <span className="landing__accent">Splits</span> in the pool.
        </h1>
        <p className="landing__lede">
          Plan your training, log every session in seconds, keep your workload in check and get suggestions on what to change
          next.
        </p>
        <div className="landing__ctas">{ctas}</div>
      </section>

      <div className="landing__pool reveal">
        <PoolLanes />
      </div>

      <section className="landing__section" aria-labelledby="fits">
        <div className="reveal">
          <p className="landing__eyebrow">Fits around your training</p>
          <h2 id="fits" className="landing__h2">
            Bring the training you already do
          </h2>
        </div>
        <div className="landing__stories">
          {STORIES.map((s) => (
            <article key={s.title} className="landing__story reveal">
              <div className="landing__story-text">
                <h3>{s.title}</h3>
                <p>{s.body}</p>
              </div>
              <div className="landing__story-example">{s.example}</div>
            </article>
          ))}
        </div>
      </section>

      <section className="landing__section reveal" aria-labelledby="features">
        <p className="landing__eyebrow">Everything in one place</p>
        <h2 id="features" className="landing__h2">
          One home for the pool and the gym
        </h2>
        <ul className="landing__features">
          {FEATURES.map((f) => (
            <li key={f.title} className={`landing__feature landing__feature--${f.kind}`}>
              <span className="landing__icon">
                <Icon name={f.icon} size={20} />
              </span>
              <h3>{f.title}</h3>
              <p>{f.body}</p>
              {f.soon && <span className="landing__soon">{f.soon}</span>}
            </li>
          ))}
        </ul>
      </section>

      <section className="landing__section reveal" aria-labelledby="how">
        <p className="landing__eyebrow">How it works</p>
        <h2 id="how" className="landing__h2">
          Plan, log, review. Repeat each week.
        </h2>
        <ol className="landing__steps">
          {STEPS.map((s, i) => (
            <li key={s.title}>
              <span className="landing__step-no">{String(i + 1).padStart(2, '0')}</span>
              <h3>{s.title}</h3>
              <p>{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="landing__section landing__offline reveal" aria-labelledby="offline">
        <div className="landing__offline-text">
          <p className="landing__eyebrow">Works offline</p>
          <h2 id="offline" className="landing__h2">
            No signal at the pool? Log anyway.
          </h2>
          <p className="landing__body">
            Everything saves on your phone first, so poolside dead zones and basement gyms don&apos;t matter. It syncs to your
            account, and your laptop, as soon as you&apos;re back online.
          </p>
        </div>
        <div className="landing__story-example">
          <OfflineExample />
        </div>
      </section>

      <section className="landing__final reveal">
        <h2 className="landing__h2">Your next block starts on Monday.</h2>
        <div className="landing__ctas">{ctas}</div>
      </section>

      <footer className="landing__foot">
        <span className="landing__wordmark">Set &amp; Split</span>
        <a href={href({ name: 'guide' })}>Guide</a>
      </footer>
      {import.meta.env.DEV && <PaletteSwitcher />}
    </div>
  )
}

const PALETTES = [
  { id: 'chlorine', label: 'Chlorine' },
  { id: 'night', label: 'Night Swim' },
  { id: 'tile', label: 'Tile' },
]

/** Development only: try the palettes on the real page (styles/lanes.css, `[data-palette]`). */
function PaletteSwitcher() {
  const [palette, setPalette] = useState(() => document.documentElement.dataset.palette ?? 'chlorine')
  return (
    <div className="palette-switch" role="group" aria-label="Palette (development only)">
      {PALETTES.map((p) => (
        <button
          key={p.id}
          type="button"
          aria-pressed={palette === p.id}
          onClick={() => {
            document.documentElement.dataset.palette = p.id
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
export function LandingBar({ signedIn }: { signedIn: boolean }) {
  return (
    <header className="landing__bar">
      <a className="landing__wordmark" href={href({ name: 'welcome' })}>
        Set &amp; Split
      </a>
      <nav className="landing__nav" aria-label="Site">
        <a href={href({ name: 'guide' })}>Guide</a>
        {signedIn ? (
          <a className="button button--primary" href={href({ name: 'home' })}>
            Open App
          </a>
        ) : (
          <>
            <a href={href({ name: 'signIn' })}>Sign In</a>
            <a className="button button--primary" href={href({ name: 'signUp' })}>
              Create Account
            </a>
          </>
        )}
      </nav>
    </header>
  )
}
