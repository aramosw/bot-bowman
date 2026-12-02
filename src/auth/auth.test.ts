import { describe, expect, it, vi } from 'vitest'
import { authMessage, cleanCode, confirmSignUp, passwordStrength, signIn, signUp, strengthTip, verifyLinkInUrl, type AuthClient } from './auth'

function authError(code: string, status = 400) {
  return { name: 'AuthApiError', message: `raw ${code}`, code, status }
}

function fakeAuth(overrides: Partial<Record<keyof AuthClient, unknown>>): AuthClient {
  return overrides as unknown as AuthClient
}

describe('authMessage', () => {
  it('says wrong credentials plainly', () => {
    expect(authMessage(authError('invalid_credentials'))).toBe('That email and password don’t match an account.')
  })
  it('falls back to the server message', () => {
    expect(authMessage({ message: 'Odd', code: 'unknown_thing', status: 400 })).toBe('Odd')
  })
  it('spots a network failure', () => {
    expect(authMessage({ name: 'AuthRetryableFetchError', message: 'Failed to fetch', status: 0 })).toMatch(/Couldn’t reach/)
  })
})

describe('cleanCode', () => {
  it('keeps the digits', () => expect(cleanCode(' 123 456\n')).toBe('123456'))
})

describe('signIn', () => {
  it('sends an unconfirmed account to the code step', async () => {
    const auth = fakeAuth({ signInWithPassword: vi.fn().mockResolvedValue({ data: {}, error: authError('email_not_confirmed') }) })
    expect(await signIn(auth, ' a@example.com ', 'pw')).toMatchObject({ ok: false, needsCode: true })
    expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: 'a@example.com', password: 'pw' })
  })
})

describe('signUp', () => {
  it('refuses a short password before asking the server', async () => {
    const auth = fakeAuth({ signUp: vi.fn() })
    expect(await signUp(auth, 'a@example.com', 'short')).toMatchObject({ ok: false })
    expect(auth.signUp).not.toHaveBeenCalled()
  })
  it('needs a code when confirmation is on', async () => {
    const auth = fakeAuth({ signUp: vi.fn().mockResolvedValue({ data: { user: { identities: [{}] }, session: null }, error: null }) })
    expect(await signUp(auth, 'a@example.com', 'long enough')).toEqual({ ok: true, needsCode: true })
  })
  it('spots an existing account hidden behind an empty identity list', async () => {
    const auth = fakeAuth({ signUp: vi.fn().mockResolvedValue({ data: { user: { identities: [] }, session: null }, error: null }) })
    expect(await signUp(auth, 'a@example.com', 'long enough')).toMatchObject({ ok: false, exists: true })
  })
})

describe('confirmSignUp', () => {
  it('asks for the code when it is too short', async () => {
    const auth = fakeAuth({ verifyOtp: vi.fn() })
    expect(await confirmSignUp(auth, 'a@example.com', '12')).toMatchObject({ ok: false })
    expect(auth.verifyOtp).not.toHaveBeenCalled()
  })
  it('tries the sign-up type when the email type is refused', async () => {
    const verifyOtp = vi
      .fn()
      .mockResolvedValueOnce({ data: {}, error: authError('otp_expired', 403) })
      .mockResolvedValueOnce({ data: {}, error: null })
    expect(await confirmSignUp(fakeAuth({ verifyOtp }), 'a@example.com', '123 456')).toEqual({ ok: true })
    expect(verifyOtp).toHaveBeenLastCalledWith({ email: 'a@example.com', token: '123456', type: 'signup' })
  })
})

describe('verifyLinkInUrl', () => {
  it('verifies a recovery link and strips it from the address', async () => {
    const verifyOtp = vi.fn().mockResolvedValue({ data: {}, error: null })
    const replaceState = vi.fn()
    const location = { search: '?token_hash=abc&type=recovery', pathname: '/', hash: '' } as Location
    const outcome = await verifyLinkInUrl(fakeAuth({ verifyOtp }), location, { replaceState } as unknown as History)
    expect(outcome).toEqual({ kind: 'recovery' })
    expect(verifyOtp).toHaveBeenCalledWith({ token_hash: 'abc', type: 'recovery' })
    expect(replaceState).toHaveBeenCalledWith(null, '', '/')
  })
  it('ignores an address without a link', async () => {
    const location = { search: '', pathname: '/', hash: '#/' } as Location
    expect(await verifyLinkInUrl(fakeAuth({}), location, {} as History)).toBeUndefined()
  })
})

describe('passwordStrength', () => {
  it('is 0 when empty and 1 under the minimum, whatever the mix', () => {
    expect(passwordStrength('')).toBe(0)
    expect(passwordStrength('Ab1!')).toBe(1)
  })

  it('climbs with length, mixed case, a number and a symbol', () => {
    expect(passwordStrength('swimming')).toBe(1)
    expect(passwordStrength('Swimming')).toBe(2)
    expect(passwordStrength('Swimming4')).toBe(3)
    expect(passwordStrength('Swimming4!')).toBe(4)
    expect(passwordStrength('Swimming400m!')).toBe(5)
  })
})

describe('strengthTip', () => {
  it('asks for what comes first: length, a number, mixed case, then more length', () => {
    expect(strengthTip('swim')).toBe('4 more characters')
    expect(strengthTip('swimming')).toBe('add a number')
    expect(strengthTip('swimming4')).toBe('mix upper and lower case')
    expect(strengthTip('Swimming4')).toBe('12 or more characters is stronger')
    expect(strengthTip('Swimming400m')).toBe('')
  })
})
