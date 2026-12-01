import { useState } from 'react'
import { Icon, type IconName } from '../components/Icon'
import type { AuthState } from '../hooks/useAuth'
import { href } from '../routes'

const FEATURES: Array<{ icon: IconName; kind: string; title: string; body: string; soon?: string }> = [
  {
    icon: 'calendar',
    kind: 'plan',
    title: 'Calendar',
    body: 'Day, week and month views of your blocks. Every session in its slot, with its status at a glance. Move a session within its week in a tap.',
  },
  {
    icon: 'dumbbell',
    kind: 'gym',
    title: 'Gym Logging',
    body: 'Set by set, with last time’s numbers beside you. Substitute, skip or add an exercise; jumps from video frames; session RPE and load.',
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
    body: 'Test weeks with a checklist, your results, and the numbers worked out from them, such as critical swim speed.',
  },
  {
    icon: 'pulse',
    kind: 'fatigue',
    title: 'Fatigue Signals',
    body: 'Jump drops, slowing reps, rising stroke counts and load spikes, read from what you log. Green, amber or red, with the reasons.',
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

const WEEK: Array<{ day: string; sessions: Array<{ kind: 'gym' | 'swim' | 'test' | 'rest'; label: string }> }> = [
  { day: 'Mon', sessions: [{ kind: 'gym', label: 'Lower A' }, { kind: 'swim', label: 'Speed' }] },
  { day: 'Tue', sessions: [{ kind: 'rest', label: 'Rest' }] },
  { day: 'Wed', sessions: [{ kind: 'gym', label: 'Upper A' }, { kind: 'swim', label: 'Breaststroke' }] },
  { day: 'Thu', sessions: [{ kind: 'gym', label: 'Lower B' }] },
  { day: 'Fri', sessions: [{ kind: 'gym', label: 'Upper B' }, { kind: 'swim', label: 'Race pace' }] },
  { day: 'Sat', sessions: [{ kind: 'test', label: 'Retest' }] },
  { day: 'Sun', sessions: [{ kind: 'rest', label: 'Rest' }] },
]

/** The landing page for signed-out visitors (AUTH-7): what the app does, and how to start. Lane Lines look. */
export function WelcomeScreen({ auth }: { auth: AuthState }) {
  const signedIn = auth.status === 'signed-in'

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
    <div className="landing">
      <LandingBar signedIn={signedIn} />
      <LaneRope />

      <section className="landing__hero">
        <div className="landing__pitch">
          <p className="landing__kicker">For swimmers and gym-goers</p>
          <h1 className="landing__title block-type">
            Sets in the gym.
            <br />
            Splits in the pool.
          </h1>
          <p className="landing__lede">
            Plan your training, log every session in seconds, keep your workload in check and get suggestions on what to change
            next. On your phone at the pool, on your laptop at home.
          </p>
          <div className="landing__ctas">{ctas}</div>
        </div>
        <div className="landing__deck">
          <WeekPreview />
        </div>
      </section>

      <section className="landing__section" aria-labelledby="features">
        <h2 id="features" className="landing__h2 block-type">
          Everything in one place
        </h2>
        <ul className="landing__features">
          {FEATURES.map((f) => (
            <li key={f.title} className={`landing__feature landing__feature--${f.kind}`}>
              <span className="landing__icon">
                <Icon name={f.icon} size={22} />
              </span>
              <h3>{f.title}</h3>
              <p>{f.body}</p>
              {f.soon && <span className="pill pill--small">{f.soon}</span>}
            </li>
          ))}
        </ul>
      </section>

      <section className="landing__section" aria-labelledby="how">
        <h2 id="how" className="landing__h2 block-type">
          How it works
        </h2>
        <ol className="landing__steps">
          {STEPS.map((s, i) => (
            <li key={s.title}>
              <span className="landing__step-no block-type">{i + 1}</span>
              <h3>{s.title}</h3>
              <p>{s.body}</p>
            </li>
          ))}
        </ol>
        <p className="landing__note">
          Works offline: log with no signal at the pool, and it syncs when you&apos;re back online.
        </p>
      </section>

      <section className="landing__final">
        <LaneRope />
        <h2 className="landing__h2 block-type">Your next block starts on Monday.</h2>
        <div className="landing__ctas">{ctas}</div>
      </section>

      <footer className="landing__foot">
        <span className="block-type">Set &amp; Split</span>
        <a href={href({ name: 'guide' })}>Guide</a>
      </footer>
      {import.meta.env.DEV && <PaletteSwitcher />}
    </div>
  )
}

/**
 * A 25 m lane rope, one float per metre: red for the 5 m at each end, yellow at the 15 m marks
 * (15 m from either wall), blue and white between.
 */
export function LaneRope() {
  return (
    <div className="lane-rope" aria-hidden="true">
      {Array.from({ length: 25 }, (_, m) => {
        const kind = m < 5 || m >= 20 ? 'red' : m === 10 || m === 14 ? 'yellow' : m % 2 ? 'white' : 'blue'
        return <span key={m} className={`lane-rope__float lane-rope__float--${kind}`} />
      })}
    </div>
  )
}

const PALETTES = [
  { id: 'pool', label: 'Pool' },
  { id: 'aqua', label: 'Aqua' },
  { id: 'ink', label: 'Ink' },
  { id: 'ocean', label: 'Ocean' },
]

/** Development only: try the palettes on the real page (styles/public.css, `[data-palette]`). */
function PaletteSwitcher() {
  const [palette, setPalette] = useState(() => document.documentElement.dataset.palette ?? 'pool')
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
      <a className="landing__brand block-type" href={href({ name: 'welcome' })}>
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

/** A sample week on a phone, drawn the way the calendar shows one. */
function WeekPreview() {
  return (
    <div className="landing__phone" aria-hidden="true">
      <div className="landing__phone-head">
        <span className="block-type landing__phone-week">Week 3</span>
        <span className="landing__phone-block">Block 1 · Build</span>
      </div>
      <div className="landing__phone-status">
        <span className="landing__phone-pill landing__phone-pill--ok">Fatigue · Green</span>
        <span className="landing__phone-pill">Readiness 4.2</span>
      </div>
      <ol className="landing__days">
        {WEEK.map((d) => (
          <li key={d.day} className="landing__day">
            <span className="landing__day-name block-type">{d.day}</span>
            <span className="landing__day-sessions">
              {d.sessions.map((s) => (
                <span key={s.label} className={`landing__chip landing__chip--${s.kind}`}>
                  {s.label}
                </span>
              ))}
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}
