import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import {
  confirmReset,
  confirmSignUp,
  MIN_PASSWORD,
  resendSignUpCode,
  sendResetCode,
  setPassword,
  signIn,
  signUp,
} from '../auth/auth'
import { unsyncedForOtherAccount } from '../db/deviceOwner'
import type { AuthState } from '../hooks/useAuth'
import { confirmAction } from '../lib/confirm'
import { href, navigate } from '../routes'
import { supabase } from '../sync/supabase'
import { Wordmark } from '../components/Wordmark'

export type AuthMode = 'signIn' | 'signUp' | 'reset'

/** Set when a password-reset link signed the reader in: the reset page opens at its last step. */
export const RESET_STEP_KEY = 'set-split.resetStep'
/** Set when an email link couldn't be checked: the sign-in page says why. */
export const LINK_ERROR_KEY = 'set-split.linkError'

type Step = 'form' | 'code' | 'password'

const RESEND_WAIT_S = 60
const redirectTo = () => `${window.location.origin}/`

/** Sign In, Create Account and Forgot Password (AUTH-1–4). Codes from the email confirm and reset. */
export function AuthScreen({ mode, auth }: { mode: AuthMode; auth: AuthState }) {
  const [step, setStep] = useState<Step>(() => (mode === 'reset' && sessionStorage.getItem(RESET_STEP_KEY) ? 'password' : 'form'))
  const [email, setEmail] = useState('')
  const [password, setPasswordValue] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | undefined>(() => {
    const linkError = sessionStorage.getItem(LINK_ERROR_KEY) ?? undefined
    sessionStorage.removeItem(LINK_ERROR_KEY)
    return linkError
  })
  const [notice, setNotice] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [resendIn, setResendIn] = useState(0)

  useEffect(() => {
    if (resendIn <= 0) return
    const timer = window.setTimeout(() => setResendIn((s) => s - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [resendIn])

  if (!supabase || auth.status === 'unconfigured') {
    return (
      <AuthFrame title="Accounts Are Off">
        <p className="muted">
          This build isn&apos;t connected to a server, so there are no accounts. Everything works on this device.
        </p>
        <div className="button-row">
          <a className="button button--primary" href={href({ name: 'home' })}>
            Open the App
          </a>
        </div>
      </AuthFrame>
    )
  }
  const client = supabase.auth

  if (auth.status === 'signed-in' && step === 'form' && mode !== 'reset') {
    return (
      <AuthFrame title="You’re Signed In">
        <p className="muted">
          Signed in as <strong>{auth.session.user.email}</strong>.
        </p>
        <div className="button-row">
          <a className="button button--primary" href={href({ name: 'home' })}>
            Go to the Calendar
          </a>
        </div>
      </AuthFrame>
    )
  }

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError(undefined)
    setNotice(undefined)
    try {
      await action()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  /** False when the person backs out of clearing another account's unsynced changes. */
  async function mayReplaceDeviceData(): Promise<boolean> {
    const pending = await unsyncedForOtherAccount(email)
    if (pending === 0) return true
    return confirmAction(
      `This device has ${pending} change${pending === 1 ? '' : 's'} from another account that ${pending === 1 ? 'hasn’t' : 'haven’t'} synced. Signing in as ${email.trim()} removes them from this device.`,
      { confirmLabel: 'Remove and Continue', danger: true },
    )
  }

  function submitForm(e: FormEvent) {
    e.preventDefault()
    void run(async () => {
      if (mode === 'reset') {
        const result = await sendResetCode(client, email, redirectTo())
        if (!result.ok) return setError(result.error)
        setStep('code')
        setResendIn(RESEND_WAIT_S)
        return
      }
      if (!(await mayReplaceDeviceData())) return
      if (mode === 'signIn') {
        const result = await signIn(client, email, password)
        if (result.ok) return navigate({ name: 'home' })
        setError(result.error)
        if (result.needsCode) setStep('code')
        return
      }
      const result = await signUp(client, email, password, redirectTo())
      if (!result.ok) return setError(result.error)
      if (!result.needsCode) return navigate({ name: 'start' })
      setStep('code')
      setResendIn(RESEND_WAIT_S)
    })
  }

  function submitCode(e: FormEvent) {
    e.preventDefault()
    void run(async () => {
      if (mode === 'reset') {
        const result = await confirmReset(client, email, code)
        if (!result.ok) return setError(result.error)
        setStep('password')
        setPasswordValue('')
        return
      }
      const result = await confirmSignUp(client, email, code)
      if (!result.ok) return setError(result.error)
      navigate(mode === 'signUp' ? { name: 'start' } : { name: 'home' })
    })
  }

  function resend() {
    void run(async () => {
      const result = mode === 'reset' ? await sendResetCode(client, email, redirectTo()) : await resendSignUpCode(client, email)
      if (!result.ok) return setError(result.error)
      setNotice('A new code is on its way.')
      setResendIn(RESEND_WAIT_S)
    })
  }

  function submitPassword(e: FormEvent) {
    e.preventDefault()
    void run(async () => {
      const result = await setPassword(client, password)
      if (!result.ok) return setError(result.error)
      sessionStorage.removeItem(RESET_STEP_KEY)
      navigate({ name: 'home' })
    })
  }

  const messages = (
    <>
      {error && (
        <p className="banner banner--error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="banner" role="status">
          {notice}
        </p>
      )}
    </>
  )

  if (step === 'code') {
    return (
      <AuthFrame title="Check Your Email">
        <p className="muted">
          We sent a code to <strong>{email.trim()}</strong>. Enter it here to {mode === 'reset' ? 'reset your password' : 'confirm your account'}.
          The email also has a link, if you&apos;d rather tap that on this device.
        </p>
        <form className="auth__form" onSubmit={submitCode}>
          <label className="field">
            <span>Code</span>
            <input
              className="input auth__code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9 ]*"
              maxLength={12}
              required
              autoFocus
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </label>
          {messages}
          <button className="button button--primary auth__submit" type="submit" disabled={busy}>
            {busy ? 'Checking…' : mode === 'reset' ? 'Continue' : 'Confirm Account'}
          </button>
        </form>
        <div className="auth__alt">
          <button className="link-button" type="button" onClick={resend} disabled={busy || resendIn > 0}>
            {resendIn > 0 ? `Send a New Code (${resendIn} s)` : 'Send a New Code'}
          </button>
          <button
            className="link-button"
            type="button"
            onClick={() => {
              setStep('form')
              setCode('')
              setError(undefined)
              setNotice(undefined)
            }}
          >
            Use a Different Email
          </button>
        </div>
      </AuthFrame>
    )
  }

  if (step === 'password') {
    return (
      <AuthFrame title="Choose a New Password">
        <form className="auth__form" onSubmit={submitPassword}>
          <PasswordField
            value={password}
            onChange={setPasswordValue}
            show={showPassword}
            onToggle={() => setShowPassword((s) => !s)}
            autoComplete="new-password"
            hint={`At least ${MIN_PASSWORD} characters.`}
          />
          {messages}
          <button className="button button--primary auth__submit" type="submit" disabled={busy}>
            {busy ? 'Saving…' : 'Save Password'}
          </button>
        </form>
      </AuthFrame>
    )
  }

  const title = mode === 'signIn' ? 'Sign In' : mode === 'signUp' ? 'Create Your Account' : 'Reset Your Password'
  return (
    <AuthFrame title={title}>
      {mode === 'signUp' && (
        <p className="muted">Plan, log and review your gym and pool work, on your phone and laptop.</p>
      )}
      {mode === 'reset' && <p className="muted">Enter your account&apos;s email and we&apos;ll send you a code.</p>}
      <form className="auth__form" onSubmit={submitForm}>
        <label className="field">
          <span>Email</span>
          <input
            className="input"
            type="email"
            autoComplete={mode === 'signUp' ? 'email' : 'username'}
            required
            autoFocus
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        {mode !== 'reset' && (
          <PasswordField
            value={password}
            onChange={setPasswordValue}
            show={showPassword}
            onToggle={() => setShowPassword((s) => !s)}
            autoComplete={mode === 'signUp' ? 'new-password' : 'current-password'}
            hint={mode === 'signUp' ? `At least ${MIN_PASSWORD} characters.` : undefined}
            extra={
              mode === 'signIn' && (
                <a className="auth__forgot" href={href({ name: 'reset' })}>
                  Forgot Password?
                </a>
              )
            }
          />
        )}
        {messages}
        <button className="button button--primary auth__submit" type="submit" disabled={busy}>
          {busy ? 'One Moment…' : mode === 'signIn' ? 'Sign In' : mode === 'signUp' ? 'Create Account' : 'Send Code'}
        </button>
      </form>
      <p className="auth__switch muted">
        {mode === 'signIn' ? (
          <>
            New here? <a href={href({ name: 'signUp' })}>Create an account</a>
          </>
        ) : mode === 'signUp' ? (
          <>
            Already have an account? <a href={href({ name: 'signIn' })}>Sign in</a>
          </>
        ) : (
          <>
            Remembered it? <a href={href({ name: 'signIn' })}>Sign in</a>
          </>
        )}
      </p>
    </AuthFrame>
  )
}

function PasswordField(props: {
  value: string
  onChange: (value: string) => void
  show: boolean
  onToggle: () => void
  autoComplete: string
  hint?: string
  extra?: ReactNode
}) {
  return (
    <div className="field">
      <span className="auth__label-row">
        <label htmlFor="auth-password">Password</label>
        {props.extra}
      </span>
      <span className="auth__password">
        <input
          id="auth-password"
          className="input"
          type={props.show ? 'text' : 'password'}
          autoComplete={props.autoComplete}
          required
          minLength={props.autoComplete === 'new-password' ? MIN_PASSWORD : undefined}
          value={props.value}
          onChange={(e) => props.onChange(e.target.value)}
        />
        <button className="auth__reveal" type="button" onClick={props.onToggle} aria-pressed={props.show}>
          {props.show ? 'Hide' : 'Show'}
        </button>
      </span>
      {props.hint && <span className="auth__hint muted">{props.hint}</span>}
    </div>
  )
}

/** The frame of the sign-in pages: the name at the top, a centred card, a way back. */
function AuthFrame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="auth">
      <a className="auth__brand" href={href({ name: 'welcome' })}>
        <Wordmark />
      </a>
      <section className="auth__card card">
        <h1 className="auth__title display">{title}</h1>
        {children}
      </section>
      <p className="auth__foot muted">
        <a href={href({ name: 'guide' })}>How It Works</a>
      </p>
    </div>
  )
}
