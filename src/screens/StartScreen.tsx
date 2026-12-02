import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type ReactNode } from 'react'
import { Icon } from '../components/Icon'
import { StarterCard } from '../components/NoPlan'
import { WaterHeader } from '../components/pool/Water'
import { db } from '../db/db'
import type { AuthState } from '../hooks/useAuth'
import { href } from '../routes'
import { useSyncState } from '../sync/useSync'

const STEPS = ['Welcome', 'Your Plan', 'Next Steps'] as const

type Go = (step: number) => void

/** The step on the water: "Step N of 3", its title, and a bead a step on glass. Done steps can be revisited. */
function StartHeader({ step, reached, title, go }: { step: number; reached: number; title: string; go: Go }) {
  return (
    <WaterHeader className="start-head" eyebrow={`Step ${step + 1} of ${STEPS.length}`} title={title}>
      <div className="water-note">
        <ol className="start-steps" aria-label="Steps">
          {STEPS.map((name, i) => {
            const state = i === step ? 'now' : i <= reached ? 'done' : 'later'
            return (
              <li key={name}>
                <button
                  type="button"
                  className={`start-steps__bead start-steps__bead--${state}`}
                  aria-label={`Step ${i + 1}: ${name}${state === 'done' ? ', done' : ''}`}
                  aria-current={state === 'now' ? 'step' : undefined}
                  disabled={state === 'later'}
                  onClick={() => go(i)}
                >
                  {state === 'done' ? <Icon name="check" size={14} /> : i + 1}
                </button>
                <span className="start-steps__name">{name}</span>
              </li>
            )
          })}
        </ol>
      </div>
    </WaterHeader>
  )
}

/** Getting started after sign-up or Use Without an Account (ONB-1): welcome, a plan, next steps. */
export function StartScreen({ auth }: { auth: AuthState }) {
  const [step, setStep] = useState(0)
  const [reached, setReached] = useState(0)
  const signedIn = auth.status === 'signed-in'
  const go: Go = (to) => {
    setStep(to)
    setReached((r) => Math.max(r, to))
    window.scrollTo(0, 0)
  }
  const header = (title: string) => <StartHeader step={step} reached={reached} title={title} go={go} />

  return (
    <section className="start">
      {step === 0 && (
        <>
          {header(signedIn ? 'Welcome to Set & Split' : 'Let’s Set You Up')}
          <p className="start__lede">
            {signedIn
              ? 'Your account is ready. Two quick steps: a plan to train from, then what to do first.'
              : 'Your data stays on this device. Create an account later from Settings to back it up and sync it to your other devices.'}
          </p>
          <ul className="card start__points">
            <li>
              <b>Plan</b>
              <span>Your blocks of weeks and the gym, swim and test sessions in them.</span>
            </li>
            <li>
              <b>Log</b>
              <span>Each session as you finish it, even with no signal.</span>
            </li>
            <li>
              <b>Review</b>
              <span>The fatigue signals and your test results, and adjust.</span>
            </li>
          </ul>
          <div className="start__foot">
            <button className="button button--primary button--large" onClick={() => go(1)}>
              Continue
            </button>
          </div>
        </>
      )}

      {step === 1 && <PlanStep signedIn={signedIn} header={header} onDone={() => go(2)} />}

      {step === 2 && (
        <>
          {header('You’re Ready')}
          <p className="start__lede">A few things worth doing first.</p>
          <ol className="card start__points start__points--numbered">
            <li>
              <a href={href({ name: 'plan' })}>Fill In Your Sessions</a>
              <span>Add the exercises and swim sets to each session on the Plan tab.</span>
            </li>
            <li>
              <a href={href({ name: 'readiness' })}>Check In Each Morning</a>
              <span>Sleep, soreness and energy feed the fatigue signals.</span>
            </li>
            <li>
              <b>Add It to Your Home Screen</b>
              <span>In your phone&apos;s browser, Share → Add to Home Screen, so it opens like an app and works offline.</span>
            </li>
            <li>
              <a href={href({ name: 'guide' })}>Read the Guide</a>
              <span>What each screen does, and the weekly workflow.</span>
            </li>
          </ol>
          <div className="start__foot">
            <a className="button button--primary button--large" href={href({ name: 'home' })}>
              Go to Your Calendar
            </a>
          </div>
        </>
      )}
    </section>
  )
}

/** A plan to train from: the one already on the account, or blank / starter (PLAN-9). */
function PlanStep({
  signedIn,
  header,
  onDone,
}: {
  signedIn: boolean
  header: (title: string) => ReactNode
  onDone: () => void
}) {
  const sync = useSyncState()
  const hasPlan = useLiveQuery(async () => (await db.blocks.count()) > 0 || (await db.sessionTemplates.count()) > 0)
  // A signed-in account may already have a plan from another device: wait for the first sync.
  const waiting = signedIn && !sync.lastSyncedAt && (sync.phase === 'syncing' || sync.phase === 'off')

  if (hasPlan === undefined || waiting) {
    return (
      <>
        {header('Your Plan')}
        <p className="start__lede start__waiting" role="status">
          <span className="spinner" aria-hidden="true" /> Checking for a plan on your account…
        </p>
      </>
    )
  }

  if (hasPlan) {
    return (
      <>
        {header('Your Plan Is Here')}
        <p className="start__lede">
          {signedIn ? 'It came down from your account.' : 'This device already has a plan.'} You can change it any time on
          the Plan tab.
        </p>
        <div className="start__foot">
          <button className="button button--primary button--large" onClick={onDone}>
            Continue
          </button>
        </div>
      </>
    )
  }

  return (
    <>
      {header('Choose a Starting Point')}
      <p className="start__lede">
        A plan is your blocks of weeks and the sessions in them. Build your own, or load the starter plan and change it.
      </p>
      {(sync.phase === 'offline' || sync.phase === 'error') && (
        <p className="banner">Couldn&apos;t check your account for a plan. If you have one, it arrives when sync works.</p>
      )}
      <div className="no-plan__choices">
        <div className="card no-plan__choice">
          <h2 className="label">Start Blank</h2>
          <p className="muted">Add your sessions and tests, then a block with its weeks and layouts.</p>
          <div className="button-row">
            <button className="button button--primary" onClick={onDone}>
              Start Blank
            </button>
          </div>
        </div>
        <StarterCard onLoaded={onDone} />
      </div>
    </>
  )
}
