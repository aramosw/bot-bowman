import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { addTemplate, sortTemplates } from '../db/templates'
import type { SessionKind, SessionTemplate } from '../db/types'
import { Icon, type IconName } from '../components/Icon'
import { StarterCard } from '../components/NoPlan'
import { sortBlocks, weeksOf } from '../lib/blocks'
import { formatRange } from '../lib/dates'
import { totalDistance } from '../lib/swimPlan'
import { batteryLine, testsOf } from '../lib/testBattery'
import { href, navigate } from '../routes'

const SECTIONS: Array<{ kind: SessionKind; title: string; add: string; icon: IconName }> = [
  { kind: 'gym', title: 'Gym', add: 'Add Gym Session', icon: 'dumbbell' },
  { kind: 'swim', title: 'Swim', add: 'Add Swim Session', icon: 'waves' },
  { kind: 'test', title: 'Tests', add: 'Add Test Session', icon: 'stopwatch' },
]

/** The user's blocks (PLAN-4) and session templates by kind (PLAN-7); each opens in its editor. */
export function PlanScreen() {
  const templates = useLiveQuery(() => db.sessionTemplates.toArray(), [])
  const items = useLiveQuery(() => db.templateExercises.toArray(), [])
  const exercises = useLiveQuery(() => db.exercises.toArray(), [])
  const swimSets = useLiveQuery(() => db.templateSwimSets.toArray(), [])
  const tests = useLiveQuery(() => db.templateTests.toArray(), [])
  const blocks = useLiveQuery(() => db.blocks.toArray(), [])
  const weeks = useLiveQuery(() => db.weekPlans.toArray(), [])
  if (!templates || !items || !exercises || !swimSets || !tests || !blocks || !weeks) return <p className="muted">Loading…</p>

  const names = Object.fromEntries(exercises.map((e) => [e.id, e.name]))
  const sorted = sortTemplates(templates)
  const archived = sorted.filter((t) => t.archived)

  function summary(t: SessionTemplate): string {
    if (t.kind === 'swim') {
      const list = swimSets!.filter((s) => s.templateId === t.id)
      return list.length === 0
        ? 'No exercises yet'
        : `${list.length} exercise${list.length === 1 ? '' : 's'} · ≈ ${totalDistance(list).toLocaleString('en-GB')} m`
    }
    if (t.kind === 'test') return batteryLine(testsOf(tests!, t.id)) || 'No tests yet'
    const list = items!.filter((i) => i.templateId === t.id).sort((a, b) => a.order - b.order)
    return list.length === 0 ? 'No exercises yet' : list.map((i) => names[i.exerciseId] ?? '?').join(' · ')
  }

  async function add(kind: SessionKind) {
    const templateId = await addTemplate(kind)
    navigate({ name: 'template', templateId })
  }

  const card = (t: SessionTemplate, icon: IconName) => (
    <li key={t.id}>
      <a className="card plan-card" href={href({ name: 'template', templateId: t.id })}>
        <span className={`kind-tile kind-tile--${t.kind}`}>
          <Icon name={icon} />
        </span>
        <span className="plan-card__text">
          <strong className="display">{t.name}</strong>
          <span className="muted">{summary(t)}</span>
        </span>
        <Icon name="chevronRight" size={18} />
      </a>
    </li>
  )

  return (
    <section className="plan">
      <h1 className="screen-title">Plan</h1>
      <p className="muted">Your blocks and sessions. Open one to change it.</p>
      {blocks.length === 0 && templates.length === 0 && (
        <div className="plan__starter">
          <StarterCard />
        </div>
      )}
      <section aria-label="Blocks">
        <h2 className="section-title">Blocks</h2>
        {blocks.length === 0 && <p className="muted">No blocks yet. A block is a run of weeks with their sessions.</p>}
        <ul className="plain-list plan__list">
          {sortBlocks(blocks).map((b) => {
            const list = weeksOf(weeks, b.id)
            const special = list.filter((w) => w.type !== 'normal').map((w) => `${w.type === 'test' ? 'Test' : 'Deload'} Week ${w.weekNo}`)
            return (
              <li key={b.id}>
                <a className="card plan-card" href={href({ name: 'block', blockId: b.id })}>
                  <span className="kind-tile kind-tile--block">
                    <Icon name="calendar" />
                  </span>
                  <span className="plan-card__text">
                    <strong className="display">{b.name}</strong>
                    <span className="muted">
                      {formatRange(b.startDate, b.endDate)} · {list.length} week{list.length === 1 ? '' : 's'}
                      {special.length ? ` · ${special.join(', ')}` : ''}
                    </span>
                  </span>
                  <Icon name="chevronRight" size={18} />
                </a>
              </li>
            )
          })}
        </ul>
        <button className="button plan__add" onClick={() => navigate({ name: 'block', blockId: 'new' })}>
          <Icon name="plus" size={16} />
          Add Block
        </button>
      </section>
      {SECTIONS.map(({ kind, title, add: addLabel, icon }) => (
        <section key={kind} aria-label={title}>
          <h2 className="section-title">{title}</h2>
          <ul className="plain-list plan__list">
            {sorted.filter((t) => t.kind === kind && !t.archived).map((t) => card(t, icon))}
          </ul>
          <button className="button plan__add" onClick={() => add(kind)}>
            <Icon name="plus" size={16} />
            {addLabel}
          </button>
        </section>
      ))}
      {archived.length > 0 && (
        <section aria-label="Archived">
          <h2 className="section-title">Archived</h2>
          <ul className="plain-list plan__list plan__list--archived">
            {archived.map((t) => card(t, SECTIONS.find((s) => s.kind === t.kind)?.icon ?? 'pulse'))}
          </ul>
        </section>
      )}
    </section>
  )
}
