// Proposal lines from the coach (COACH-2/3): stored as pending, then accepted (as made or edited)
// or rejected by the user. Accepting re-reads the target first: if the plan changed since the line
// was made, it's marked stale and nothing is written. Every applied line leaves a PlanChange row,
// the plan history (PLAN-3). All writes go through the repository, so they sync.
import { appToday } from '../lib/clock'
import { newId } from '../lib/exercises'
import { orderBlocks } from '../lib/swimPlan'
import {
  diffLine,
  snapshot,
  stableJson,
  targetOf,
  validateChange,
  type CheckedLine,
  type PlanData,
  type ProposalChange,
} from '../lib/proposals'
import type { ThresholdKey } from '../lib/fatigueThresholds'
import { relayoutWeeksNotStarted, setWeekNote, setWeekType, updateBlock } from './blocks'
import { db } from './db'
import { setOverride } from './logging'
import { applyDraft } from './planDraft'
import { patch, remove, save, SYNCED_TABLES, transact } from './repo'
import { setNiggleAdvice, setStrokeCountStrokes, setThreshold, SETTINGS_ID } from './settings'
import { setSwimOverride } from './swimLogging'
import type { Proposal, ProposalStatus, ProposalTrigger, TemplateSwimSet } from './types'

export class ProposalError extends Error {}

/** The plan as it stands, for checking and drawing proposal lines. */
export async function loadPlanData(): Promise<PlanData> {
  const [blocks, weekPlans, sessionTemplates, templateExercises, templateSwimSets, plannedSessions, exercises, settings] =
    await Promise.all([
      db.blocks.toArray(),
      db.weekPlans.toArray(),
      db.sessionTemplates.toArray(),
      db.templateExercises.toArray(),
      db.templateSwimSets.toArray(),
      db.plannedSessions.toArray(),
      db.exercises.toArray(),
      db.settings.get(SETTINGS_ID),
    ])
  return { blocks, weekPlans, sessionTemplates, templateExercises, templateSwimSets, plannedSessions, exercises, settings }
}

export interface ProposalMeta {
  trigger: ProposalTrigger
  batchId: string
  conversationId?: string
  sessionId?: string
}

/** Stores checked lines as pending proposals (lines with issues are skipped). Returns the new ids. */
export async function createProposals(lines: CheckedLine[], meta: ProposalMeta, now = Date.now()): Promise<string[]> {
  const data = await loadPlanData()
  return transact(['proposals'], async () => {
    const ids: string[] = []
    for (const { line, warnings, issues } of lines) {
      if (issues.length) continue
      const change = line.change
      const id = newId('prop')
      const row: Proposal = {
        id,
        createdAt: now,
        ...meta,
        ...targetOf(change),
        change: change as Proposal['change'],
        before: snapshot(change, data),
        diff: diffLine(change, data),
        warnings: warnings.length ? warnings : undefined,
        rationale: line.rationale.trim(),
        evidenceIds: line.evidence_ids?.length ? line.evidence_ids : undefined,
        evidenceGrade: line.evidence_grade,
        source: line.source,
        signals: line.signals?.length ? line.signals : undefined,
        checkText: line.check?.trim() || undefined,
        status: 'pending',
      }
      await save('proposals', row)
      ids.push(id)
    }
    return ids
  })
}

async function applyChange(change: ProposalChange): Promise<void> {
  switch (change.kind) {
    case 'session_gym':
      return setOverride(change.plannedSessionId, change.templateExerciseId, change.set)
    case 'session_swim':
      return setSwimOverride(change.plannedSessionId, change.templateSwimSetId, change.set)
    case 'template_gym':
      await patch('templateExercises', change.templateExerciseId, change.set)
      return
    case 'template_swim': {
      if (change.action === 'remove') return remove('templateSwimSets', [change.templateSwimSetId!])
      if (change.action === 'update') {
        await patch('templateSwimSets', change.templateSwimSetId!, change.set ?? {})
        return
      }
      const sets = orderBlocks(await db.templateSwimSets.where('templateId').equals(change.templateId).toArray())
      const row: TemplateSwimSet = {
        id: newId('tss'),
        templateId: change.templateId,
        order: sets.length ? Math.max(...sets.map((s) => s.order)) + 1 : 0,
        section: change.set?.section ?? 'other',
        reps: change.set?.reps ?? 1,
        distanceM: change.set?.distanceM ?? 100,
        stroke: change.set?.stroke ?? '',
        description: change.set?.description ?? '',
        restS: change.set?.restS,
        intervalS: change.set?.intervalS,
        target: change.set?.target,
      }
      return save('templateSwimSets', row)
    }
    case 'week':
      if (change.type !== undefined) await setWeekType(change.weekPlanId, change.type)
      if ('notes' in change) await setWeekNote(change.weekPlanId, change.notes)
      return
    case 'layout': {
      const block = await db.blocks.get(change.blockId)
      await updateBlock(change.blockId, { layouts: { ...block?.layouts, [change.weekType]: change.entries } })
      await relayoutWeeksNotStarted(change.blockId, appToday())
      return
    }
    case 'settings':
      if (change.threshold) await setThreshold(change.threshold.key as ThresholdKey, change.threshold.value)
      if (change.niggleAdvice) await setNiggleAdvice(change.niggleAdvice)
      if (change.strokeCountStrokes) await setStrokeCountStrokes(change.strokeCountStrokes)
      return
    case 'plan_draft':
      await applyDraft(change.draft)
      return
    case 'note':
      return
  }
}

/**
 * Accepts a pending line, as made or with the user's edits (same kind and target). Returns the new
 * status: `stale` when the target changed since the line was made, in which case nothing is applied.
 */
export async function acceptProposal(id: string, edited?: ProposalChange, now = Date.now()): Promise<ProposalStatus> {
  return transact([...SYNCED_TABLES], async () => {
    const p = await db.proposals.get(id)
    if (!p) throw new ProposalError('That proposal no longer exists.')
    if (p.status !== 'pending') return p.status
    const original = p.change as unknown as ProposalChange
    if (edited && (edited.kind !== original.kind || stableJson(targetOf(edited)) !== stableJson(targetOf(original)))) {
      throw new ProposalError('An edit must keep the same target.')
    }
    const data = await loadPlanData()
    if (stableJson(snapshot(original, data)) !== stableJson(p.before)) {
      await patch('proposals', id, { status: 'stale', decidedAt: now })
      return 'stale'
    }
    const change = edited ?? original
    const issues = validateChange(change, data)
    if (issues.length) throw new ProposalError(issues.join(' '))
    await applyChange(change)
    if (change.kind !== 'note') await save('planChanges', {
      id: newId('pc'),
      proposalId: id,
      ...targetOf(change),
      before: p.before,
      after: change,
      at: now,
    })
    const status: ProposalStatus = edited ? 'edited' : 'accepted'
    await patch('proposals', id, { status, decidedAt: now, ...(edited ? { change: edited as Proposal['change'], diff: diffLine(edited, data) } : {}) })
    return status
  })
}

export async function rejectProposal(id: string, now = Date.now()): Promise<void> {
  await transact(['proposals'], async () => {
    const p = await db.proposals.get(id)
    if (p?.status === 'pending') await patch('proposals', id, { status: 'rejected', decidedAt: now })
  })
}
