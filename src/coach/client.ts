// Calls the coach Edge Function (SPEC §9.1). With VITE_COACH_FAKE=1 it answers with canned replies
// built from the context packet instead, so the screens can be built and checked for free.
import { FunctionsHttpError } from '@supabase/supabase-js'
import type { CoachLine } from '../lib/proposals'
import { supabase } from '../sync/supabase'
import { fakeCoach } from './fake'

export type CoachMode = 'questions' | 'proposals' | 'chat'

export interface CoachOutput {
  reply: string
  questions?: string[]
  proposals?: CoachLine[]
}

export interface CoachReply {
  output: CoachOutput
  provider: string
  model: string
  freeTier: boolean
  costGbp: number
  spentGbp: number
  capGbp: number
}

export class CoachError extends Error {
  status?: number
  constructor(message: string, status?: number) {
    super(message)
    this.status = status
  }
}

export interface CoachTurn {
  role: 'user' | 'assistant'
  content: string
}

export const coachIsFake = import.meta.env.VITE_COACH_FAKE === '1'

/** One coach call. `context` is the packet JSON (lib/coachContext.contextJson). */
export async function askCoach(mode: CoachMode, context: string, messages: CoachTurn[] = []): Promise<CoachReply> {
  if (coachIsFake) return fakeCoach(mode, context, messages)
  if (!supabase) throw new CoachError('The coach needs the app to be connected to Supabase.')
  if (typeof navigator !== 'undefined' && !navigator.onLine) throw new CoachError('The coach needs a connection.')
  const { data, error } = await supabase.functions.invoke<CoachReply>('coach', { body: { mode, context, messages } })
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const res = error.context as Response
      const body = (await res.json().catch(() => undefined)) as { error?: string } | undefined
      throw new CoachError(body?.error ?? `The coach failed (${res.status}).`, res.status)
    }
    throw new CoachError('The coach could not be reached.')
  }
  if (!data?.output || typeof data.output.reply !== 'string') throw new CoachError('The coach’s reply could not be read.')
  return data
}

/** The coach's reply as text for the conversation history sent back on the next call. */
export function replyText(output: CoachOutput): string {
  return JSON.stringify(output)
}
