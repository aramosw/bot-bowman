import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { totalDistance } from '../lib/swimPlan'
import { href } from '../routes'

const GYM_ORDER = ['LA', 'UA', 'LB', 'UB']
const SWIM_ORDER = ['S1', 'S2', 'S3']

/** Lists the gym and swim templates; each opens in its template editor (PLAN-2). */
export function PlanScreen() {
  const templates = useLiveQuery(
    () => db.sessionTemplates.where('code').anyOf([...GYM_ORDER, ...SWIM_ORDER]).toArray(),
    [],
  )
  const items = useLiveQuery(() => db.templateExercises.toArray(), [])
  const exercises = useLiveQuery(() => db.exercises.toArray(), [])
  const swimSets = useLiveQuery(() => db.templateSwimSets.toArray(), [])
  if (!templates || !items || !exercises || !swimSets) return <p className="muted">Loading…</p>

  const names = Object.fromEntries(exercises.map((e) => [e.id, e.name]))
  const gym = templates.filter((t) => GYM_ORDER.includes(t.code)).sort((a, b) => GYM_ORDER.indexOf(a.code) - GYM_ORDER.indexOf(b.code))
  const swim = templates.filter((t) => SWIM_ORDER.includes(t.code)).sort((a, b) => SWIM_ORDER.indexOf(a.code) - SWIM_ORDER.indexOf(b.code))

  return (
    <section>
      <h1 className="screen-title">Plan</h1>
      <p className="muted">Changes apply to every week; change a single week from its session.</p>
      <h2 className="section-title">Gym</h2>
      <ul className="plain-list">
        {gym.map((t) => {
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
      <h2 className="section-title">Swim</h2>
      <ul className="plain-list">
        {swim.map((t) => {
          const list = swimSets.filter((s) => s.templateId === t.id)
          return (
            <li key={t.id}>
              <a className="card card--link card--swim" href={href({ name: 'template', templateId: t.id })}>
                <strong>{t.name}</strong>
                <span className="muted">
                  {list.length === 0
                    ? 'No sets yet'
                    : `${list.length} sets · ≈ ${totalDistance(list).toLocaleString('en-GB')} m`}
                </span>
              </a>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
