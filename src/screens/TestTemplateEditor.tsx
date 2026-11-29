import { useLiveQuery } from 'dexie-react-hooks'
import { EditableTitle } from '../components/EditableTitle'
import { Icon } from '../components/Icon'
import { NumberInput, TextInput } from '../components/inputs'
import { db } from '../db/db'
import { patch, remove } from '../db/repo'
import { addTemplateTest, moveTemplateTest, resultCount } from '../db/templates'
import type { TemplateTest, TestKind } from '../db/types'
import { confirmAction } from '../lib/confirm'
import { STROKES } from '../lib/swimPlan'
import {
  formatLengths,
  listOrUndefined,
  parseLabels,
  parseLengths,
  parseNumberList,
  sortTests,
} from '../lib/testBattery'
import { href } from '../routes'
import { ArchiveTemplate } from './ArchiveTemplate'

const KIND_LABEL: Record<TestKind, string> = { swim: 'Swim', jump: 'Jump', lift: 'Lift' }
const KINDS = Object.keys(KIND_LABEL) as TestKind[]

/**
 * The tests in a test session (PLAN-8): what is entered for each, in order. Test entry, the
 * checklist and the derived metrics follow these (TEST-5).
 */
export function TestTemplateEditor({ templateId }: { templateId: string }) {
  const template = useLiveQuery(() => db.sessionTemplates.get(templateId), [templateId], null)
  const rows = useLiveQuery(() => db.templateTests.where('templateId').equals(templateId).toArray(), [templateId])

  if (template === null || !rows) return <p className="muted">Loading…</p>
  if (!template) return <p className="banner">Template not found.</p>
  const tests = sortTests(rows)

  async function removeTest(test: TemplateTest) {
    const n = await resultCount(test)
    const kept = n ? ` Its ${n} stored result${n === 1 ? ' is' : 's are'} kept but no longer shown.` : ''
    if (await confirmAction(`Remove ${test.label} from ${template!.name}?${kept}`, { confirmLabel: 'Remove', danger: true })) {
      await remove('templateTests', [test.id])
    }
  }

  return (
    <section className="editor test-editor">
      <a className="back-link label" href={href({ name: 'plan' })}>
        <Icon name="chevronLeft" size={16} />
        Plan
      </a>
      <h1 className="visually-hidden">{template.name}</h1>
      <EditableTitle label="Session name" value={template.name} onChange={(name) => patch('sessionTemplates', templateId, { name })} />
      <p className="muted">
        {tests.length ? `${tests.length} test${tests.length === 1 ? '' : 's'}. ` : ''}
        What you enter on test day follows these. CSS needs a 400 and a 200 free; the breaststroke aerobic index a 200 and a 50 breast in the same week.
      </p>

      {tests.length === 0 && <p className="rest-card">No tests yet. Add the first one below.</p>}
      <ol className="plain-list editor__list">
        {tests.map((t, i) => (
          <TestRow
            key={t.id}
            test={t}
            index={i}
            last={i === tests.length - 1}
            onMove={(delta) => moveTemplateTest(templateId, t.id, delta)}
            onRemove={() => removeTest(t)}
          />
        ))}
      </ol>

      <section className="add-block" aria-labelledby="add-test-heading">
        <p className="add-block__head">
          <Icon name="plus" size={16} />
          <strong id="add-test-heading">Add a Test</strong>
          <span className="muted">Pick a kind, then fill it in</span>
        </p>
        <div className="add-block__types" role="group" aria-label="Test kind">
          {KINDS.map((k) => (
            <button key={k} className="small-button" onClick={() => addTemplateTest(templateId, k)}>
              {KIND_LABEL[k]}
            </button>
          ))}
        </div>
      </section>

      <ArchiveTemplate template={template} />
    </section>
  )
}

interface RowProps {
  test: TemplateTest
  index: number
  last: boolean
  onMove: (delta: number) => void
  onRemove: () => void
}

