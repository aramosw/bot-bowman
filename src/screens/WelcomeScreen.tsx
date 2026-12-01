import { Icon, type IconName } from '../components/Icon'
import type { AuthState } from '../hooks/useAuth'
import { setGuest } from '../lib/guest'
import { href, navigate } from '../routes'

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

/** The landing page for signed-out visitors (AUTH-7): what the app does, and how to start. */
export function WelcomeScreen({ auth }: { auth: AuthState }) {
  const signedIn = auth.status === 'signed-in'

  function useWithoutAccount() {
    setGuest(true)
    navigate({ name: 'start' })
  }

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

      <section className="landing__hero">
        <p className="landing__kicker">For swimmers who lift</p>
        <h1 className="landing__title display">Train for the 50 and the 100.</h1>
        <p className="landing__lede">
          Plan your blocks, log gym and pool sessions in seconds, test what matters, and spot fatigue before it costs you
          speed. On your phone at the pool, on your laptop at home.
        </p>
        <div className="landing__ctas">{ctas}</div>
        <WeekPreview />
      </section>

      <section className="landing__section" aria-labelledby="features">
        <h2 id="features" className="landing__h2 display">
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
        <h2 id="how" className="landing__h2 display">
          How it works
        </h2>
        <ol className="landing__steps">
          {STEPS.map((s, i) => (
            <li key={s.title}>
              <span className="landing__step-no num">{i + 1}</span>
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
        <h2 className="landing__h2 display">Your next block starts on Monday.</h2>
        <div className="landing__ctas">{ctas}</div>
      </section>

      <footer className="landing__foot">
        <span>Set &amp; Split</span>
        <a href={href({ name: 'guide' })}>Guide</a>
        {!signedIn && (
          <button className="link-button" type="button" onClick={useWithoutAccount}>
            Use Without an Account
          </button>
        )}
      </footer>
    </div>
  )
}

/** The landing page's top bar, also above the guide for signed-out visitors. */
export function LandingBar({ signedIn }: { signedIn: boolean }) {
  return (
    <header className="landing__bar">
      <a className="landing__brand" href={href({ name: 'welcome' })}>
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

/** A sample week, drawn the way the calendar shows one. */
function WeekPreview() {
  return (
    <div className="landing__preview" aria-hidden="true">
      <div className="landing__preview-head">
        <span className="label">Week 3 of 8</span>
        <span className="pill pill--small">Build</span>
      </div>
      <div className="landing__week">
        {WEEK.map((d) => (
          <div key={d.day} className="landing__day">
            <span className="landing__day-name">{d.day}</span>
            {d.sessions.map((s) => (
              <span key={s.label} className={`landing__chip landing__chip--${s.kind}`}>
                {s.label}
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
