import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { confirmAction } from '../lib/confirm'
import { EditableTitle } from '../components/EditableTitle'
import { ExercisePicker } from '../components/ExercisePicker'
import { Icon } from '../components/Icon'
import { NumberInput, TextInput } from '../components/inputs'
import { db } from '../db/db'
import { patch, remove, save, saveMany } from '../db/repo'
import type { Exercise, TemplateExercise } from '../db/types'
import { newId } from '../lib/exercises'
import { formatRest, formatTarget } from '../lib/prescription'
import { UNIT_LABEL } from '../lib/units'
import { href } from '../routes'
import { ArchiveTemplate } from './ArchiveTemplate'
import { SwimTemplateEditor } from './SwimTemplateEditor'
import { TestTemplateEditor } from './TestTemplateEditor'

/** Fill a gym template with exercises and targets (PLAN-2); swim and test templates have their own editors. */
export function TemplateEditor({ templateId }: { templateId: string }) {
  const template = useLiveQuery(() => db.sessionTemplates.get(templateId), [templateId], null)
  const items = useLiveQuery(
    () => db.templateExercises.where('templateId').equals(templateId).sortBy('order'),
    [templateId],
  )
  const exercises = useLiveQuery(() => db.exercises.toArray(), [])
  const [adding, setAdding] = useState(false)

  if (template === null || !items || !exercises) return <p className="muted">Loading…</p>
  if (!template) return <p className="banner">Template not found.</p>
  if (template.kind === 'swim') return <SwimTemplateEditor templateId={templateId} />
  if (template.kind === 'test') return <TestTemplateEditor templateId={templateId} />

  const byId = Object.fromEntries(exercises.map((e) => [e.id, e]))

  async function add(exercise: Exercise) {
    const order = items!.length ? Math.max(...items!.map((i) => i.order)) + 1 : 0
    await save('templateExercises', {
      id: newId('te'),
      templateId,
      exerciseId: exercise.id,
      order,
      sets: 3,
      repMin: 8,
      repMax: 10,
    })
    setAdding(false)
  }

  async function move(index: number, delta: number) {
    const a = items![index]
    const b = items![index + delta]
    if (!a || !b) return
    await saveMany('templateExercises', [
      { ...a, order: b.order },
      { ...b, order: a.order },
    ])
  }

  async function removeItem(item: TemplateExercise) {
    const name = byId[item.exerciseId]?.name ?? 'this exercise'
    if (await confirmAction(`Remove ${name} from ${template!.name}? Past logs are kept.`, { confirmLabel: 'Remove', danger: true })) {
      await remove('templateExercises', [item.id])
    }
  }

  const set = (id: string, changes: Partial<TemplateExercise>) => patch('templateExercises', id, changes)

  return (
    <section className="editor">
      <a className="back-link label" href={href({ name: 'plan' })}>
        <Icon name="chevronLeft" size={16} />
        Plan
      </a>
      <h1 className="visually-hidden">{template.name}</h1>
      <EditableTitle label="Session name" value={template.name} onChange={(name) => patch('sessionTemplates', templateId, { name })} />
      <ol className="plain-list editor__list">
        {items.map((item, i) => {
          const ex = byId[item.exerciseId]
          const unit = ex?.unit ?? 'kg'
          const repLabel = unit === 's' ? 'Secs' : 'Reps'
          const rest = formatRest(item.restS)
          return (
            <li key={item.id} className="card editor-row">
              <div className="editor-row__head">
                <span className="editor-row__no">{i + 1}</span>
                <div className="editor-row__name">
                  <strong>{ex?.name ?? 'Unknown Exercise'}</strong>
                  <span className="muted">
                    {formatTarget(item, unit)}
                    {rest && ` · ${rest}`} · {UNIT_LABEL[unit]}
                  </span>
                </div>
                <div className="editor-row__actions">
                  <button className="icon-button" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>
                    <Icon name="arrowUp" size={16} />
                  </button>
                  <button className="icon-button" aria-label="Move down" disabled={i === items.length - 1} onClick={() => move(i, 1)}>
                    <Icon name="arrowDown" size={16} />
                  </button>
                  <button className="icon-button" aria-label="Remove" onClick={() => removeItem(item)}>
                    <Icon name="x" size={16} />
                  </button>
                </div>
              </div>
              <div className="field-grid">
                <label className="field">
                  <span>Sets</span>
                  <NumberInput label="Sets" value={item.sets} onChange={(v) => v && set(item.id, { sets: v })} />
                </label>
                <label className="field">
                  <span>{repLabel} min</span>
                  <NumberInput
                    label={`${repLabel} min`}
                    value={item.repMin}
                    onChange={(v) => v !== undefined && set(item.id, { repMin: v })}
                  />
                </label>
                <label className="field">
                  <span>{repLabel} max</span>
                  <NumberInput
                    label={`${repLabel} max`}
                    value={item.repMax}
                    onChange={(v) => v !== undefined && set(item.id, { repMax: v })}
                  />
                </label>
                <label className="field">
                  <span>RIR</span>
                  <NumberInput label="Target RIR" value={item.targetRir} onChange={(v) => set(item.id, { targetRir: v })} />
                </label>
                <label className="field">
                  <span>Rest (s)</span>
                  <NumberInput label="Rest in seconds" value={item.restS} onChange={(v) => set(item.id, { restS: v })} />
                </label>
              </div>
              <label className="field">
                <span>Notes</span>
                <TextInput label="Notes" value={item.notes} onChange={(v) => set(item.id, { notes: v })} />
              </label>
            </li>
          )
        })}
      </ol>
      {items.length === 0 && !adding && <p className="rest-card">No exercises yet. Add the first one below.</p>}
      {adding ? (
        <ExercisePicker title="Add exercise" exercises={exercises} onPick={add} onCancel={() => setAdding(false)} />
      ) : (
        <button className="button button--primary" onClick={() => setAdding(true)}>
          <Icon name="plus" size={16} />
          Add Exercise
        </button>
      )}
      <ArchiveTemplate template={template} />
    </section>
  )
}
