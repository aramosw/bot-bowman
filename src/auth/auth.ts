// Account actions for the sign-in pages (AUTH-1–4). Confirmation and password resets use a code from
// the email: an installed phone app is a separate browser from the one a link opens, so typing the
// code keeps the person in the app. The email's link is the fallback (see `verifyLinkInUrl`).
import type { AuthError, SupabaseClient } from '@supabase/supabase-js'

export type AuthClient = Pick<SupabaseClient['auth'], 'signInWithPassword' | 'signUp' | 'verifyOtp' | 'resend' | 'resetPasswordForEmail' | 'updateUser'>

export const MIN_PASSWORD = 8

/** 0–5: length first, then a mix of cases, a number and a symbol. Under the minimum is always 1. */
export function passwordStrength(p: string): number {
  if (!p) return 0
  if (p.length < MIN_PASSWORD) return 1
  let score = 1
  if (p.length >= 12) score++
  if (/[a-z]/.test(p) && /[A-Z]/.test(p)) score++
  if (/\d/.test(p)) score++
  if (/[^A-Za-z0-9]/.test(p)) score++
  return score
}

/** What would make it stronger, in a few words. */
export function strengthTip(p: string): string {
  if (p.length < MIN_PASSWORD) {
    const more = MIN_PASSWORD - p.length
    return `${more} more character${more === 1 ? '' : 's'}`
  }
  if (!/\d/.test(p)) return 'add a number'
  if (!(/[a-z]/.test(p) && /[A-Z]/.test(p))) return 'mix upper and lower case'
  if (p.length < 12) return '12 or more characters is stronger'
  return ''
}

export type SignInResult = { ok: true } | { ok: false; error: string; needsCode?: boolean }
export type SignUpResult = { ok: true; needsCode: boolean } | { ok: false; error: string; exists?: boolean }
export type Result = { ok: true } | { ok: false; error: string }

/** A Supabase auth error in plain words. */
export function authMessage(error: Pick<AuthError, 'message'> & { code?: string; status?: number; name?: string }): string {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'You’re offline. Connect and try again.'
  if (error.name === 'AuthRetryableFetchError' || error.status === 0) return 'Couldn’t reach the server. Check your connection and try again.'
  switch (error.code) {
    case 'invalid_credentials':
      return 'That email and password don’t match an account.'
    case 'email_not_confirmed':
      return 'Confirm your email first: enter the code we sent you.'
    case 'user_already_exists':
    case 'email_exists':
      return 'An account with this email already exists. Sign in instead.'
    case 'signup_disabled':
      return 'New accounts are closed for now.'
    case 'weak_password':
      return `Choose a stronger password: at least ${MIN_PASSWORD} characters.`
    case 'same_password':
      return 'Choose a password you haven’t used for this account.'
    case 'otp_expired':
      return 'That code is wrong or has expired. Check it, or send a new one.'
    case 'email_address_invalid':
      return 'Check the email address.'
    case 'over_email_send_rate_limit':
      return 'Too many emails sent. Wait a few minutes, then try again.'
    case 'over_request_rate_limit':
      return 'Too many attempts. Wait a few minutes, then try again.'
  }
  if (error.status === 429) return 'Too many attempts. Wait a few minutes, then try again.'
  return error.message || 'Something went wrong. Try again.'
}

/** The digits of a pasted or typed code ("123 456" → "123456"). */
export function cleanCode(code: string): string {
  return code.replace(/\D/g, '')
}

export function passwordProblem(password: string): string | undefined {
  if (password.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters.`
  return undefined
}

export async function signIn(auth: AuthClient, email: string, password: string): Promise<SignInResult> {
  const { error } = await auth.signInWithPassword({ email: email.trim(), password })
  if (!error) return { ok: true }
  return { ok: false, error: authMessage(error), needsCode: error.code === 'email_not_confirmed' }
}

export async function signUp(auth: AuthClient, email: string, password: string, redirectTo?: string): Promise<SignUpResult> {
  const problem = passwordProblem(password)
  if (problem) return { ok: false, error: problem }
  const { data, error } = await auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: redirectTo } })
  if (error) return { ok: false, error: authMessage(error), exists: error.code === 'user_already_exists' }
  // With confirmation on, an existing address comes back as a user with no identities (no email is sent).
  if (data.user && data.user.identities?.length === 0) {
    return { ok: false, error: 'An account with this email already exists. Sign in instead.', exists: true }
  }
  return { ok: true, needsCode: !data.session }
}

/** Confirms a new account with the emailed code; signs in on success. */
export async function confirmSignUp(auth: AuthClient, email: string, code: string): Promise<Result> {
  const token = cleanCode(code)
  if (token.length < 6) return { ok: false, error: 'Enter the code from the email.' }
  let { error } = await auth.verifyOtp({ email: email.trim(), token, type: 'email' })
  // Older projects only accept the sign-up type for confirmation codes.
  if (error?.code === 'otp_expired') ({ error } = await auth.verifyOtp({ email: email.trim(), token, type: 'signup' }))
  return error ? { ok: false, error: authMessage(error) } : { ok: true }
}

export async function resendSignUpCode(auth: AuthClient, email: string): Promise<Result> {
  const { error } = await auth.resend({ type: 'signup', email: email.trim() })
  return error ? { ok: false, error: authMessage(error) } : { ok: true }
}

export async function sendResetCode(auth: AuthClient, email: string, redirectTo?: string): Promise<Result> {
  const { error } = await auth.resetPasswordForEmail(email.trim(), { redirectTo })
  return error ? { ok: false, error: authMessage(error) } : { ok: true }
}

/** Checks a password-reset code; signs in on success, ready for `setPassword`. */
export async function confirmReset(auth: AuthClient, email: string, code: string): Promise<Result> {
  const token = cleanCode(code)
  if (token.length < 6) return { ok: false, error: 'Enter the code from the email.' }
  const { error } = await auth.verifyOtp({ email: email.trim(), token, type: 'recovery' })
  return error ? { ok: false, error: authMessage(error) } : { ok: true }
}

export async function setPassword(auth: AuthClient, password: string): Promise<Result> {
  const problem = passwordProblem(password)
  if (problem) return { ok: false, error: problem }
  const { error } = await auth.updateUser({ password })
  return error ? { ok: false, error: authMessage(error) } : { ok: true }
}

/** Where an email link sent the reader, once it's checked: the new password step, or getting started. */
export type LinkOutcome = { kind: 'recovery' } | { kind: 'confirmed' } | { kind: 'failed'; error: string }

/**
 * Handles `?token_hash=…&type=…` from an email link: verifies it (signing in) and removes it from the
 * address. Returns undefined when the address carries no link.
 */
export async function verifyLinkInUrl(auth: AuthClient, location: Location, history: History): Promise<LinkOutcome | undefined> {
  const params = new URLSearchParams(location.search)
  const tokenHash = params.get('token_hash')
  const type = params.get('type')
  if (!tokenHash || !type) return undefined
  history.replaceState(null, '', location.pathname + location.hash)
  const otpType = type === 'recovery' ? 'recovery' : type === 'signup' ? 'signup' : 'email'
  const { error } = await auth.verifyOtp({ token_hash: tokenHash, type: otpType })
  if (error) return { kind: 'failed', error: authMessage(error) }
  return otpType === 'recovery' ? { kind: 'recovery' } : { kind: 'confirmed' }
}
