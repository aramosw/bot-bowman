import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Icon } from '../components/Icon'
import { StarterCard } from '../components/NoPlan'
import { db } from '../db/db'
import type { AuthState } from '../hooks/useAuth'
import { href } from '../routes'
import { useSyncState } from '../sync/useSync'

const STEPS = ['Welcome', 'Your Plan', 'Next Steps'] as const

/** Getting started after sign-up or Use Without an Account (ONB-1): welcome, a plan, next steps. */
export function StartScreen({ auth }: { auth: AuthState }) {
  const [step, setStep] = useState(0)
  const signedIn = auth.status === 'signed-in'

  return (
    <section className="start">
      <ol className="start__progress" aria-label="Steps">
        {STEPS.map((name, i) => (
          <li
            key={name}
            className={`start__dot${i === step ? ' start__dot--on' : ''}${i < step ? ' start__dot--done' : ''}`}
            aria-current={i === step ? 'step' : undefined}
          >
            <span className="start__dot-no num">{i < step ? <Icon name="check" size={14} /> : i + 1}</span>
            <span className="start__dot-name">{name}</span>
          </li>
        ))}
      </ol>

      {step === 0 && (
        <div className="start__step">
          <h1 className="start__title display">
            {signedIn ? 'Welcome to Set & Split.' : 'Welcome. Let’s set you up.'}
          </h1>
          <p className="start__lede">
            {signedIn
              ? 'Your account is ready. Two quick steps: a plan to train from, then what to do first.'
              : 'Your data stays on this device. Create an account later from Settings to back it up and sync it to your other devices.'}
          </p>
          <ul className="start__points">
            <li>
              <strong>Plan</strong> your blocks of weeks and the gym, swim and test sessions in them.
            </li>
            <li>
              <strong>Log</strong> each session as you finish it, even with no signal.
            </li>
            <li>
              <strong>Review</strong> the fatigue signals and your test results, and adjust.
            </li>
          </ul>
          <div className="button-row">
            <button className="button button--primary button--large" onClick={() => setStep(1)}>
              Continue
            </button>
          </div>
        </div>
      )}

      {step === 1 && <PlanStep signedIn={signedIn} onDone={() => setStep(2)} />}

      {step === 2 && (
        <div className="start__step">
          <h1 className="start__title display">You&apos;re ready.</h1>
          <p className="start__lede">A few things worth doing first:</p>
          <ol className="start__next">
            <li>
              <a href={href({ name: 'plan' })}>Fill in your sessions</a>: add the exercises and swim sets to each
              session on the Plan tab.
            </li>
            <li>
              <a href={href({ name: 'readiness' })}>Check in each morning</a>: sleep, soreness and energy feed the
              fatigue signals.
            </li>
            <li>
              <strong>Add it to your home screen</strong>: in your phone&apos;s browser, Share → Add to Home Screen, so it
              opens like an app and works offline.
            </li>
            <li>
              <a href={href({ name: 'guide' })}>Read the guide</a>: what each screen does, and the weekly workflow.
            </li>
          </ol>
          <div className="button-row">
            <a className="button button--primary button--large" href={href({ name: 'home' })}>
              Go to Your Calendar
            </a>
          </div>
        </div>
      )}
    </section>
  )
}

/** A plan to train from: the one already on the account, or blank / starter (PLAN-9). */
function PlanStep({ signedIn, onDone }: { signedIn: boolean; onDone: () => void }) {
  const sync = useSyncState()
  const hasPlan = useLiveQuery(async () => (await db.blocks.count()) > 0 || (await db.sessionTemplates.count()) > 0)
  // A signed-in account may already have a plan from another device: wait for the first sync.
  const waiting = signedIn && !sync.lastSyncedAt && (sync.phase === 'syncing' || sync.phase === 'off')

  if (hasPlan === undefined || waiting) {
    return (
      <div className="start__step">
        <h1 className="start__title display">Your plan</h1>
        <p className="start__lede start__waiting" role="status">
          <span className="spinner" aria-hidden="true" /> Checking for a plan on your account…
        </p>
      </div>
    )
  }

  if (hasPlan) {
    return (
      <div className="start__step">
        <h1 className="start__title display">Your plan is here.</h1>
        <p className="start__lede">
          {signedIn ? 'It came down from your account.' : 'This device already has a plan.'} You can change it any time on
          the Plan tab.
        </p>
        <div className="button-row">
          <button className="button button--primary button--large" onClick={onDone}>
            Continue
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="start__step start__step--wide">
      <h1 className="start__title display">Choose a starting point</h1>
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
    </div>
  )
}
