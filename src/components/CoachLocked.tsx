import { href } from '../routes'
import { Icon } from './Icon'

/** The Coach tab for an account without coach access, or without an account (AUTH-8). */
export function CoachLocked({ signedOut }: { signedOut: boolean }) {
  return (
    <section className="coach-locked">
      <span className="coach-locked__icon" aria-hidden="true">
        <Icon name="chat" size={26} />
      </span>
      <h1 className="screen-title">The Coach</h1>
      <p className="coach-locked__lede">
        Debriefs after your sessions, and changes to your plan with the evidence behind each one. You accept or reject
        every line.
      </p>
      <ul className="coach-locked__points">
        <li>A few questions after a session, then proposals you can accept or reject.</li>
        <li>Reads your logs, readiness, fatigue signals and test results.</li>
        <li>Free chat about your training.</li>
      </ul>
      {signedOut ? (
        <>
          <p className="muted">The coach needs an account.</p>
          <div className="button-row">
            <a className="button button--primary" href={href({ name: 'signUp' })}>
              Create Account
            </a>
            <a className="button" href={href({ name: 'signIn' })}>
              Sign In
            </a>
          </div>
        </>
      ) : (
        <p className="banner">Coach credits are coming soon. Until then the coach isn&apos;t available on this account.</p>
      )}
      <p className="muted">
        The rest of the app works in full without it. See the <a href={href({ name: 'guide' })}>guide</a>.
      </p>
    </section>
  )
}
