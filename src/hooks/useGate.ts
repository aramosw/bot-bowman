import type { AuthState } from './useAuth'

export type Gate = 'checking' | 'app' | 'landing'

/**
 * Whether a visitor gets the app or the landing page (AUTH-7). The app needs an account: signed out,
 * it's the landing page, sign-in and sign-up. Only a build without a server (local development
 * without `.env.local`) opens the app signed out.
 */
export function useGate(auth: AuthState): Gate {
  if (auth.status === 'loading') return 'checking'
  if (auth.status === 'signed-out') return 'landing'
  return 'app'
}
