import { useLiveQuery } from 'dexie-react-hooks'
import { NumberInput, TextInput, TimeInput } from '../components/inputs'
import { db } from '../db/db'
import { patch, remove, saveMany } from '../db/repo'
import { addTemplateSwimSet } from '../db/swimLogging'
import type { SwimSection, TemplateSwimSet } from '../db/types'
import { formatSwimSet, isDetailedSection, SECTION_LABEL, SECTIONS, STROKES, totalDistance } from '../lib/swimPlan'
import { href } from '../routes'

/** Fill a swim template with sets by section (PLAN-2). Week-specific changes are made in the logger. */
export function SwimTemplateEditor({ templateId }: { templateId: string }) {
  const template = useLiveQuery(() => db.sessionTemplates.get(templateId), [templateId], null)
  const sets = useLiveQuery(() => db.templateSwimSets.where('templateId').equals(templateId).toArray(), [templateId])

  if (template === null || !sets) return <p className="muted">Loading…</p>
  if (!template) return <p className="banner">Template not found.</p>

  const inSection = (section: SwimSection) =>
    sets.filter((s) => s.section === section).sort((a, b) => a.order - b.order)

  async function move(list: TemplateSwimSet[], index: number, delta: number) {
    const a = list[index]
    const b = list[index + delta]
    if (!a || !b) return
    await saveMany('templateSwimSets', [
      { ...a, order: b.order },
      { ...b, order: a.order },
    ])
  }

  async function changeSection(set: TemplateSwimSet, section: SwimSection) {
    const order = Math.max(-1, ...inSection(section).map((s) => s.order)) + 1
    await patch('templateSwimSets', set.id, { section, order })
  }

  async function removeSet(set: TemplateSwimSet) {
    if (window.confirm(`Remove "${formatSwimSet(set)}" from ${template!.name}? Past logs are kept.`)) {
      await remove('templateSwimSets', [set.id])
    }
  }

  const set = (id: string, changes: Partial<TemplateSwimSet>) => patch('templateSwimSets', id, changes)

  return (
    <section className="swim-editor">
      <a className="link-button" href={href({ name: 'plan' })}>
        ‹ Plan
      </a>
      <h1 className="screen-title">{template.name}</h1>
      <p className="muted">
        {sets.length ? `≈ ${totalDistance(sets).toLocaleString('en-GB')} m. ` : ''}
        Changes apply to every week; change one week from its session.
      </p>
      {SECTIONS.map((section) => {
        const list = inSection(section)
        return (
          <section key={section} className="swim-editor__section" aria-labelledby={`sec-${section}`}>
            <div className="swim-editor__section-head">
              <h2 id={`sec-${section}`} className="section-title">
                {SECTION_LABEL[section]}
                {isDetailedSection(section) && <span className="muted"> · times logged</span>}
              </h2>
              <button className="small-button" onClick={() => addTemplateSwimSet(templateId, section)}>
                + Set
              </button>
            </div>
            {list.length === 0 && <p className="muted swim-editor__empty">No sets.</p>}
            <ol className="plain-list">
              {list.map((s, i) => (
                <li key={s.id} className={`card editor-row swim-editor__set swim-editor__set--${section}`}>
                  <div className="editor-row__head">
                    <span className="editor-row__no">{i + 1}</span>
                    <div className="editor-row__name">
                      <strong>{formatSwimSet(s)}</strong>
                      {s.description && <span className="muted">{s.description}</span>}
                    </div>
                    <div className="editor-row__actions">
                      <button className="small-button" aria-label="Move up" disabled={i === 0} onClick={() => move(list, i, -1)}>
                        ↑
                      </button>
                      <button
                        className="small-button"
                        aria-label="Move down"
                        disabled={i === list.length - 1}
                        onClick={() => move(list, i, 1)}
                      >
                        ↓
                      </button>
                      <button className="small-button" aria-label="Remove" onClick={() => removeSet(s)}>
                        ✕
                      </button>
                    </div>
                  </div>
                  <div className="field-grid swim-editor__grid">
                    <label className="field">
                      <span>Reps</span>
                      <NumberInput label="Reps" value={s.reps} onChange={(v) => v && set(s.id, { reps: v })} />
                    </label>
                    <label className="field">
                      <span>Distance (m)</span>
                      <NumberInput label="Distance in metres" value={s.distanceM} onChange={(v) => v && set(s.id, { distanceM: v })} />
                    </label>
                    <label className="field">
                      <span>Stroke</span>
                      <select className="input" value={s.stroke} onChange={(e) => set(s.id, { stroke: e.target.value })}>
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
                      <NumberInput label="Rest in seconds" value={s.restS} onChange={(v) => set(s.id, { restS: v })} />
                    </label>
                    <label className="field">
                      <span>Send-off</span>
                      <TimeInput label="Send-off" placeholder="e.g. 200" value={s.intervalS} onChange={(v) => set(s.id, { intervalS: v })} />
                    </label>
                    <label className="field">
                      <span>Section</span>
                      <select
                        className="input"
                        value={s.section}
                        onChange={(e) => changeSection(s, e.target.value as SwimSection)}
                      >
                        {SECTIONS.map((sec) => (
                          <option key={sec} value={sec}>
                            {SECTION_LABEL[sec]}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <label className="field">
                    <span>Description</span>
                    <TextInput
                      label="Description"
                      placeholder="e.g. 25 side kick / 25 swim, snorkel"
                      value={s.description}
                      onChange={(v) => set(s.id, { description: v ?? '' })}
                    />
                  </label>
                  <label className="field">
                    <span>Target</span>
                    <TextInput
                      label="Target"
                      placeholder="e.g. RPE 6–7, hold SC ±1"
                      value={s.target}
                      onChange={(v) => set(s.id, { target: v })}
                    />
                  </label>
                </li>
              ))}
            </ol>
          </section>
        )
      })}
    </section>
  )
}
