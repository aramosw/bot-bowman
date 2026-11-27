// Text import of an old gym log (GYM-7): `Date, Session, Exercise, Set, Weight (kg), Reps, Notes`,
// typed or pasted (comma- or tab-separated). Blank Date / Session / Exercise cells repeat the row above,
// a blank Set counts up within the exercise. Ids are derived from the content, so importing the
// same rows again replaces them instead of duplicating.
import type { Exercise, ExerciseLog, Session, SessionTemplate, SetLog } from '../db/types'
import type { IsoDate } from './dates'
import { findExercise, normaliseName } from './exercises'

export interface ImportRow {
  line: number
  date: IsoDate
  session: string
  exercise: string
  setNo: number
  weight?: number
  bodyweight: boolean
  reps?: number
  note?: string
}

export interface ImportError {
  line: number
  message: string
}

const COLUMNS = ['date', 'session', 'exercise', 'set', 'weight', 'reps', 'notes'] as const
type Column = (typeof COLUMNS)[number]

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

/** Splits one line on tabs, or on commas outside double quotes. */
export function splitLine(line: string): string[] {
  if (line.includes('\t')) return line.split('\t').map((c) => c.trim())
  const cells: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') {
        cell += '"'
        i++
      } else quoted = !quoted
    } else if (ch === ',' && !quoted) {
      cells.push(cell.trim())
      cell = ''
    } else cell += ch
  }
  cells.push(cell.trim())
  return cells
}

/** 25/11/2026, 25/11/26, 2026-11-25, 25 Nov 2026, 25 November 2026 → 2026-11-25 */
export function parseDate(text: string): IsoDate | undefined {
  const t = text.trim()
  const pad = (n: number) => String(n).padStart(2, '0')
  const valid = (y: number, m: number, d: number) => {
    const date = new Date(Date.UTC(y, m - 1, d))
    return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
  }
  const build = (y: number, m: number, d: number) => (valid(y, m, d) ? `${y}-${pad(m)}-${pad(d)}` : undefined)

  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (m) return build(+m[1], +m[2], +m[3])
  m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/)
  if (m) return build(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2], +m[1])
  m = t.match(/^(\d{1,2})\s+([a-z]+)\.?\s+(\d{4})$/i)
  if (m) {
    const month = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase())
    if (month >= 0) return build(+m[3], month + 1, +m[1])
  }
  return undefined
}

function parseNumber(text: string): number | undefined {
  const t = text.replace(/kg$/i, '').replace(',', '.').trim()
  if (t === '') return undefined
  const n = Number(t)
  return Number.isFinite(n) ? n : NaN
}

/** "80", "80 kg", "BW", "BW+5" → weight (added load for bodyweight) */
function parseWeight(text: string): { weight?: number; bodyweight: boolean } | undefined {
  const t = text.trim()
  const bw = t.match(/^(bw|bodyweight|body weight)\s*(?:\+\s*([\d.,]+)\s*(?:kg)?)?$/i)
  if (bw) return { bodyweight: true, weight: bw[2] ? parseNumber(bw[2]) : undefined }
  const n = parseNumber(t)
  if (Number.isNaN(n)) return undefined
  return { bodyweight: false, weight: n }
}

function headerColumns(cells: string[]): Column[] | undefined {
  const names = cells.map((c) => normaliseName(c))
  if (!names.includes('date') || !names.some((n) => n.startsWith('exercise'))) return undefined
  return names.map((n) => COLUMNS.find((c) => n.startsWith(c === 'notes' ? 'note' : c)) ?? ('' as Column))
}

export function parseLog(text: string): { rows: ImportRow[]; errors: ImportError[] } {
  const rows: ImportRow[] = []
  const errors: ImportError[] = []
  let columns: Column[] = [...COLUMNS]
  let prev: Partial<ImportRow> = {}

  text.split(/\r?\n/).forEach((raw, index) => {
    const line = index + 1
    if (raw.trim() === '') return
    const cells = splitLine(raw)
    const header = headerColumns(cells)
    if (header) {
      columns = header
      return
    }
    const cell = (c: Column) => {
      const i = columns.indexOf(c)
      return i >= 0 ? (cells[i] ?? '').trim() : ''
    }

    const dateText = cell('date')
    const date = dateText ? parseDate(dateText) : prev.date
    if (!date) return errors.push({ line, message: dateText ? `Can't read the date "${dateText}"` : 'Missing date' })

    const session = cell('session') || (date === prev.date ? (prev.session ?? '') : '')
    const exercise = cell('exercise') || (date === prev.date && session === prev.session ? (prev.exercise ?? '') : '')
    if (!exercise) return errors.push({ line, message: 'Missing exercise' })

    const sameExercise = date === prev.date && session === prev.session && exercise === prev.exercise
    const setText = cell('set')
    const setNo = setText ? Number(setText) : sameExercise ? (prev.setNo ?? 0) + 1 : 1
    if (!Number.isInteger(setNo) || setNo < 1) return errors.push({ line, message: `Can't read the set "${setText}"` })

    const weightText = cell('weight')
    const weight = weightText ? parseWeight(weightText) : { bodyweight: false }
    if (!weight) return errors.push({ line, message: `Can't read the weight "${weightText}"` })

    const repsText = cell('reps')
    const reps = repsText ? parseNumber(repsText) : undefined
    if (Number.isNaN(reps)) return errors.push({ line, message: `Can't read the reps "${repsText}"` })

    const row: ImportRow = { line, date, session, exercise, setNo, bodyweight: weight.bodyweight, ...(weight.weight !== undefined && { weight: weight.weight }) }
    if (reps !== undefined) row.reps = reps
    const note = cell('notes')
    if (note) row.note = note
    rows.push(row)
    prev = row
  })

  return { rows, errors }
}

