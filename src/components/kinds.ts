// Words and icons for each kind of session, shared by cards, rows and chips.
import type { SessionKind } from '../db/types'
import type { IconName } from './Icon'

export const KIND_LABEL: Record<SessionKind, string> = { gym: 'Gym', swim: 'Swim', test: 'Test', mobility: 'Mobility' }

export const KIND_ICON: Record<SessionKind, IconName> = { gym: 'dumbbell', swim: 'waves', test: 'stopwatch', mobility: 'pulse' }
