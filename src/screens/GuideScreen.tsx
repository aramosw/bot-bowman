import type { MouseEvent, ReactNode } from 'react'
import type { AuthState } from '../hooks/useAuth'
import { href } from '../routes'

interface Section {
  id: string
  title: string
  body: ReactNode
}

const WORKFLOW: Array<{ when: string; what: ReactNode }> = [
  { when: 'Before a block', what: 'Set up your sessions and a block: its weeks, which are training, deload or test weeks, and which session goes on which day.' },
  { when: 'Each morning', what: 'A ten-second readiness check: sleep, soreness, stress and motivation, 1 to 5.' },
  { when: 'After each session', what: 'Log it while it’s fresh, then finish with how hard it felt and how long it took.' },
  { when: 'Test weeks', what: 'Work through the test week’s checklist and enter your results. The derived numbers appear as you type.' },
  { when: 'Through the week', what: 'Glance at the fatigue status. One signal is a note; two on the same day turn it amber.' },
  { when: 'With the coach', what: 'Ask for a debrief after a session, and accept or reject each change it proposes.' },
]

const SECTIONS: Section[] = [
  {
    id: 'calendar',
    title: 'Calendar',
    body: (
      <>
        <p>
          The home screen. Switch between <strong>Day</strong>, <strong>Week</strong> and <strong>Month</strong>; use ‹ ›
          to move and <strong>Today</strong> to come back. The header shows the block, the week number and its type.
        </p>
        <ul>
          <li>Each session card shows its template, the key lines of what&apos;s planned, its status and a Log button.</li>
          <li>Statuses: planned, done, partial, skipped and moved. A session can move to another day in its week before you start it.</li>
          <li>On a laptop the week view has a side column with readiness, fatigue and load.</li>
          <li>In the month view, test and deload weeks are tinted; tap a day to open it.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'plan',
    title: 'Plan',
    body: (
      <>
        <p>Where your training is defined. Changes here fill the calendar.</p>
        <ul>
          <li>
            <strong>Blocks</strong>: a start Monday, a number of weeks and a type for each week. Each block has a layout
            per week type (which session on which day, AM or PM) and its AM and PM times.
          </li>
          <li>
            <strong>Gym sessions</strong>: exercises with sets, rep range, reps in reserve and load.
          </li>
          <li>
            <strong>Swim sessions</strong>: exercises in order (warm-up, technique, speed, aerobic, kick, pull and so on),
            each reps × distance with stroke, rest or send-off and a target.
          </li>
          <li>
            <strong>Test sessions</strong>: the tests to run on test weeks.
          </li>
          <li>Archive a session you no longer use; its history stays.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'gym',
    title: 'Gym Logger',
    body: (
      <ul>
        <li>Opens with each exercise&apos;s target and what you did last time.</li>
        <li>Enter each set&apos;s weight, reps and reps in reserve, or repeat the plan or the last set in one tap.</li>
        <li>Skip or substitute an exercise, or add one that wasn&apos;t planned.</li>
        <li>Jumps can be entered as a height, or as video frames and frame rate.</li>
        <li>A note marked for next time shows up the next time you do that exercise.</li>
        <li>Finish with session RPE (1–10) and duration: together they give the session&apos;s load.</li>
      </ul>
    ),
  },
  {
    id: 'swim',
    title: 'Swim Logger',
    body: (
      <ul>
        <li>Big buttons for wet hands. Each exercise can be logged <strong>As Planned</strong> in one tap.</li>
        <li>
          Or log it as a <strong>Summary</strong> (first, last, range, stroke counts) or <strong>Per Rep</strong> (time
          and stroke count for each).
        </li>
        <li>Mark where a time came from: the pace clock (to the second) or video (to the hundredth).</li>
        <li>Change this week only, without touching the plan, or add an exercise on the day.</li>
      </ul>
    ),
  },
  {
    id: 'readiness',
    title: 'Readiness',
    body: <p>Four sliders and an optional note. A low score is one of the fatigue signals, so it&apos;s worth doing daily.</p>,
  },
  {
    id: 'tests',
    title: 'Test Weeks',
    body: (
      <ul>
        <li>A checklist per test session: readiness done, conditions noted, results entered.</li>
        <li>Enter each test&apos;s result with where it came from. Derived numbers, such as critical swim speed, appear beside them.</li>
      </ul>
    ),
  },
  {
    id: 'fatigue',
    title: 'Fatigue and Niggles',
    body: (
      <>
        <p>
          Signals are read from what you log: a drop in jump height, slowing reps in a speed set, rising stroke counts,
          fewer reps at the same load, a jump in weekly load, and low readiness.
        </p>
        <ul>
          <li>One signal on a day is a note. Two or more turn the day amber. Signals on four of the last seven days turn it red.</li>
          <li>Record a niggle (where, and how bad) from the fatigue panel or when you finish a session; it counts towards amber while it lasts.</li>
          <li>The thresholds can be changed in Settings.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'coach',
    title: 'Coach',
    body: (
      <ul>
        <li>Ask for a debrief after a session: the coach asks a few questions, then proposes changes.</li>
        <li>Each proposal shows the change, the reason, how strong the evidence is and the data behind it. Accept or reject each line.</li>
        <li>Chat freely in a conversation; rename, delete or go back to an earlier message.</li>
        <li>The coach needs an account with coach access.</li>
      </ul>
    ),
  },
  {
    id: 'settings',
    title: 'Settings, Sync and Offline',
    body: (
      <ul>
        <li>Everything is saved on your device first, so logging works with no signal.</li>
        <li>Signed in, changes sync to your account within seconds when you&apos;re online, and to your other devices.</li>
        <li>Settings holds your account and sync status, the coach, fatigue thresholds and the exercise list.</li>
        <li>Add the app to your phone&apos;s home screen to open it like an app.</li>
      </ul>
    ),
  },
]

/** How to use each screen, and the weekly workflow (GUIDE-1). Open to everyone. */
export function GuideScreen({ auth }: { auth: AuthState }) {
  const inApp = auth.status === 'signed-in'
  return (
    <article className="guide">
      <header className="guide__head">
        <h1 className="screen-title">Guide</h1>
        <p className="guide__lede">How Set &amp; Split works: the weekly workflow, then each screen.</p>
      </header>

      <nav className="guide__toc" aria-label="Contents">
        <a href="#guide-workflow" onClick={jump('guide-workflow')}>
          The Weekly Workflow
        </a>
        {SECTIONS.map((s) => (
          <a key={s.id} href={`#guide-${s.id}`} onClick={jump(`guide-${s.id}`)}>
            {s.title}
          </a>
        ))}
      </nav>

      <section id="guide-workflow" className="guide__section">
        <h2 className="section-title">The Weekly Workflow</h2>
        <ol className="guide__workflow">
          {WORKFLOW.map((w) => (
            <li key={w.when}>
              <strong>{w.when}</strong>
              <span>{w.what}</span>
            </li>
          ))}
        </ol>
      </section>

      {SECTIONS.map((s) => (
        <section key={s.id} id={`guide-${s.id}`} className="guide__section">
          <h2 className="section-title">{s.title}</h2>
          {s.body}
        </section>
      ))}

      {!inApp && auth.status !== 'unconfigured' && (
        <p className="guide__cta">
          <a className="button button--primary" href={href({ name: 'signUp' })}>
            Create Account
          </a>
        </p>
      )}
    </article>
  )
}

/** In-page links without touching the hash, which holds the route. */
function jump(id: string) {
  return (e: MouseEvent) => {
    e.preventDefault()
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
}