export function slug(text: string): string {
  return normaliseName(text).replace(/ /g, '-') || 'session'
}

export interface ImportExercise {
  name: string
  /** All rows for this exercise had BW weights. */
  bodyweight: boolean
  sets: ImportRow[]
}

export interface ImportSession {
  id: string
  date: IsoDate
  name: string
  templateId?: string
  exercises: ImportExercise[]
}

/** "Upper A" or "UA" → the template with that name or code. */
export function matchTemplate(name: string, templates: SessionTemplate[]): SessionTemplate | undefined {
  const key = normaliseName(name)
  if (!key) return undefined
  return templates.find((t) => normaliseName(t.name) === key || normaliseName(t.code) === key)
}

export function groupSessions(rows: ImportRow[], templates: SessionTemplate[]): ImportSession[] {
  const sessions = new Map<string, ImportSession>()
  for (const row of rows) {
    const id = `imp-${row.date}-${slug(row.session)}`
    let session = sessions.get(id)
    if (!session) {
      session = {
        id,
        date: row.date,
        name: row.session || 'Gym',
        templateId: matchTemplate(row.session, templates)?.id,
        exercises: [],
      }
      sessions.set(id, session)
    }
    const key = normaliseName(row.exercise)
    let ex = session.exercises.find((e) => normaliseName(e.name) === key)
    if (!ex) {
      ex = { name: row.exercise, bodyweight: true, sets: [] }
      session.exercises.push(ex)
    }
    ex.sets.push(row)
    ex.bodyweight &&= row.bodyweight
  }
  return [...sessions.values()].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
}

/** Exercise names (deduplicated) that aren't in the catalogue yet. */
export function unknownExercises(sessions: ImportSession[], catalogue: Exercise[]): ImportExercise[] {
  const seen = new Map<string, ImportExercise>()
  for (const s of sessions)
    for (const e of s.exercises) {
      const key = normaliseName(e.name)
      if (findExercise(e.name, catalogue)) continue
      const known = seen.get(key)
      if (known) known.bodyweight &&= e.bodyweight
      else seen.set(key, { ...e })
    }
  return [...seen.values()]
}

export interface ImportRecords {
  sessions: Session[]
  exerciseLogs: ExerciseLog[]
  setLogs: SetLog[]
}

/**
 * Records to write. `resolve` maps a normalised exercise name to an exercise id.
 * Notes become carry-forward notes: in the old log they were instructions for next time.
 */
export function buildRecords(sessions: ImportSession[], resolve: (name: string) => string | undefined): ImportRecords {
  const out: ImportRecords = { sessions: [], exerciseLogs: [], setLogs: [] }
  for (const s of sessions) {
    const at = Date.parse(`${s.date}T12:00:00Z`)
    const session: Session = { id: s.id, date: s.date, slot: 'am', kind: 'gym', startedAt: at, finishedAt: at, origin: 'import' }
    if (s.templateId) session.templateId = s.templateId
    out.sessions.push(session)

    s.exercises.forEach((e, order) => {
      const exerciseId = resolve(normaliseName(e.name))
      if (!exerciseId) throw new Error(`No exercise chosen for "${e.name}"`)
      const logId = `${s.id}-${slug(e.name)}`
      out.exerciseLogs.push({ id: logId, sessionId: s.id, exerciseId, order, status: 'done' })
      for (const r of e.sets) {
        const set: SetLog = {
          id: `${logId}-${r.setNo}`,
          sessionId: s.id,
          exerciseLogId: logId,
          exerciseId,
          setNo: r.setNo,
          carryForward: !!r.note,
          source: 'manual',
        }
        if (r.weight !== undefined) set.weight = r.weight
        if (r.reps !== undefined) set.reps = r.reps
        if (r.note) set.note = r.note
        out.setLogs.push(set)
      }
    })
  }
  return out
}
