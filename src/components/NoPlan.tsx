import { useState } from 'react'
import { loadStarter } from '../db/starter'
import { appToday } from '../lib/clock'
import { upcomingMonday } from '../lib/blocks'
import { formatDayMonth, mondayOf } from '../lib/dates'
import { href, navigate } from '../routes'

/** A device with no plan (SPEC D15, PLAN-9): start from a blank sheet, or load the starter plan on a chosen Monday. */
export function NoPlan() {
  return (
    <section className="no-plan">
      <h1 className="screen-title">No Plan Yet</h1>
      <p className="muted">
        A plan is your blocks of weeks and the sessions in them. Build your own, or start from the starter plan and change it.
      </p>
      <div className="no-plan__choices">
        <div className="card no-plan__choice">
          <h2 className="label">Start Blank</h2>
          <p className="muted">Add your sessions and tests, then a block with its weeks and layouts.</p>
          <div className="button-row">
            <a className="button button--primary" href={href({ name: 'plan' })}>
              Start Blank
            </a>
          </div>
        </div>
        <StarterCard />
      </div>
      <p className="muted">
        Already have a plan on another device? <a href={href({ name: 'signIn' })}>Sign in</a> and it syncs here.
      </p>
    </section>
  )
}

/** The starter plan on a chosen Monday (PLAN-9). Opens that week, unless `onLoaded` takes over. */
export function StarterCard({ onLoaded }: { onLoaded?: () => void } = {}) {
  const [start, setStart] = useState(upcomingMonday(appToday()))
  const [busy, setBusy] = useState(false)
  const monday = mondayOf(start)

  async function load() {
    setBusy(true)
    try {
      await loadStarter(monday)
      if (onLoaded) onLoaded()
      else navigate({ name: 'calendar', view: 'week', date: monday })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="card no-plan__choice">
      <h2 className="label">Starter Plan</h2>
      <p className="muted">
        Gym, swim and test sessions (exercises and sets empty), a Week 0 test week, eight weeks with a deload in week 4 and
        a retest in week 8, AM 08:00 and PM 14:00.
      </p>
      <label className="field">
        <span>Starts {monday !== start ? `Monday ${formatDayMonth(monday)}` : '(a Monday)'}</span>
        <input className="input" type="date" value={start} onChange={(e) => e.target.value && setStart(e.target.value)} />
      </label>
      <div className="button-row">
        <button className="button" disabled={busy} onClick={load}>
          Load Starter Plan
        </button>
      </div>
    </div>
  )
}
