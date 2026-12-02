// Small pieces of the app with example data, for the landing page. Drawn here, not live; hidden from
// screen readers, since the copy beside each says the same in words.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { Icon, type IconName } from '../Icon'
import { StatusMark } from '../StatusMark'
import { Wordmark } from '../Wordmark'

const WEEK: Array<{ day: string; items: Array<{ kind: 'swim' | 'gym'; label: string; time: string }> }> = [
  { day: 'Mon', items: [{ kind: 'swim', label: 'Club swim', time: '06:30' }, { kind: 'gym', label: 'Lower A', time: '18:00' }] },
  { day: 'Tue', items: [] },
  { day: 'Wed', items: [{ kind: 'swim', label: 'Masters', time: '19:00' }] },
  { day: 'Thu', items: [{ kind: 'gym', label: 'Upper A', time: '07:00' }] },
  { day: 'Fri', items: [{ kind: 'swim', label: 'Club swim', time: '06:30' }] },
]

/** Each session's place in the week, for the stagger as they drop in. */
const ORDER = new Map(WEEK.flatMap((d) => d.items).map((s, i) => [s, i]))

export function WeekExample({ wide }: { wide?: boolean }) {
  return (
    <div className={`excard${wide ? ' excard--wide' : ''}`} aria-hidden="true">
      <div className="excard__head">
        <span className="excard__title">This Week</span>
        <span className="expill expill--soft">Your days, your times</span>
      </div>
      <ul className="exrows exweek">
        {WEEK.map((d) => (
          <li key={d.day}>
            <b>{d.day}</b>
            <span className="exweek__items">
              {d.items.length === 0 && <span className="exweek__rest">Rest</span>}
              {d.items.map((s) => (
                <span key={s.label + s.time} className="exweek__item" style={{ '--k': `var(--${s.kind})`, '--i': ORDER.get(s) } as CSSProperties}>
                  {s.label}
                  <small>{s.time}</small>
                </span>
              ))}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

const REPS = ['1:18.4', '1:19.0', '1:18.7', '1:19.6', '1:20.1', '1:19.3', '', '']

export function SwimSetExample() {
  return (
    <div className="excard" aria-hidden="true">
      <div className="excard__head">
        <span className="excard__title">Main · 8 × 100 m free @ 1:40</span>
        <span className="expill expill--amber">Offline · saved</span>
      </div>
      <ol className="exreps">
        {REPS.map((t, i) => (
          <li key={i} className={t ? undefined : 'muted'}>
            <small>{i + 1}</small>
            {t || '–'}
          </li>
        ))}
      </ol>
      <span className="muted">Stroke count 34 → 36 · Set RPE 7 · Last week 1:19.8 average</span>
    </div>
  )
}

const FATIGUE: Array<{ title: string; status: 'amber' | 'red' | 'green'; label: string; signals: string[]; note: string }> = [
  {
    title: 'Gym · Thursday',
    status: 'amber',
    label: 'Gym example',
    signals: ['Jump height 6% below your last four sessions', 'Squat felt harder: same 100 kg, RIR 3 → 1'],
    note: 'Two signals today. Lower B can drop its accessories.',
  },
  {
    title: 'Pool · Wednesday',
    status: 'amber',
    label: 'Pool example',
    signals: ['Main set 1.4 s per 100 slower than last week', 'Stroke count up 2 across the main set'],
    note: 'Two signals in the water. Keep the kick sets easy.',
  },
  {
    title: 'Week 6 · Sunday',
    status: 'red',
    label: 'Red week example',
    signals: ['Signals on 4 of the last 7 days', 'Readiness 2 / 5 three mornings running'],
    note: 'Bring the deload forward a week?',
  },
  {
    title: 'Monday',
    status: 'green',
    label: 'Green day example',
    signals: ['Jumps within 2% of your last four sessions', 'Load this week in line with your 4-week average'],
    note: 'No signals. Train as planned.',
  },
]

/** Fatigue examples, one at a time: its dots pick which (nothing changes while you read). */
export function FatigueExamples({ wide }: { wide?: boolean }) {
  const [at, setAt] = useState(0)
  return (
    <div className={`excard fatigue${wide ? ' excard--wide' : ''}`}>
      {FATIGUE.map((f, i) => (
        <div key={f.title} className={`fx${i === at ? ' is-on' : ''}`} aria-hidden={i !== at}>
          <div className="excard__head">
            <span className="excard__title">{f.title}</span>
            <span className={`expill expill--${f.status}`}>{f.status[0].toUpperCase() + f.status.slice(1)}</span>
          </div>
          <ul className="exrows">
            {f.signals.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
          <span className="muted">{f.note}</span>
        </div>
      ))}
      <div className="fx-dots" role="group" aria-label="Fatigue examples">
        {FATIGUE.map((f, i) => (
          <button key={f.title} type="button" aria-pressed={i === at} aria-label={f.label} onClick={() => setAt(i)} />
        ))}
      </div>
    </div>
  )
}

const REPLY = 'Yes. Saturday has no session, and Friday’s gym is upper body, so your legs will be fresh for the kick sets.'

/**
 * The coach's reply types itself out as the card comes into view, then the proposal appears. The full
 * reply sits underneath, hidden, holding the card's height so nothing below it moves.
 */
export function CoachExample() {
  const card = useRef<HTMLDivElement>(null)
  /** Characters typed so far, or null when the whole reply shows. */
  const [typed, setTyped] = useState<number | null>(null)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const el = card.current
    if (!el || !('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let delay = 0
    let timer = 0
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        window.clearTimeout(delay)
        window.clearInterval(timer)
        setTyped(0)
        setReady(false)
        delay = window.setTimeout(() => {
          timer = window.setInterval(() => {
            setTyped((n) => {
              const next = (n ?? 0) + 2
              if (next < REPLY.length) return next
              window.clearInterval(timer)
              setReady(true)
              return null
            })
          }, 26)
        }, 600)
      },
      { threshold: 0.5 },
    )
    io.observe(el)
    return () => {
      io.disconnect()
      window.clearTimeout(delay)
      window.clearInterval(timer)
    }
  }, [])
  return (
    <div className="excard" aria-hidden="true" ref={card}>
      <p className="exme">Missed Wednesday’s swim. Can I move it to Saturday?</p>
      <p className="exreply">
        <span className={`exreply__full${typed !== null ? ' is-hidden' : ''}`}>{REPLY}</span>
        {typed !== null && <span className="exreply__typed">{REPLY.slice(0, typed)}</span>}
      </p>
      <div className={`exproposal${typed !== null ? ' is-waiting' : ''}${ready ? ' is-ready' : ''}`}>
        <b>Masters · Wed 19:00 → Sat 10:00</b>
        <span className="exproposal__acts">
          <span>Accept</span>
          <span>Reject</span>
        </span>
      </div>
    </div>
  )
}

const SCORES = [
  { label: 'Sleep', value: 4 },
  { label: 'Soreness', value: 3 },
  { label: 'Stress', value: 4 },
  { label: 'Motivation', value: 5 },
]

const TABS: Array<{ label: string; icon: IconName }> = [
  { label: 'Calendar', icon: 'calendar' },
  { label: 'Plan', icon: 'list' },
  { label: 'Analytics', icon: 'chart' },
  { label: 'Coach', icon: 'chat' },
  { label: 'Settings', icon: 'sliders' },
]

/** The width the Today screen is drawn at, a phone's; it's scaled down to fit the frame it sits in. */
const DRAWN_WIDTH = 375

/**
 * The Today screen, drawn with the app's own cards for the landing page's phone: the water with the
 * logo and the day, the check-in, the day's two sessions, and the tab bar.
 */
export function TodayExample() {
  const root = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = root.current
    const frame = el?.parentElement
    if (!el || !frame) return
    const fit = () => el.style.setProperty('--k', String(frame.clientWidth / DRAWN_WIDTH))
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(frame)
    return () => ro.disconnect()
  }, [])
  return (
    <div className="extoday" aria-hidden="true" ref={root}>
      <div className="pool-head extoday__water">
        <div className="extoday__head">
          <div className="app-bar">
            <span className="app-name">
              <Wordmark />
            </span>
            <i className="sync-dot sync-dot--idle" />
          </div>
          <p className="extoday__day">Today · Wed</p>
        </div>
      </div>
      <div className="gutter" />
      <div className="extoday__deck">
        <div className="card day-status">
          <div className="card__head">
            <span className="card__title">Check-In</span>
            <span className="chip chip--ok">Fatigue Green</span>
          </div>
          <dl className="score-tiles">
            {SCORES.map((s) => (
              <div key={s.label}>
                <dt>{s.label}</dt>
                <dd>
                  {s.value}
                  <span> / 5</span>
                </dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="session-card session-card--gym">
          <div className="session-card__top">
            <span className="kind">
              <i className="kind__dot kind__dot--gym" />
              Gym · 08:00
            </span>
            <StatusMark status="done" />
          </div>
          <span className="session-card__name">Lower A</span>
          <p className="session-card__stat">
            <span className="display num">420</span>
            <span className="label">sRPE</span>
          </p>
        </div>
        <div className="session-card session-card--swim">
          <div className="session-card__top">
            <span className="kind">
              <i className="kind__dot kind__dot--swim" />
              Swim · 14:00
            </span>
            <StatusMark status="planned" />
          </div>
          <span className="session-card__name">Speed + Technique</span>
          <ul className="lines">
            <li>
              <b>Speed</b>
              <span className="lines__value">6 × 15 m free</span>
            </li>
            <li>
              <b>Technique</b>
              <span className="lines__value">4 × 50 m breast</span>
            </li>
          </ul>
          <div className="session-card__actions">
            <span className="button button--primary session-card__log">
              Log Session
              <Icon name="arrowRight" size={16} />
            </span>
          </div>
        </div>
      </div>
      <div className="extoday__tabs">
        {TABS.map((t, i) => (
          <span key={t.label} className={i === 0 ? 'is-on' : undefined}>
            <Icon name={t.icon} size={22} />
            {t.label}
          </span>
        ))}
      </div>
    </div>
  )
}
