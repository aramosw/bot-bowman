import Dexie, { type EntityTable } from 'dexie'
import type {
  Block,
  CoachMessage,
  Conversation,
  EvidenceItem,
  Exercise,
  ExerciseLog,
  Niggle,
  PlanChange,
  PlannedSession,
  Proposal,
  Readiness,
  Session,
  SessionTemplate,
  SetLog,
  Settings,
  SwimRep,
  SwimSetLog,
  TemplateExercise,
  TemplateSwimSet,
  TemplateTest,
  TestResult,
  TestSession,
  WeekPlan,
} from './types'

/** A local change waiting to be pushed: one entry per row, the latest write wins. */
export interface OutboxEntry {
  /** `<table>:<id>` */
  key: string
  table: string
  id: string
  /** The write's updatedAt (ms). */
  at: number
  deleted: boolean
}

export interface Meta {
  key: string
  value: string
}

export class BotBowmanDb extends Dexie {
  blocks!: EntityTable<Block, 'id'>
  weekPlans!: EntityTable<WeekPlan, 'id'>
  sessionTemplates!: EntityTable<SessionTemplate, 'id'>
  templateExercises!: EntityTable<TemplateExercise, 'id'>
  templateSwimSets!: EntityTable<TemplateSwimSet, 'id'>
  templateTests!: EntityTable<TemplateTest, 'id'>
  plannedSessions!: EntityTable<PlannedSession, 'id'>
  exercises!: EntityTable<Exercise, 'id'>
  sessions!: EntityTable<Session, 'id'>
  exerciseLogs!: EntityTable<ExerciseLog, 'id'>
  setLogs!: EntityTable<SetLog, 'id'>
  readiness!: EntityTable<Readiness, 'id'>
  swimSetLogs!: EntityTable<SwimSetLog, 'id'>
  swimReps!: EntityTable<SwimRep, 'id'>
  testSessions!: EntityTable<TestSession, 'id'>
  testResults!: EntityTable<TestResult, 'id'>
  niggles!: EntityTable<Niggle, 'id'>
  settings!: EntityTable<Settings, 'id'>
  conversations!: EntityTable<Conversation, 'id'>
  messages!: EntityTable<CoachMessage, 'id'>
  proposals!: EntityTable<Proposal, 'id'>
  planChanges!: EntityTable<PlanChange, 'id'>
  evidenceItems!: EntityTable<EvidenceItem, 'id'>
  outbox!: EntityTable<OutboxEntry, 'key'>
  meta!: EntityTable<Meta, 'key'>

  constructor(name = 'bot-bowman') {
    super(name)
    this.version(1).stores({
      blocks: 'id, startDate',
      weekPlans: 'id, blockId, startDate',
      sessionTemplates: 'id, code',
      templateExercises: 'id, templateId',
      templateSwimSets: 'id, templateId',
      plannedSessions: 'id, weekPlanId, date',
      meta: 'key',
    })
    this.version(2).stores({
      templateExercises: 'id, templateId, exerciseId',
      exercises: 'id, name',
      sessions: 'id, plannedSessionId, date, templateId',
      exerciseLogs: 'id, sessionId, exerciseId',
      setLogs: 'id, sessionId, exerciseLogId, exerciseId',
      readiness: 'id, date',
    })
    this.version(3).stores({
      outbox: 'key, table',
    })
    this.version(4).stores({
      swimSetLogs: 'id, sessionId, templateSwimSetId',
      swimReps: 'id, sessionId, swimSetLogId',
    })
    this.version(5).stores({
      testSessions: 'id, plannedSessionId, weekPlanId, date',
      testResults: 'id, testSessionId',
    })
    this.version(6).stores({
      niggles: 'id, startDate',
      settings: 'id',
    })
    this.version(7).stores({
      templateTests: 'id, templateId',
    })
    this.version(8).stores({
      conversations: 'id, sessionId, createdAt',
      messages: 'id, conversationId',
      proposals: 'id, status, batchId, conversationId, sessionId',
      planChanges: 'id, proposalId',
      evidenceItems: 'id',
    })
  }
}

export const db = new BotBowmanDb()
