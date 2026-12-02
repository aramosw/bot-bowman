// Words for each kind of session, shared by cards, rows and chips.
import type { SessionKind } from '../db/types'

export const KIND_LABEL: Record<SessionKind, string> = { gym: 'Gym', swim: 'Swim', test: 'Test', mobility: 'Mobility' }
