// Small pieces of the app with example data, for the landing page: what a week, a swim set, a
// fatigue check, the coach and offline sync look like. Drawn here, not live; aria-hidden, since the
// copy beside each says the same thing in words.

const WEEK: Array<{ day: string; items: Array<{ kind: 'swim' | 'gym'; label: string; time: string }> }> = [
  { day: 'Mon', items: [{ kind: 'swim', label: 'Club swim', time: '06:30' }, { kind: 'gym', label: 'Lower A', time: '18:00' }] },
  { day: 'Tue', items: [] },
  { day: 'Wed', items: [{ kind: 'swim', label: 'Masters', time: '19:00' }] },
  { day: 'Thu', items: [{ kind: 'gym', label: 'Upper A', time: '07:00' }] },
  { day: 'Fri', items: [{ kind: 'swim', label: 'Club swim', time: '06:30' }] },
  { day: 'Sat', items: [{ kind: 'gym', label: 'Full Body', time: '10:00' }] },
  { day: 'Sun', items: [] },
]

export function WeekExample() {
  return (
    <div className="vig vig--week" aria-hidden="true">
      <div className="vig__head">
        <span className="vig__title">This Week</span>
        <span className="vig__chip">Your days, your times</span>
      </div>
      <ul className="vig-week">
        {WEEK.map((d) => (
          <li key={d.day}>
            <span className="vig-week__day">{d.day}</span>
            <span className="vig-week__items">
              {d.items.length === 0 && <span className="vig-week__rest">Rest</span>}
              {d.items.map((s) => (
                <span key={s.label + s.time} className={`vig-week__item vig-week__item--${s.kind}`}>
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

const REPS = ['1:18.4', '1:19.0', '1:18.7', '1:19.6', '1:20.1', '1:19.3']

export function SwimSetExample() {
  return (
    <div className="vig" aria-hidden="true">
      <div className="vig__head">
        <span className="vig__title">Main · 8 × 100 m free</span>
        <span className="vig__meta">@ 1:40</span>
      </div>
      <div className="vig-seg">
        <span>As Planned</span>
        <span>Summary</span>
        <span className="vig-seg__on">Per Rep</span>
      </div>
      <ol className="vig-reps">
        {REPS.map((t, i) => (
          <li key={t} style={{ animationDelay: `${0.25 + i * 0.18}s` }}>
            <small>{i + 1}</small>
            {t}
          </li>
        ))}
        <li className="vig-reps__todo">
          <small>7</small>–
        </li>
        <li className="vig-reps__todo">
          <small>8</small>–
        </li>
      </ol>
      <p className="vig__foot">Stroke count 34 → 36 · Set RPE 7</p>
    </div>
  )
}

export function FatigueExample() {
  return (
    <div className="vig" aria-hidden="true">
      <div className="vig__head">
        <span className="vig__title">Fatigue · Thursday</span>
        <span className="vig__status vig__status--amber">Amber</span>
      </div>
      <ul className="vig-signals">
        <li>
          <span className="vig-signals__dot" />
          Jump height 6% below your last four sessions
        </li>
        <li>
          <span className="vig-signals__dot" />
          Stroke count up 2 across the main set
        </li>
      </ul>
      <p className="vig__foot">Two signals today. Lower B can drop its accessories.</p>
    </div>
  )
}

export function CoachExample() {
  return (
    <div className="vig vig--chat" aria-hidden="true">
      <p className="vig-chat__me">Missed Wednesday&apos;s swim. Can I move it to Saturday?</p>
      <p className="vig-chat__coach">
        Yes. Saturday has no session, and Friday&apos;s gym is upper body, so your legs will be fresh for the kick sets.
      </p>
      <div className="vig-proposal">
        <span className="vig-proposal__line">Masters · Wed 19:00 → Sat 10:00</span>
        <span className="vig-proposal__grade">Coaching consensus</span>
        <span className="vig-proposal__actions">
          <span className="vig-proposal__accept">Accept</span>
          <span>Reject</span>
        </span>
      </div>
    </div>
  )
}

export function OfflineExample() {
  return (
    <div className="vig vig--offline" aria-hidden="true">
      <div className="vig__head">
        <span className="vig__title">Swim 2 · Breaststroke</span>
        <span className="vig-sync">
          <span className="vig-sync__state vig-sync__state--off">Offline · 3 to sync</span>
          <span className="vig-sync__state vig-sync__state--on">Syncing…</span>
          <span className="vig-sync__state vig-sync__state--done">Synced</span>
        </span>
      </div>
      <ul className="vig-saved">
        <li>Warm-up · 400 m · as planned</li>
        <li>Main · 6 × 50 m breast · 0:41–0:43</li>
        <li>Session RPE 6 · 75 min</li>
      </ul>
      <p className="vig__foot">Saved on this phone first, then to your account.</p>
    </div>
  )
}
