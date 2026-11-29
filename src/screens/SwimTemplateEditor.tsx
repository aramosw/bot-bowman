import { useLiveQuery } from 'dexie-react-hooks'
import { confirmAction } from '../lib/confirm'
import { EditableTitle } from '../components/EditableTitle'
import { Icon } from '../components/Icon'
import { NumberInput, TextInput, TimeInput } from '../components/inputs'
import { db } from '../db/db'
import { patch, remove } from '../db/repo'
import { addTemplateBlock, moveTemplateBlock } from '../db/swimLogging'
import type { SwimBlockType, TemplateSwimSet } from '../db/types'
import { BLOCK_LABEL, BLOCK_TYPES, blockType, formatSwimSet, orderBlocks, STROKES, totalDistance } from '../lib/swimPlan'
import { href } from '../routes'
import { ArchiveTemplate } from './ArchiveTemplate'

/**
 * Fill a swim template with blocks (PLAN-2): any number, in any order, each with a type. Changes
 * apply to every week; one week's changes are made in the logger.
 */
export function SwimTemplateEditor({ templateId }: { templateId: string }) {
  const template = useLiveQuery(() => db.sessionTemplates.get(templateId), [templateId], null)
  const sets = useLiveQuery(() => db.templateSwimSets.where('templateId').equals(templateId).toArray(), [templateId])

  if (template === null || !sets) return <p className="muted">Loading…</p>
  if (!template) return <p className="banner">Template not found.</p>

  const blocks = orderBlocks(sets)
  const set = (id: string, changes: Partial<TemplateSwimSet>) => patch('templateSwimSets', id, changes)

  async function removeBlock(block: TemplateSwimSet) {
    const message = `Remove "${formatSwimSet(block)}" from ${template!.name}? Past logs are kept.`
    if (await confirmAction(message, { confirmLabel: 'Remove', danger: true })) {
      await remove('templateSwimSets', [block.id])
    }
  }

  return (
    <section className="editor swim-editor">
      <a className="back-link label" href={href({ name: 'plan' })}>
        <Icon name="chevronLeft" size={16} />
        Plan
      </a>
      <h1 className="visually-hidden">{template.name}</h1>
      <EditableTitle label="Session name" value={template.name} onChange={(name) => patch('sessionTemplates', templateId, { name })} />
      <p className="muted">
        {blocks.length ? `${blocks.length} exercise${blocks.length === 1 ? '' : 's'} · ≈ ${totalDistance(blocks).toLocaleString('en-GB')} m. ` : ''}
        Changes apply to every week; change one week from its session.
      </p>

      {blocks.length === 0 && <p className="rest-card">No exercises yet. Add the first one below.</p>}
      <ol className="plain-list editor__list">
        {blocks.map((b, i) => (
          <li key={b.id} className="card editor-row">
            <div className="editor-row__head">
              <span className="editor-row__no">{i + 1}</span>
              <label className="block-type">
                <span className="visually-hidden">Exercise Type</span>
                <select
                  className="block-type__select"
                  value={blockType(b.section)}
                  onChange={(e) => set(b.id, { section: e.target.value as SwimBlockType })}
                >
                  {BLOCK_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {BLOCK_LABEL[t]}
                    </option>
                  ))}
                </select>
              </label>
              <div className="editor-row__name">
                <strong>{formatSwimSet(b)}</strong>
                {b.description && <span className="muted">{b.description}</span>}
              </div>
              <div className="editor-row__actions">
                <button className="icon-button" aria-label="Move up" disabled={i === 0} onClick={() => moveTemplateBlock(templateId, b.id, -1)}>
                  <Icon name="arrowUp" size={16} />
                </button>
                <button
                  className="icon-button"
                  aria-label="Move down"
                  disabled={i === blocks.length - 1}
                  onClick={() => moveTemplateBlock(templateId, b.id, 1)}
                >
                  <Icon name="arrowDown" size={16} />
                </button>
                <button className="icon-button" aria-label="Remove" onClick={() => removeBlock(b)}>
                  <Icon name="x" size={16} />
                </button>
              </div>
            </div>
            <div className="field-grid swim-editor__grid">
              <label className="field">
                <span>Reps</span>
                <NumberInput label="Reps" value={b.reps} onChange={(v) => v && set(b.id, { reps: v })} />
              </label>
              <label className="field">
                <span>Distance (m)</span>
                <NumberInput label="Distance in metres" value={b.distanceM} onChange={(v) => v && set(b.id, { distanceM: v })} />
              </label>
              <label className="field">
                <span>Stroke</span>
                <select className="input" value={b.stroke} onChange={(e) => set(b.id, { stroke: e.target.value })}>
                  <option value="">–</option>
                  {STROKES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Rest (s)</span>
                <NumberInput label="Rest in seconds" value={b.restS} onChange={(v) => set(b.id, { restS: v })} />
              </label>
              <label className="field">
                <span>Send-off</span>
                <TimeInput label="Send-off" placeholder="e.g. 200" value={b.intervalS} onChange={(v) => set(b.id, { intervalS: v })} />
              </label>
            </div>
            <label className="field">
              <span>Description</span>
              <TextInput
                label="Description"
                placeholder="e.g. 25 side kick / 25 swim, snorkel"
                value={b.description}
                onChange={(v) => set(b.id, { description: v ?? '' })}
              />
            </label>
            <label className="field">
              <span>Target</span>
              <TextInput label="Target" placeholder="e.g. RPE 6–7, hold SC ±1" value={b.target} onChange={(v) => set(b.id, { target: v })} />
            </label>
          </li>
        ))}
      </ol>

      <AddBlock onAdd={(type) => addTemplateBlock(templateId, type)} />
      <ArchiveTemplate template={template} />
    </section>
  )
}

/** "Add an exercise": pick its type; reps, distance and the rest are filled in on the new one. */
function AddBlock({ onAdd, hint = 'Pick a type, then fill in the sets' }: { onAdd: (type: SwimBlockType) => void; hint?: string }) {
  return (
    <section className="add-block" aria-labelledby="add-block-heading">
      <p className="add-block__head">
        <Icon name="plus" size={16} />
        <strong id="add-block-heading">Add an Exercise</strong>
        <span className="muted">{hint}</span>
      </p>
      <div className="add-block__types" role="group" aria-label="Exercise type">
        {BLOCK_TYPES.map((t) => (
          <button key={t} className="small-button" onClick={() => onAdd(t)}>
            {BLOCK_LABEL[t]}
          </button>
        ))}
      </div>
    </section>
  )
}
