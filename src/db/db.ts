import Dexie, { type EntityTable } from 'dexie'
import type {
  Block,
  Exercise,
  ExerciseLog,
  PlannedSession,
  Readiness,
  Session,
  SessionTemplate,
  SetLog,
  TemplateExercise,
  TemplateSwimSet,
  WeekPlan,
} from './types'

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
  plannedSessions!: EntityTable<PlannedSession, 'id'>
  exercises!: EntityTable<Exercise, 'id'>
  sessions!: EntityTable<Session, 'id'>
  exerciseLogs!: EntityTable<ExerciseLog, 'id'>
  setLogs!: EntityTable<SetLog, 'id'>
  readiness!: EntityTable<Readiness, 'id'>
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
  }
}

export const db = new BotBowmanDb()
