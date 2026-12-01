import type { AuthState } from '../hooks/useAuth'
import { href } from '../routes'

/**
 * The guide (GUIDE-1), left empty on 1 Dec 2026 until the functionality settles. It will come back
 * as documentation with worked examples, in the style of library docs. The first version, a tour of
 * each screen, is in git history (commit 7892f60).
 */
export function GuideScreen({ auth }: { auth: AuthState }) {
  const inApp = auth.status === 'signed-in'
  return (
    <article className="guide">
      <header className="guide__head">
        <h1 className="screen-title">Guide</h1>
        <p className="guide__lede">Coming soon: worked examples of planning a block, logging a week and reading your fatigue.</p>
      </header>

      {!inApp && auth.status !== 'unconfigured' && (
        <p className="guide__cta">
          <a className="button button--primary" href={href({ name: 'signUp' })}>
            Create Account
          </a>
        </p>
      )}
    </article>
  )
}
