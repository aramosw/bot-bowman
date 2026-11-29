// Debriefs and chats with the coach (COACH-1, COACH-5). Builds the context packet from local data,
// calls the coach, checks its proposal lines and stores the turn: messages and proposals sync like
// everything else, so a conversation shows on both devices.
import { db } from '../db/db'
import { createProposals, loadPlanData } from '../db/proposals'
import { save, transact } from '../db/repo'
import { resolveFatigueSettings, SETTINGS_ID } from '../db/settings'
import type { CoachMessage, Conversation, ConversationKind } from '../db/types'
import { appToday } from '../lib/clock'
import { contextJson, sentEvidenceIds, type CoachRows } from '../lib/coachContext'
import { addDays, formatDayMonth, type IsoDate } from '../lib/dates'
import { newId } from '../lib/exercises'
import { fatigueEngine } from '../lib/fatigue'
import { resolveThresholds } from '../lib/fatigueThresholds'
import { checkLine } from '../lib/proposals'
import { askCoach, type CoachMode, type CoachOutput, type CoachReply } from './client'

export async function loadCoachRows(): Promise<CoachRows> {
  const [
    blocks, weekPlans, sessionTemplates, templateExercises, templateSwimSets, templateTests, plannedSessions, exercises,
    sessions, exerciseLogs, setLogs, swimSetLogs, swimReps, testSessions, testResults, readiness, niggles, evidenceItems, proposals,
  ] = await Promise.all([
    db.blocks.toArray(), db.weekPlans.toArray(), db.sessionTemplates.toArray(), db.templateExercises.toArray(),
    db.templateSwimSets.toArray(), db.templateTests.toArray(), db.plannedSessions.toArray(), db.exercises.toArray(),
    db.sessions.toArray(), db.exerciseLogs.toArray(), db.setLogs.toArray(), db.swimSetLogs.toArray(), db.swimReps.toArray(),
    db.testSessions.toArray(), db.testResults.toArray(), db.readiness.toArray(), db.niggles.toArray(),
    db.evidenceItems.toArray(), db.proposals.toArray(),
  ])
  return {
    blocks, weekPlans, sessionTemplates, templateExercises, templateSwimSets, templateTests, plannedSessions, exercises,
    sessions, exerciseLogs, setLogs, swimSetLogs, swimReps, testSessions, testResults, readiness, niggles, evidenceItems, proposals,
  }
}

/** The packet for today (and the session being debriefed), with the evidence ids it carries. */
export async function buildPacket(sessionId?: string, today: IsoDate = appToday()): Promise<{ json: string; evidenceIds: string[] }> {
  const rows = await loadCoachRows()
  const settings = await db.settings.get(SETTINGS_ID)
  const thresholds = resolveThresholds(settings?.thresholds)
  const fs = resolveFatigueSettings(settings)
  const engine = fatigueEngine(rows, thresholds, { strokeCountStrokes: fs.strokeCountStrokes })
  const fatigue = Array.from({ length: 7 }, (_, i) => engine.statusOn(addDays(today, i - 6)))
  const json = contextJson({ rows, today, fatigue, thresholds, niggleAdvice: fs.niggleAdvice, profile: settings?.coach?.profile, sessionId })
  return { json, evidenceIds: sentEvidenceIds(rows) }
}

/** A session's debrief has a fixed id, so two devices can't start two debriefs of it. */
export const debriefId = (sessionId: string) => `deb-${sessionId}`

export async function ensureDebrief(sessionId: string, now = Date.now()): Promise<Conversation> {
  const session = await db.sessions.get(sessionId)
  const tpl = session?.templateId ? await db.sessionTemplates.get(session.templateId) : undefined
  return transact(['conversations'], async () => {
    const id = debriefId(sessionId)
    const existing = await db.conversations.get(id)
    if (existing) return existing
    const name = tpl?.name ?? (session?.kind === 'swim' ? 'Swim Session' : 'Gym Session')
    const when = session ? ` · ${formatDayMonth(session.date)}` : ''
    const row: Conversation = { id, kind: 'debrief', sessionId, title: `Debrief: ${name}${when}`, createdAt: now }
    await save('conversations', row)
    return (await db.conversations.get(id))!
  })
}

export async function newChat(now = Date.now()): Promise<string> {
  const id = newId('chat')
  await save('conversations', { id, kind: 'chat' as ConversationKind, title: 'Chat', createdAt: now })
  return id
}

/** The coach's reply as conversation text: the reply, then any questions, numbered. */
export function replyContent(output: CoachOutput): string {
  const qs = output.questions?.length ? `\n\n${output.questions.map((q, i) => `${i + 1}. ${q}`).join('\n')}` : ''
  return `${output.reply.trim()}${qs}`
}

export async function messagesOf(conversationId: string): Promise<CoachMessage[]> {
  return (await db.messages.where('conversationId').equals(conversationId).toArray()).sort((a, b) => a.createdAt - b.createdAt)
}

export interface TurnResult {
  reply: CoachReply
  proposalIds: string[]
  /** Lines the app couldn't use (unknown targets etc.), for the record. */
  skipped: number
}

/**
 * One turn: stores the athlete's text (if any), asks the coach with the history, stores its reply
 * and its usable proposal lines. Throws CoachError if the coach can't answer; the athlete's text is
 * kept either way.
 */
export async function sendTurn(conversation: Conversation, mode: CoachMode, text?: string, today: IsoDate = appToday()): Promise<TurnResult> {
  if (text?.trim()) {
    await save('messages', { id: newId('msg'), conversationId: conversation.id, role: 'user', content: text.trim(), createdAt: Date.now() })
  }
  const history = (await messagesOf(conversation.id)).map((m) => ({ role: m.role, content: m.content }))
  const packet = await buildPacket(conversation.sessionId, today)
  const reply = await askCoach(mode, packet.json, history)

  const data = await loadPlanData()
  const checked = (reply.output.proposals ?? []).map((l) => checkLine(l, data, packet.evidenceIds))
  const proposalIds = await createProposals(
    checked,
    { trigger: conversation.kind === 'debrief' ? 'debrief' : 'chat', batchId: newId('batch'), conversationId: conversation.id, sessionId: conversation.sessionId },
    Date.now(),
  )
  await save('messages', {
    id: newId('msg'),
    conversationId: conversation.id,
    role: 'assistant',
    content: replyContent(reply.output),
    proposalIds: proposalIds.length ? proposalIds : undefined,
    createdAt: Date.now(),
  })
  return { reply, proposalIds, skipped: checked.length - proposalIds.length }
}
