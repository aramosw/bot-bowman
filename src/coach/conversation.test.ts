import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../db/db'
import { seedIfEmpty } from '../db/seed'
import type { CoachReply } from './client'

const reply = vi.fn<() => Promise<CoachReply>>()
vi.mock('./client', async (orig) => ({ ...(await orig<typeof import('./client')>()), askCoach: (...args: unknown[]) => (calls.push(args), reply()) }))
const calls: unknown[][] = []

const { buildPacket, deleteConversation, ensureDebrief, messagesOf, newChat, renameConversation, replyContent, rewindTo, sendTurn, titleFrom } =
  await import('./conversation')

const meta = { provider: 'fake', model: 'fake', freeTier: true, costGbp: 0, spentGbp: 0, capGbp: 20 }

beforeEach(async () => {
  await db.delete()
  await db.open()
  await seedIfEmpty(db)
  calls.length = 0
  await db.sessions.put({ id: 's-1', date: '2026-12-09', slot: 'am', kind: 'gym', startedAt: 1, origin: 'logger', sessionRpe: 7 })
})

describe('coach conversations', () => {
  it('starts one debrief per session', async () => {
    const a = await ensureDebrief('s-1', 1)
    const b = await ensureDebrief('s-1', 2)
    expect(b).toEqual(a)
    expect(a).toMatchObject({ id: 'deb-s-1', kind: 'debrief', sessionId: 's-1' })
  })

  it('stores the turn, sends the history and keeps usable proposal lines only', async () => {
    const conv = await ensureDebrief('s-1')
    reply.mockResolvedValueOnce({ ...meta, output: { reply: 'Good work.', questions: ['Set 3 dropped to 6: planned?'] } })
    await sendTurn(conv, 'questions', undefined, '2026-12-09')
    const week = (await db.weekPlans.toArray())[0]
    reply.mockResolvedValueOnce({
      ...meta,
      output: {
        reply: 'Hold steady.',
        proposals: [
          { change: { kind: 'week', weekPlanId: week.id, notes: 'Easy week' }, rationale: 'Readiness low.', evidence_grade: 'J', source: 'data', check: 'Readiness back to 3+' },
          { change: { kind: 'week', weekPlanId: 'nope', notes: 'x' }, rationale: 'Bad target.', evidence_grade: 'J', source: 'data' },
        ],
      },
    })
    const turn = await sendTurn(conv, 'proposals', 'Yes, last set to failure.', '2026-12-09')
    expect(turn.proposalIds).toHaveLength(1)
    expect(turn.skipped).toBe(1)

    const msgs = await messagesOf(conv.id)
    expect(msgs.map((m) => m.role)).toEqual(['assistant', 'user', 'assistant'])
    expect(msgs[0].content).toBe('Good work.\n\n1. Set 3 dropped to 6: planned?')
    expect(msgs[2].proposalIds).toEqual(turn.proposalIds)
    expect(calls[1][0]).toBe('proposals')
    expect(calls[1][2]).toEqual([
      { role: 'assistant', content: 'Good work.\n\n1. Set 3 dropped to 6: planned?' },
      { role: 'user', content: 'Yes, last set to failure.' },
    ])
    const p = (await db.proposals.get(turn.proposalIds[0]))!
    expect(p).toMatchObject({ trigger: 'debrief', conversationId: 'deb-s-1', sessionId: 's-1', status: 'pending' })
  })

  it('builds a packet with the session and seven days of fatigue', async () => {
    const { json } = await buildPacket('s-1', '2026-12-09')
    const c = JSON.parse(json)
    expect(c.session_debriefed.session_id).toBe('s-1')
    expect(c.fatigue.days).toHaveLength(7)
  })

  it('formats replies with numbered questions', () => {
    expect(replyContent({ reply: ' Hi ', questions: ['A?', 'B?'] })).toBe('Hi\n\n1. A?\n2. B?')
    expect(replyContent({ reply: 'Hi' })).toBe('Hi')
  })
})

describe('managing chats', () => {
  async function debriefWithProposal() {
    const conv = await ensureDebrief('s-1')
    reply.mockResolvedValueOnce({ ...meta, output: { reply: 'Questions?', questions: ['How was it?'] } })
    await sendTurn(conv, 'questions', undefined, '2026-12-09')
    const week = (await db.weekPlans.toArray())[0]
    reply.mockResolvedValueOnce({
      ...meta,
      output: { reply: 'Ease off.', proposals: [{ change: { kind: 'week', weekPlanId: week.id, notes: 'Easy' }, rationale: 'Tired.', evidence_grade: 'J', source: 'data', check: 'RPE' }] },
    })
    const turn = await sendTurn(conv, 'proposals', 'Tired.', '2026-12-09')
    return { conv, proposalId: turn.proposalIds[0] }
  }

  it('names a new chat after its first message, until renamed', async () => {
    const id = await newChat()
    const conv = (await db.conversations.get(id))!
    reply.mockResolvedValue({ ...meta, output: { reply: 'Sure.' } })
    await sendTurn(conv, 'chat', 'Should I swim on Saturday?\nI feel fine.', '2026-12-09')
    expect((await db.conversations.get(id))?.title).toBe('Should I swim on Saturday?')
    await renameConversation(id, '  Saturday swim  ')
    await sendTurn(conv, 'chat', 'And Sunday?', '2026-12-09')
    expect((await db.conversations.get(id))?.title).toBe('Saturday swim')
    expect(titleFrom('x'.repeat(60))).toHaveLength(48)
  })

  it('rewinds to an edited answer and drops the undecided proposals after it', async () => {
    const { conv, proposalId } = await debriefWithProposal()
    const answer = (await messagesOf(conv.id))[1]
    expect(await rewindTo(conv, answer.id)).toBe('proposals')
    expect((await messagesOf(conv.id)).map((m) => m.role)).toEqual(['assistant'])
    expect(await db.proposals.get(proposalId)).toBeUndefined()
  })

  it('deletes a conversation but keeps proposals already decided', async () => {
    const { conv, proposalId } = await debriefWithProposal()
    await db.proposals.update(proposalId, { status: 'accepted' })
    await deleteConversation(conv.id)
    expect(await db.conversations.get(conv.id)).toBeUndefined()
    expect(await messagesOf(conv.id)).toEqual([])
    expect((await db.proposals.get(proposalId))?.status).toBe('accepted')
  })
})
