import Dexie, { type EntityTable } from 'dexie'
import type {
  Block,
  PlannedSession,
  SessionTemplate,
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
  }
}

export const db = new BotBowmanDb()
