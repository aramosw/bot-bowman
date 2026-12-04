import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from '../db/db'
import { addTemplate, sortTemplates } from '../db/templates'
import type { SessionKind, SessionTemplate } from '../db/types'
import { Icon } from '../components/Icon'
import { WaterHeader } from '../components/pool/Water'
import { MetricsSection } from '../components/MetricsSection'
import { StarterCard } from '../components/NoPlan'
import { sortBlocks, weeksOf } from '../lib/blocks'
import { weekEnd } from '../lib/calendar'
import { appToday } from '../lib/clock'
import { formatRange } from '../lib/dates'
import { totalDistance } from '../lib/swimPlan'
import { batteryLine, testsOf } from '../lib/testBattery'
import { href, navigate } from '../routes'

const SECTIONS: Array<{ kind: SessionKind; title: string; add: string }> = [
  { kind: 'gym', title: 'Gym', add: 'Add Gym' },
  { kind: 'swim', title: 'Swim', add: 'Add Swim' },
  { kind: 'test', title: 'Tests', add: 'Add Test' },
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
  const [showArchived, setShowArchived] = useState(false)
  const ready = templates && items && exercises && swimSets && tests && blocks && weeks

  const header = <WaterHeader title="Plan" lede="Your blocks and sessions. Open one to change it." />
  if (!ready) {
    return (
      <>
        {header}
        <p className="muted">Loading…</p>
      </>
    )
  }

  const today = appToday()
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

  const row = (t: SessionTemplate) => (
    <li key={t.id}>
      <a className="plan-row" href={href({ name: 'template', templateId: t.id })}>
        <span className="plan-row__text">
          <b>{t.name}</b>
          <span>{summary(t)}</span>
        </span>
        <Icon name="chevronRight" size={18} />
      </a>
    </li>
  )

  return (
    <>
      {header}
      <section className="plan">
        {blocks.length === 0 && templates.length === 0 && (
          <div className="plan__starter">
            <StarterCard />
          </div>
        )}
        <section className="plan__section" aria-label="Blocks">
          <h2 className="section-title">Blocks</h2>
          {blocks.length === 0 && <p className="muted plan__empty">No blocks yet. A block is a run of weeks with their sessions.</p>}
          <ul className="plain-list plan__blocks">
            {sortBlocks(blocks).map((b) => {
              const list = weeksOf(weeks, b.id)
              const now = list.find((w) => w.startDate <= today && weekEnd(w) >= today)
              const special = list.filter((w) => w.type !== 'normal').map((w) => `${w.type === 'test' ? 'Test' : 'Deload'} in Week ${w.weekNo}`)
              return (
                <li key={b.id}>
                  <a className="card plan-block" href={href({ name: 'block', blockId: b.id })}>
                    <div className="card__head">
                      <span className="kind">
                        {formatRange(b.startDate, b.endDate)} · {list.length} week{list.length === 1 ? '' : 's'}
                      </span>
                      {now ? (
                        <span className="chip chip--warn">Week {now.weekNo} Now</span>
                      ) : b.endDate < today ? (
                        <span className="chip">Done</span>
                      ) : null}
                    </div>
                    <h3 className="card__title">{b.name}</h3>
                    {list.length > 0 && (
                      <span className="block-rope plan-block__rope" aria-hidden="true">
                        {list.map((w) => (
                          <span key={w.id} className="block-rope__week">
                            <i
                              className={[
                                'block-rope__bead',
                                `block-rope__bead--${w.type}`,
                                w === now && 'is-shown',
                                weekEnd(w) < today && 'is-past',
                              ]
                                .filter(Boolean)
                                .join(' ')}
                            >
                              {w === now ? w.weekNo : w.type === 'test' ? 'T' : w.type === 'deload' ? 'D' : ''}
                            </i>
                          </span>
                        ))}
                      </span>
                    )}
                    {special.length > 0 && <p className="plan-block__line">{special.join(' · ')}</p>}
                  </a>
                </li>
              )
            })}
          </ul>
          <button className="button plan__add" onClick={() => navigate({ name: 'block', blockId: 'new' })}>
            New Block
          </button>
        </section>

        <section className="plan__section" aria-label="Sessions">
          <h2 className="section-title">Sessions</h2>
          <div className="plan__groups">
            {SECTIONS.map(({ kind, title, add: addLabel }) => {
              const list = sorted.filter((t) => t.kind === kind && !t.archived)
              return (
                <section key={kind} className="plan-group" aria-label={title}>
                  <div className="plan-group__head">
                    <span className="kind">
                      <i className={`kind__dot kind__dot--${kind}`} aria-hidden="true" />
                      {title}
                    </span>
                    <button className="small-button" onClick={() => add(kind)}>
                      <Icon name="plus" size={14} />
                      {addLabel}
                    </button>
                  </div>
                  {list.length > 0 && <ul className="plain-list plan-list">{list.map(row)}</ul>}
                </section>
              )
            })}
          </div>
          {archived.length > 0 && (
            <>
              <button className="plan__archived-toggle" aria-expanded={showArchived} onClick={() => setShowArchived(!showArchived)}>
                Archived · {archived.length} session{archived.length === 1 ? '' : 's'}
                <Icon name="chevronDown" size={16} />
              </button>
              {showArchived && <ul className="plain-list plan-list plan-list--archived">{archived.map(row)}</ul>}
            </>
          )}
        </section>
        <MetricsSection templates={templates} tests={tests} />
      </section>
    </>
  )
}
