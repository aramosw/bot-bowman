// "Use Without an Account" (AUTH-7): a signed-out device that chose to keep its data local skips the
// landing page. Kept in localStorage so the choice is known before the database opens.
import { useSyncExternalStore } from 'react'

const GUEST_KEY = 'bb.guest'
const listeners = new Set<() => void>()

function read(): boolean {
  try {
    return localStorage.getItem(GUEST_KEY) === '1'
  } catch {
    return false
  }
}

export function setGuest(on: boolean): void {
  if (on) localStorage.setItem(GUEST_KEY, '1')
  else localStorage.removeItem(GUEST_KEY)
  listeners.forEach((l) => l())
}

export function useGuest(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    read,
  )
}
