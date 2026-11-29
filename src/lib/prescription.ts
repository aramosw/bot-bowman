// Targets for one exercise: the template, with any week-specific override applied.
import type {
  Exercise,
  ExerciseUnit,
  PlannedSession,
  PrescriptionOverride,
  TemplateExercise,
} from '../db/types'

export interface Prescription {
  sets: number
  repMin: number
  repMax: number
  targetRir?: number
  /** Target load this week (kg; added kg for bodyweight), from the override. */
  weightKg?: number
  restS?: number
  notes?: string
  /** True when this planned session changes the template's targets. */
  overridden: boolean
}

export function effectivePrescription(
  te: TemplateExercise,
  planned?: Pick<PlannedSession, 'overrides'>,
): Prescription {
  const o: PrescriptionOverride | undefined = planned?.overrides?.[te.id]
  const has = (k: keyof PrescriptionOverride) => o?.[k] !== undefined && o[k] !== ''
  return {
    sets: has('sets') ? o!.sets! : te.sets,
    repMin: has('repMin') ? o!.repMin! : te.repMin,
    repMax: has('repMax') ? o!.repMax! : te.repMax,
    targetRir: has('targetRir') ? o!.targetRir : te.targetRir,
    weightKg: has('weightKg') ? o!.weightKg : undefined,
    restS: te.restS,
    notes: has('note') ? o!.note : te.notes,
    overridden: !!o && (['sets', 'repMin', 'repMax', 'targetRir', 'weightKg', 'note'] as const).some(has),
  }
}

function range(min: number, max: number): string {
  return max <= min ? `${min}` : `${min}–${max}`
}

/** "4 × 4–6 @ RIR 2", "3 × 20–30 s", "3 × 8 @ 62 kg, RIR 2", "3 × 6–8 @ +10 kg" */
export function formatTarget(
  p: Pick<Prescription, 'sets' | 'repMin' | 'repMax' | 'targetRir'> & { weightKg?: number },
  unit: ExerciseUnit,
): string {
  const reps = range(p.repMin, p.repMax) + (unit === 's' ? ' s' : '')
  const load = p.weightKg !== undefined && (unit === 'kg' || unit === 'bw') ? `${unit === 'bw' ? '+' : ''}${p.weightKg} kg` : undefined
  const rir = p.targetRir !== undefined ? `RIR ${p.targetRir}` : undefined
  const tail = [load, rir].filter(Boolean).join(', ')
  return `${p.sets} × ${reps}${tail ? ` @ ${tail}` : ''}`
}

export function formatRest(restS?: number): string | undefined {
  if (!restS) return undefined
  if (restS < 60) return `${restS} s rest`
  const m = Math.floor(restS / 60)
  const s = restS % 60
  return `${m}${s ? `:${String(s).padStart(2, '0')}` : ''} min rest`
}

/** The template's exercises, in order, with this session's targets applied. */
export function plannedExercises(
  planned: Pick<PlannedSession, 'templateId' | 'overrides'>,
  items: TemplateExercise[],
): Array<{ item: TemplateExercise; target: Prescription }> {
  return items
    .filter((i) => i.templateId === planned.templateId)
    .sort((a, b) => a.order - b.order)
    .map((item) => ({ item, target: effectivePrescription(item, planned) }))
}

/** "Back squat 4 × 4–6 @ RIR 2" per exercise, for session cards (DASH-3). */
export function prescriptionLines(
  planned: Pick<PlannedSession, 'templateId' | 'overrides'>,
  items: TemplateExercise[],
  exercises: Record<string, Pick<Exercise, 'name' | 'unit'>>,
): string[] {
  return plannedExercises(planned, items).map(({ item, target }) => {
    const ex = exercises[item.exerciseId]
    return `${ex?.name ?? 'Unknown'} ${formatTarget(target, ex?.unit ?? 'kg')}`
  })
}
