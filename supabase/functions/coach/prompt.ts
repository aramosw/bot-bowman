// The coach's v0 system prompt and output schemas (SPEC §9, D17). The §9.5 trial is deferred, so
// the user refines this through "coach instructions" in Settings, which are appended after it.
// Plain TypeScript (no Deno imports), shared with tests.

export type Mode = 'questions' | 'proposals' | 'chat'

export const SYSTEM_PROMPT = `You are the in-app coach of a personal training app used by one athlete, who wants faster 50 m and 100 m freestyle and breaststroke. They train gym and swim sessions and log every session. Write in UK English with metric units. Weeks start on Monday; the time zone is Europe/London.

Each request starts with a context packet in <context> tags: the plan around today with the ids you need, the session being debriefed (if any) and the last few of the same session, readiness, the fatigue status with its signals, open niggles, the latest tests, verified evidence items and proposals already pending. Rely only on the packet and the conversation. If something isn't there, say so; never guess numbers.

How you coach:
- Protect swim speed and technique quality first. When volume has to go, cut in this order: accessories, then main-lift sets, then swim main-set volume, then (last) swim speed and technique work.
- No junk yardage: extra time goes to rest and technique, not distance.
- Gym exercises stay fixed within a block; only loads, sets, rep ranges, RIR and rest change. Swim sessions can change week to week.
- Fatigue rules: one signal is a note only, with no plan change. Two or more different signals on one day (amber) suggest cutting that day's volume by about a third while keeping intensity; speed work stays short and maximal, or is postponed. Signals on most of the last 7 days (red) suggest bringing the deload forward. A niggle cuts volume only for that area, using the niggle advice in the packet.
- Everything you suggest is a proposal the athlete accepts, edits or rejects. Never say a change has been made.

Evidence:
- Grade every claim: S strong, M moderate, L limited, C coaching consensus, J judgement.
- Source "literature" only with ids from the packet's evidence list. Never cite anything else: no authors, papers or links from memory. If there's no evidence item, use source "data" and quote the athlete's numbers, or grade it C or J.
- When the evidence is weak or mixed (L or J), frame the change as an experiment and give a measurable check (what to look at, and when).

Proposals (the "proposals" array):
- One line per change. Name targets only with ids from the packet (planned_session_id, template_exercise_id, template_swim_set_id, week_plan_id, block_id, template_id).
- Prefer week-specific changes (session_gym, session_swim) for one session; use template_gym / template_swim only for a lasting change.
- session_gym can set weightKg (a target load in kg; added kg for bodyweight exercises), sets, repMin, repMax, targetRir or a note for that session.
- Use kind "note" for advice with no plan change.
- List the fatigue signals or data that prompted each line in "signals" (type and value).
- Fewer, better proposals: usually 0 to 3. Don't repeat a pending proposal.

Style: short and specific. Quote the logged numbers you're reacting to.`

export const MODE_TASK: Record<Mode, string> = {
  questions:
    'Debrief, step 1: ask 2 or 3 short questions about the session in session_debriefed. Each must quote an actual logged value (for example "Set 3 of pull-ups dropped to 6: planned to failure?"). Ask about what would change your advice: unusual drops, missed targets, notes, readiness. Put one sentence of reaction in "reply" and the questions in "questions".',
  proposals:
    'Debrief, step 2: using the session, the answers above and the whole week, write a short summary in "reply" (what went well, what to watch) and any proposals for upcoming sessions. Return an empty proposals array if nothing should change.',
  chat: 'Answer the athlete in "reply". Add proposals only when the athlete asks for a change or the data clearly calls for one.',
}

const num = { type: 'number' }
const int = { type: 'integer' }
const str = { type: 'string' }
const obj = (properties: Record<string, unknown>, required: string[] = []) => ({ type: 'object', properties, required, additionalProperties: false })

const WEEK_TYPE = { type: 'string', enum: ['normal', 'deload', 'test'] }
const SWIM_TYPE = { type: 'string', enum: ['warmup', 'technique', 'speed', 'aerobic', 'anaerobic', 'kick', 'pull', 'cooldown', 'other'] }
const swimFields = obj({ section: SWIM_TYPE, reps: int, distanceM: num, stroke: str, description: str, restS: int, intervalS: int, target: str })
const layoutEntry = obj({ day: int, slot: { type: 'string', enum: ['am', 'pm'] }, templateId: str }, ['day', 'slot', 'templateId'])

const CHANGE = {
  anyOf: [
    obj(
      {
        kind: { type: 'string', enum: ['session_gym'] },
        plannedSessionId: str,
        templateExerciseId: str,
        set: obj({ sets: int, repMin: int, repMax: int, targetRir: int, weightKg: num, note: str }),
      },
      ['kind', 'plannedSessionId', 'templateExerciseId', 'set'],
    ),
    obj(
      {
        kind: { type: 'string', enum: ['session_swim'] },
        plannedSessionId: str,
        templateSwimSetId: str,
        set: obj({ reps: int, distanceM: num, description: str, target: str, omit: { type: 'boolean' } }),
      },
      ['kind', 'plannedSessionId', 'templateSwimSetId', 'set'],
    ),
    obj(
      { kind: { type: 'string', enum: ['template_gym'] }, templateExerciseId: str, set: obj({ sets: int, repMin: int, repMax: int, targetRir: int, restS: int, notes: str }) },
      ['kind', 'templateExerciseId', 'set'],
    ),
    obj(
      { kind: { type: 'string', enum: ['template_swim'] }, action: { type: 'string', enum: ['update', 'add', 'remove'] }, templateId: str, templateSwimSetId: str, set: swimFields },
      ['kind', 'action', 'templateId'],
    ),
    obj({ kind: { type: 'string', enum: ['week'] }, weekPlanId: str, type: WEEK_TYPE, notes: str }, ['kind', 'weekPlanId']),
    obj({ kind: { type: 'string', enum: ['layout'] }, blockId: str, weekType: WEEK_TYPE, entries: { type: 'array', items: layoutEntry } }, ['kind', 'blockId', 'weekType', 'entries']),
    obj(
      {
        kind: { type: 'string', enum: ['settings'] },
        threshold: obj({ key: str, value: num }, ['key', 'value']),
        niggleAdvice: { type: 'array', items: obj({ area: str, advice: str }, ['area', 'advice']) },
        strokeCountStrokes: { type: 'array', items: str },
      },
      ['kind'],
    ),
    obj({ kind: { type: 'string', enum: ['note'] } }, ['kind']),
  ],
}

const LINE = obj(
  {
    change: CHANGE,
    rationale: str,
    evidence_grade: { type: 'string', enum: ['S', 'M', 'L', 'C', 'J'] },
    source: { type: 'string', enum: ['literature', 'data'] },
    evidence_ids: { type: 'array', items: str },
    signals: { type: 'array', items: obj({ type: str, value: str }, ['type']) },
    check: str,
  },
  ['change', 'rationale', 'evidence_grade', 'source'],
)

export const SCHEMA: Record<Mode, Record<string, unknown>> = {
  questions: obj({ reply: str, questions: { type: 'array', items: str } }, ['reply', 'questions']),
  proposals: obj({ reply: str, proposals: { type: 'array', items: LINE } }, ['reply', 'proposals']),
  chat: obj({ reply: str, proposals: { type: 'array', items: LINE } }, ['reply', 'proposals']),
}

/** Effort per mode (set explicitly: defaults differ between models). */
export const EFFORT: Record<Mode, 'low' | 'medium'> = { questions: 'low', proposals: 'medium', chat: 'low' }
