// Canned coach replies for VITE_COACH_FAKE=1: built from the context packet, so questions quote real
// logged values and proposals name real targets. For building and checking screens without spend.
import type { CoachLine } from '../lib/proposals'
import type { CoachMode, CoachReply, CoachTurn } from './client'

interface FakeContext {
  session_debriefed?: {
    template?: string
    session_rpe?: number
    exercises?: Array<{ exercise?: string; sets: Array<{ set: number; kg?: number; reps?: number; rir?: number }> }>
    swim?: Array<{ type: string; description?: string; per_rep?: Array<{ rep: number; s?: number; sc?: number }> }>
  }
  planned_sessions?: Array<{
    planned_session_id: string
    date: string
    status: string
    gym?: Array<{ template_exercise_id: string; exercise?: string }>
    swim?: Array<{ template_swim_set_id: string; type: string }>
  }>
  fatigue?: { today: string; days: Array<{ signals: Array<{ type: string; value?: number }> }> }
  today?: string
}

function questions(c: FakeContext): string[] {
  const s = c.session_debriefed
  const out: string[] = []
  for (const ex of s?.exercises ?? []) {
    const reps = ex.sets.map((x) => x.reps).filter((r): r is number => r !== undefined)
    if (reps.length >= 2 && reps[reps.length - 1] < reps[0]) {
      out.push(`${ex.exercise}: set ${reps.length} dropped to ${reps[reps.length - 1]} from ${reps[0]}. Was that planned close to failure?`)
    }
  }
  for (const b of s?.swim ?? []) {
    const times = (b.per_rep ?? []).map((r) => r.s).filter((t): t is number => t !== undefined)
    if (times.length >= 2) out.push(`${b.description || b.type}: reps went ${times[0]} s → ${times[times.length - 1]} s. How did the last ones feel?`)
  }
  if (s?.session_rpe !== undefined) out.push(`You rated the session ${s.session_rpe}/10. Was that the effort you planned?`)
  if (out.length === 0) out.push('What stood out in this session?', 'Anything that felt off: sleep, soreness, a niggle?')
  return out.slice(0, 3)
}

function proposals(c: FakeContext): CoachLine[] {
  const today = c.today ?? ''
  const next = (c.planned_sessions ?? []).find((p) => p.date > today && p.status === 'planned' && (p.gym?.length || p.swim?.length))
  const signals = (c.fatigue?.days ?? []).flatMap((d) => d.signals).map((s) => ({ type: s.type, value: s.value !== undefined ? String(s.value) : undefined }))
  const lines: CoachLine[] = [
    { change: { kind: 'note' }, rationale: 'Fake coach: no real advice. Keep logging as you are.', evidence_grade: 'J', source: 'data', signals },
  ]
  const gym = next?.gym?.[0]
  if (next && gym) {
    lines.push({
      change: { kind: 'session_gym', plannedSessionId: next.planned_session_id, templateExerciseId: gym.template_exercise_id, set: { targetRir: 2 } },
      rationale: `Fake coach: hold ${gym.exercise ?? 'this lift'} at RIR 2 next time to test the screen.`,
      evidence_grade: 'J',
      source: 'data',
      check: 'Compare reps at the same load next week.',
    })
  }
  const swim = next?.swim?.[0]
  if (next && swim && !gym) {
    lines.push({
      change: { kind: 'session_swim', plannedSessionId: next.planned_session_id, templateSwimSetId: swim.template_swim_set_id, set: { target: 'Hold stroke count ±1' } },
      rationale: 'Fake coach: a target to test the screen.',
      evidence_grade: 'C',
      source: 'data',
    })
  }
  return lines
}

export async function fakeCoach(mode: CoachMode, context: string, messages: CoachTurn[]): Promise<CoachReply> {
  await new Promise((r) => setTimeout(r, 400))
  const c = JSON.parse(context) as FakeContext
  const meta = { provider: 'fake', model: 'fake', freeTier: true, costGbp: 0, spentGbp: 0, capGbp: 20 }
  if (mode === 'questions') {
    return { ...meta, output: { reply: `Thanks for logging ${c.session_debriefed?.template ?? 'that session'}.`, questions: questions(c) } }
  }
  if (mode === 'proposals') {
    return { ...meta, output: { reply: 'Fake summary: the session was logged and nothing looks alarming.', proposals: proposals(c) } }
  }
  const last = messages.filter((m) => m.role === 'user').at(-1)?.content ?? ''
  // A chat message containing "propose" gets the canned proposals, to test the cards from chat.
  const lines = /propose/i.test(last) ? proposals(c) : []
  return { ...meta, output: { reply: `Fake coach: you said "${last.slice(0, 80)}". Fatigue today is ${c.fatigue?.today ?? 'unknown'}.`, proposals: lines } }
}
