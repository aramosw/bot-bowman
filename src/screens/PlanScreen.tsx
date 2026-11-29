import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { addTemplate, sortTemplates } from '../db/templates'
import type { SessionKind, SessionTemplate } from '../db/types'
import { Icon, type IconName } from '../components/Icon'
import { totalDistance } from '../lib/swimPlan'
import { batteryLine, testsOf } from '../lib/testBattery'
import { href, navigate } from '../routes'

const SECTIONS: Array<{ kind: SessionKind; title: string; add: string; icon: IconName }> = [
  { kind: 'gym', title: 'Gym', add: 'Add Gym Session', icon: 'dumbbell' },
  { kind: 'swim', title: 'Swim', add: 'Add Swim Session', icon: 'waves' },
  { kind: 'test', title: 'Tests', add: 'Add Test Session', icon: 'stopwatch' },
]

/** The user's session templates by kind (PLAN-7); each opens in its editor (PLAN-2, PLAN-8). */
export function PlanScreen() {
  const templates = useLiveQuery(() => db.sessionTemplates.toArray(), [])
  const items = useLiveQuery(() => db.templateExercises.toArray(), [])
  const exercises = useLiveQuery(() => db.exercises.toArray(), [])
  const swimSets = useLiveQuery(() => db.templateSwimSets.toArray(), [])
  const tests = useLiveQuery(() => db.templateTests.toArray(), [])
  if (!templates || !items || !exercises || !swimSets || !tests) return <p className="muted">Loading…</p>

  const names = Object.fromEntries(exercises.map((e) => [e.id, e.name]))
  const sorted = sortTemplates(templates)
  const archived = sorted.filter((t) => t.archived)

  function summary(t: SessionTemplate): string {
    if (t.kind === 'swim') {
      const list = swimSets!.filter((s) => s.templateId === t.id)
      return list.length === 0
        ? 'No blocks yet'
        : `${list.length} block${list.length === 1 ? '' : 's'} · ≈ ${totalDistance(list).toLocaleString('en-GB')} m`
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
      <p className="muted">Open a session to rename it or change what&apos;s in it.</p>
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