function TestRow({ test: t, index, last, onMove, onRemove }: RowProps) {
  const set = (changes: Partial<TemplateTest>) => patch('templateTests', t.id, changes)
  const flag = (field: 'breakout' | 'pullout' | 'stops' | 'frames' | 'bodyweight', label: string) => (
    <label className="check">
      <input type="checkbox" checked={!!t[field]} onChange={(e) => set({ [field]: e.target.checked || undefined })} />
      {label}
    </label>
  )

  return (
    <li className="card editor-row">
      <div className="editor-row__head">
        <span className="editor-row__no">{index + 1}</span>
        <span className="label test-editor__kind">{KIND_LABEL[t.kind]}</span>
        <div className="editor-row__name">
          <TextInput label="Test name" value={t.label} onChange={(v) => v?.trim() && set({ label: v.trim() })} />
        </div>
        <div className="editor-row__actions">
          <button className="icon-button" aria-label="Move up" disabled={index === 0} onClick={() => onMove(-1)}>
            <Icon name="arrowUp" size={16} />
          </button>
          <button className="icon-button" aria-label="Move down" disabled={last} onClick={() => onMove(1)}>
            <Icon name="arrowDown" size={16} />
          </button>
          <button className="icon-button" aria-label="Remove" onClick={onRemove}>
            <Icon name="x" size={16} />
          </button>
        </div>
      </div>

      <div className="field-grid test-editor__grid">
        <label className="field">
          <span>Attempts</span>
          <NumberInput label="Attempts" value={t.attempts} onChange={(v) => v && v > 0 && set({ attempts: Math.min(v, 10) })} />
        </label>
        {t.kind === 'swim' && (
          <>
            <label className="field">
              <span>Distance (m)</span>
              <NumberInput label="Distance in metres" value={t.distanceM} onChange={(v) => set({ distanceM: v })} />
            </label>
            <label className="field">
              <span>Stroke</span>
              <select className="input" value={t.stroke ?? ''} onChange={(e) => set({ stroke: e.target.value || undefined })}>
                <option value="">–</option>
                {STROKES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
      </div>

      {t.kind === 'swim' && (
        <div className="field-grid test-editor__grid">
          <label className="field">
            <span>Splits at (m)</span>
            <TextInput
              label="Splits at metres"
              placeholder="e.g. 25, 50, 75"
              value={t.splits?.join(', ')}
              onChange={(v) => set({ splits: listOrUndefined(parseNumberList(v)) })}
            />
          </label>
          <label className="field">
            <span>Stroke counts on lengths</span>
            <TextInput
              label="Stroke counts on lengths"
              placeholder="e.g. 1, 2"
              value={formatLengths(t.strokes)}
              onChange={(v) => set({ strokes: listOrUndefined(parseLengths(v)) })}
            />
          </label>
          <label className="field">
            <span>Breaths on lengths</span>
            <TextInput
              label="Breaths on lengths"
              placeholder="e.g. 1, 2"
              value={formatLengths(t.breaths)}
              onChange={(v) => set({ breaths: listOrUndefined(parseLengths(v)) })}
            />
          </label>
          <label className="field">
            <span>UDK counts at</span>
            <TextInput
              label="UDK counts at"
              placeholder="e.g. push, turn"
              value={t.udk?.join(', ')}
              onChange={(v) => set({ udk: listOrUndefined(parseLabels(v)) })}
            />
          </label>
        </div>
      )}

      <div className="test-editor__flags">
        {t.kind === 'swim' && (
          <>
            {flag('breakout', 'Breakout Distance')}
            {flag('pullout', 'Pullout Check')}
            {flag('stops', 'Stops')}
          </>
        )}
        {t.kind === 'jump' && flag('frames', 'Frames @ fps Entry')}
        {t.kind === 'lift' && flag('bodyweight', 'Bodyweight (Added kg)')}
      </div>

      <label className="field">
        <span>Hint</span>
        <TextInput label="Hint" placeholder="e.g. Best of 3" value={t.hint} onChange={(v) => set({ hint: v })} />
      </label>
    </li>
  )
}
