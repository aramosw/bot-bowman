import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from '../db/db'
import { writeImport } from '../db/importLog'
import type { Exercise, ExerciseUnit } from '../db/types'
import { dayShort, formatDayMonth } from '../lib/dates'
import { findExercise, newId, normaliseName, sortByName } from '../lib/exercises'
import { buildRecords, groupSessions, parseLog, unknownExercises, type ImportRow } from '../lib/importLog'
import { UNIT_LABEL } from '../lib/units'
import { href } from '../routes'

const EXAMPLE = `Date, Session, Exercise, Set, Weight (kg), Reps, Notes
25/11/2026, Upper A, Seated row, 1, 59, 8,
25/11/2026, Upper A, Seated row, 2, 59, 8,
25/11/2026, Upper A, Seated row, 3, 59, 7, Try heavier
25/11/2026, Upper A, Pull-up, 1, BW, 10,`

const UNITS: ExerciseUnit[] = ['kg', 'bw', 'cm', 's']

function formatRow(r: ImportRow): string {
  const load = r.bodyweight ? `BW${r.weight ? `+${r.weight}` : ''}` : (r.weight ?? '–')
  return `${load}×${r.reps ?? '–'}`
}

/** GYM-7: type or paste the old log, check the preview, import. */
export function ImportScreen() {
  const [text, setText] = useState('')
  const [choices, setChoices] = useState<Record<string, string>>({})
  const [result, setResult] = useState<string>()
  const [error, setError] = useState<string>()
  const catalogue = useLiveQuery(() => db.exercises.toArray(), [])
  const templates = useLiveQuery(() => db.sessionTemplates.toArray(), [])

  const { rows, errors } = parseLog(text)
  const sessions = templates ? groupSessions(rows, templates) : []
  const existing = useLiveQuery(
    () => db.sessions.where('id').anyOf(sessions.map((s) => s.id)).primaryKeys(),
    [sessions.map((s) => s.id).join('|')],
  )
  if (!catalogue || !templates) return <p className="muted">Loading…</p>

  const unknown = unknownExercises(sessions, catalogue)
  const choiceFor = (name: string, bodyweight: boolean) =>
    choices[normaliseName(name)] ?? `new:${bodyweight ? 'bw' : 'kg'}`
  const templateName = (id?: string) => templates.find((t) => t.id === id)?.name

  async function runImport() {
    setError(undefined)
    const created: Exercise[] = []
    const chosen = new Map<string, string>()
    for (const u of unknown) {
      const key = normaliseName(u.name)
      const choice = choiceFor(u.name, u.bodyweight)
      if (choice.startsWith('new:')) {
        const exercise: Exercise = { id: newId('ex'), name: u.name.trim(), unit: choice.slice(4) as ExerciseUnit }
        created.push(exercise)
        chosen.set(key, exercise.id)
      } else chosen.set(key, choice)
    }
    const resolve = (name: string) => findExercise(name, catalogue!)?.id ?? chosen.get(name)
    try {
      const records = buildRecords(sessions, resolve)
      await writeImport(records, created)
      setResult(
        `Imported ${records.sessions.length} session${records.sessions.length === 1 ? '' : 's'} and ${records.setLogs.length} sets` +
          (created.length ? `, with ${created.length} new exercise${created.length === 1 ? '' : 's'}.` : '.'),
      )
      setText('')
      setChoices({})
    } catch (e) {
      setError(String(e))
    }
  }

  return (
    <section className="import">
      <h1 className="screen-title">Import old gym log</h1>
      <p className="muted">
        One set per line: <code>Date, Session, Exercise, Set, Weight (kg), Reps, Notes</code>. Commas or tabs
        (pasting from a spreadsheet works). Blank date, session or exercise repeats the line above; a blank set
        counts up. Weight can be <code>BW</code> or <code>BW+5</code>. Notes become “next time” notes.
      </p>
      <textarea
        className="input"
        aria-label="Gym log rows"
        rows={10}
        placeholder={EXAMPLE}
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          setResult(undefined)
        }}
      />
      {result && <p className="banner">{result}</p>}
      {error && <p className="banner banner--error">{error}</p>}

      {errors.length > 0 && (
        <ul className="import__errors">
          {errors.map((e) => (
            <li key={e.line}>
              Line {e.line}: {e.message}
            </li>
          ))}
        </ul>
      )}

      {unknown.length > 0 && (
        <div className="card import__unknown">
          <h2 className="finish__title">New exercise names</h2>
          {unknown.map((u) => (
            <label key={u.name} className="field">
              <span>{u.name}</span>
              <select
                className="input"
                value={choiceFor(u.name, u.bodyweight)}
                onChange={(e) => setChoices({ ...choices, [normaliseName(u.name)]: e.target.value })}
              >
                <optgroup label="Create new">
                  {UNITS.map((unit) => (
                    <option key={unit} value={`new:${unit}`}>
                      New: {UNIT_LABEL[unit]}
                    </option>
                  ))}
                </optgroup>
                {catalogue.length > 0 && (
                  <optgroup label="Same as existing">
                    {sortByName(catalogue).map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </label>
          ))}
        </div>
      )}

      {sessions.length > 0 && (
        <>
          <h2 className="section-title">Preview</h2>
          <ul className="plain-list">
            {sessions.map((s) => (
              <li key={s.id} className="card">
                <strong>
                  {dayShort(s.date)} {formatDayMonth(s.date)} · {s.name}
                </strong>
                <span className="muted">
                  {' '}
                  {templateName(s.templateId) ? `→ ${templateName(s.templateId)}` : '→ no template'}
                  {existing?.includes(s.id) && ' · replaces the earlier import'}
                </span>
                <ul className="import__exercises">
                  {s.exercises.map((e) => (
                    <li key={e.name}>
                      {e.name}: {e.sets.map(formatRow).join(' · ')}
                      {e.sets.some((r) => r.note) && (
                        <span className="muted"> · ↻ {e.sets.filter((r) => r.note).map((r) => r.note).join('; ')}</span>
                      )}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
          <div className="button-row">
            <button className="button button--primary" onClick={runImport}>
              Import {sessions.length} session{sessions.length === 1 ? '' : 's'}
            </button>
          </div>
        </>
      )}
      <p className="muted">
        Imported sessions show up as “last time” in the logger.{' '}
        <a className="link-button" href={href({ name: 'home' })}>
          Back to the week
        </a>
      </p>
    </section>
  )
}
