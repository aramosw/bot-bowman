import type { AuthState } from '../hooks/useAuth'
import { setGuest } from '../lib/guest'
import { href, navigate } from '../routes'
import { supabase } from '../sync/supabase'
import { SyncStatus } from './SyncStatus'

/** The account in Settings: who's signed in and the sync state, or a way to sign in (AUTH-6). */
export function AccountPanel({ auth }: { auth: AuthState }) {
  if (auth.status === 'unconfigured') {
    return (
      <p className="muted">
        Sync isn&apos;t set up on this build: <code>VITE_SUPABASE_URL</code> and{' '}
        <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> are missing. Everything still works on this device.
      </p>
    )
  }
  if (auth.status === 'loading') return <p className="muted">Checking sign-in…</p>

  if (auth.status === 'signed-in') {
    return (
      <div className="account">
        <p>
          Signed in as <strong>{auth.session.user.email}</strong>
        </p>
        <SyncStatus />
        <div className="button-row">
          <a className="button" href={href({ name: 'reset' })}>
            Change Password
          </a>
          <button
            className="button"
            onClick={async () => {
              await supabase!.auth.signOut()
              setGuest(false)
              navigate({ name: 'welcome' })
            }}
          >
            Sign Out
          </button>
        </div>
        <p className="muted">Signing out keeps this device&apos;s data until another account signs in here.</p>
      </div>
    )
  }

  return (
    <div className="account">
      <p className="muted">
        You&apos;re using Set &amp; Split without an account, so your data stays on this device. Sign in or create an account
        to back it up and use it on your phone and laptop; what&apos;s here goes with you.
      </p>
      <div className="button-row">
        <a className="button button--primary" href={href({ name: 'signUp' })}>
          Create Account
        </a>
        <a className="button" href={href({ name: 'signIn' })}>
          Sign In
        </a>
      </div>
    </div>
  )
}
