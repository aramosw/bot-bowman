// Debriefs and chats with the coach (COACH-1, COACH-5). Builds the context packet from local data,
// calls the coach, checks its proposal lines and stores the turn: messages and proposals sync like
// everything else, so a conversation shows on both devices.
import { db } from '../db/db'
import { createProposals, loadPlanData } from '../db/proposals'
import { patch, remove, save, transact } from '../db/repo'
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

/** A chat's name in the list. Debriefs keep theirs until renamed. */
export async function renameConversation(id: string, title: string): Promise<void> {
  const next = title.trim()
  if (next) await patch('conversations', id, { title: next.slice(0, 80) })
}

/** A new chat is named after its first message, as Claude does, until the athlete renames it. */
export function titleFrom(text: string): string {
  const line = text.trim().split(/\r?\n/)[0].replace(/\s+/g, ' ')
  return line.length > 48 ? `${line.slice(0, 47).trimEnd()}…` : line
}

/** Pending lines that came with these replies; accepted or rejected ones stay, as the record of a change. */
async function pendingProposalIds(messages: CoachMessage[]): Promise<string[]> {
  const ids = messages.flatMap((m) => m.proposalIds ?? [])
  return (await db.proposals.bulkGet(ids)).filter((p) => p?.status === 'pending').map((p) => p!.id)
}

/** Deletes a debrief or chat, its messages and its undecided proposals. */
export async function deleteConversation(id: string): Promise<void> {
  await transact(['conversations', 'messages', 'proposals'], async () => {
    const messages = await messagesOf(id)
    await remove('proposals', await pendingProposalIds(messages))
    await remove('messages', messages.map((m) => m.id))
    await remove('conversations', [id])
  })
}

/**
 * Editing a sent message: removes it and everything after it (with the undecided proposals of those
 * replies), so the edited text can be sent in its place. Returns the mode to send it with.
 */
export async function rewindTo(conversation: Conversation, messageId: string): Promise<CoachMode> {
  return transact(['messages', 'proposals'], async () => {
    const messages = await messagesOf(conversation.id)
    const at = messages.findIndex((m) => m.id === messageId)
    if (at === -1) return 'chat'
    const later = messages.slice(at)
    await remove('proposals', await pendingProposalIds(later))
    await remove('messages', later.map((m) => m.id))
    const replies = messages.slice(0, at).filter((m) => m.role === 'assistant').length
    return conversation.kind === 'debrief' && replies <= 1 ? 'proposals' : 'chat'
  })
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
    const current = await db.conversations.get(conversation.id)
    if (current?.kind === 'chat' && (!current.title || current.title === 'Chat')) await patch('conversations', current.id, { title: titleFrom(text) })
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
