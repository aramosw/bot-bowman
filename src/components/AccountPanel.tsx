import { useState, type FormEvent } from 'react'
import type { AuthState } from '../hooks/useAuth'
import { supabase } from '../sync/supabase'
import { SyncStatus } from './SyncStatus'

/** Single-user sign-in (email + password). The account is created in the Supabase dashboard. */
export function AccountPanel({ auth }: { auth: AuthState }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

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
        <button className="button" onClick={() => supabase!.auth.signOut()}>
          Sign Out
        </button>
      </div>
    )
  }

  async function signIn(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(undefined)
    const { error } = await supabase!.auth.signInWithPassword({ email: email.trim(), password })
    setBusy(false)
    if (error) setError(error.message)
    else setPassword('')
  }

  return (
    <form className="account account--form" onSubmit={signIn}>
      <p className="muted">Sign in to sync this device with your other devices. Data stays on this device until then.</p>
      <label className="field">
        <span>Email</span>
        <input
          className="input"
          type="email"
          autoComplete="username"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </label>
      <label className="field">
        <span>Password</span>
        <input
          className="input"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>
      {error && <p className="banner banner--error">{error}</p>}
      <div className="button-row">
        <button className="button button--primary" type="submit" disabled={busy}>
          {busy ? 'Signing In…' : 'Sign In'}
        </button>
      </div>
    </form>
  )
}
