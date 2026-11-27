import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { href } from '../routes'

const GYM_ORDER = ['LA', 'UA', 'LB', 'UB']

/** Lists the gym templates; each opens in the template editor (PLAN-2). */
export function PlanScreen() {
  const templates = useLiveQuery(() => db.sessionTemplates.where('code').anyOf(GYM_ORDER).toArray(), [])
  const items = useLiveQuery(() => db.templateExercises.toArray(), [])
  const exercises = useLiveQuery(() => db.exercises.toArray(), [])
  if (!templates || !items || !exercises) return <p className="muted">Loading…</p>

  const names = Object.fromEntries(exercises.map((e) => [e.id, e.name]))
  const sorted = [...templates].sort((a, b) => GYM_ORDER.indexOf(a.code) - GYM_ORDER.indexOf(b.code))

  return (
    <section>
      <h1 className="screen-title">Plan</h1>
      <p className="muted">Gym templates. Changes apply to every week; change a single week from its session.</p>
      <ul className="plain-list">
        {sorted.map((t) => {
          const list = items.filter((i) => i.templateId === t.id).sort((a, b) => a.order - b.order)
          return (
            <li key={t.id}>
              <a className="card card--link" href={href({ name: 'template', templateId: t.id })}>
                <strong>{t.name}</strong>
                <span className="muted">
                  {list.length === 0 ? 'No exercises yet' : list.map((i) => names[i.exerciseId] ?? '?').join(' · ')}
                </span>
              </a>
            </li>
          )
        })}
      </ul>
      <p className="muted">Swim sets come with the swim logger (slice 3).</p>
    </section>
  )
}
