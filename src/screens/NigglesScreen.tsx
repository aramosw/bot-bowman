import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { confirmAction } from '../lib/confirm'
import { TextInput } from '../components/inputs'
import { db } from '../db/db'
import {
  deleteNiggle,
  flagNiggle,
  NIGGLE_AREAS,
  reopenNiggle,
  resolveNiggle,
  SEVERITY_LABEL,
  updateNiggle,
} from '../db/niggles'
import type { Niggle, NiggleSeverity } from '../db/types'
import { appToday } from '../lib/clock'
import { formatDayMonth, type IsoDate } from '../lib/dates'
import { niggleRule } from '../lib/fatigue'
import { useFatigueSettings } from '../db/settings'
import { href } from '../routes'
import { Icon } from '../components/Icon'

const SEVERITIES: NiggleSeverity[] = [1, 2, 3]

/** MOB-1: flag a niggle (area, severity 1–3, start / end). Open niggles show on the dashboard. */
export function NigglesScreen() {
  const today = appToday()
  const niggles = useLiveQuery(() => db.niggles.orderBy('startDate').reverse().toArray(), [])
  if (!niggles) return <p className="muted">Loading…</p>
  const open = niggles.filter((n) => !n.endDate || n.endDate >= today)
  const past = niggles.filter((n) => !open.includes(n))

  return (
    <section className="niggles">
      <a className="back-link label" href={href({ name: 'home' })}>
        <Icon name="chevronLeft" size={16} />
        This Week
      </a>
      <h1 className="screen-title">Niggles</h1>
      <NiggleForm today={today} />
      <h2 className="section-title">Open</h2>
      {open.length === 0 ? <p className="muted">No open niggles.</p> : <NiggleList niggles={open} today={today} />}
      {past.length > 0 && (
        <>
          <h2 className="section-title">Resolved</h2>
          <NiggleList niggles={past} today={today} />
        </>
      )}
    </section>
  )
}

function NiggleForm({ today }: { today: IsoDate }) {
  const [area, setArea] = useState('')
  const [other, setOther] = useState(false)
  const [severity, setSeverity] = useState<NiggleSeverity>(1)
  const [startDate, setStartDate] = useState(today)
  const [note, setNote] = useState<string | undefined>()
  const [saved, setSaved] = useState(false)

  async function submit() {
    if (!area.trim()) return
    await flagNiggle({ bodyArea: area, severity, startDate, note: note?.trim() || undefined })
    setArea('')
    setOther(false)
    setSeverity(1)
    setNote(undefined)
    setStartDate(today)
    setSaved(true)
  }

  function pick(next: string, isOther: boolean) {
    setOther(isOther)
    setArea(next)
    setSaved(false)
  }

  return (
    <div className="card niggle-form">
      <h2 className="label">Flag a Niggle</h2>
      <div className="field">
        <span>Area</span>
        <div className="chips" role="group" aria-label="Area">
          {NIGGLE_AREAS.map((a) => (
            <button
              key={a}
              className={`rpe__button${!other && area === a ? ' rpe__button--on' : ''}`}
              aria-pressed={!other && area === a}
              onClick={() => pick(!other && area === a ? '' : a, false)}
            >
              {a}
            </button>
          ))}
          <button
            className={`rpe__button${other ? ' rpe__button--on' : ''}`}
            aria-pressed={other}
            onClick={() => pick('', !other)}
          >
            Other
          </button>
        </div>
        {other && (
          <TextInput label="Other area" placeholder="e.g. left wrist" value={area} onChange={(v) => setArea(v ?? '')} />
        )}
      </div>
      <div className="field">
        <span>Severity</span>
        <div className="severity" role="radiogroup" aria-label="Severity">
          {SEVERITIES.map((s) => (
            <label key={s} className="check">
              <input type="radio" name="severity" checked={severity === s} onChange={() => setSeverity(s)} />
              {s} · {SEVERITY_LABEL[s]}
            </label>
          ))}
        </div>
      </div>
      <label className="field">
        <span>Since</span>
        <input
          className="input"
          type="date"
          value={startDate}
          onChange={(e) => e.target.value && setStartDate(e.target.value)}
        />
      </label>
      <label className="field">
        <span>Note</span>
        <TextInput label="Niggle note" value={note} placeholder="What it feels like, what sets it off" onChange={setNote} />
      </label>
      <div className="button-row">
        <button className="button button--primary" disabled={!area.trim()} onClick={submit}>
          Flag Niggle
        </button>
        {saved && <span className="muted">Saved</span>}
      </div>
    </div>
  )
}

function NiggleList({ niggles, today }: { niggles: Niggle[]; today: IsoDate }) {
  const settings = useFatigueSettings()
  return (
    <ul className="plain-list">
      {niggles.map((n) => {
        const rule = niggleRule(n.bodyArea, settings?.niggleAdvice)
        const isOpen = !n.endDate || n.endDate >= today
        return (
          <li key={n.id} className="card niggle-row">
            <div className="niggle-row__top">
              <strong>{n.bodyArea}</strong>
              <span className={`severity-tag severity-tag--${n.severity}`}>{n.severity}/3</span>
              <span className="muted">
                {formatDayMonth(n.startDate)}
                {n.endDate ? ` – ${formatDayMonth(n.endDate)}` : ' – now'}
              </span>
            </div>
            {n.note && <p className="niggle-row__note">{n.note}</p>}
            {isOpen && rule && <p className="muted">{rule} (suggested, not applied)</p>}
            <div className="niggle-row__actions">
              <select
                className="input"
                aria-label={`${n.bodyArea} severity`}
                value={n.severity}
                onChange={(e) => updateNiggle(n.id, { severity: Number(e.target.value) as NiggleSeverity })}
              >
                {SEVERITIES.map((s) => (
                  <option key={s} value={s}>
                    Severity {s}
                  </option>
                ))}
              </select>
              <label className="niggle-row__end">
                <span className="muted">Last Day</span>
                <input
                  className="input"
                  type="date"
                  aria-label={`${n.bodyArea} last day`}
                  value={n.endDate ?? ''}
                  min={n.startDate}
                  onChange={(e) => (e.target.value ? resolveNiggle(n.id, e.target.value) : reopenNiggle(n.id))}
                />
              </label>
              {!n.endDate ? (
                <button className="button" onClick={() => resolveNiggle(n.id, today)}>
                  Resolved Today
                </button>
              ) : (
                <button className="button" onClick={() => reopenNiggle(n.id)}>
                  Reopen
                </button>
              )}
              <button
                className="button"
                onClick={async () => {
                  if (await confirmAction(`Delete the ${n.bodyArea.toLowerCase()} niggle?`, { confirmLabel: 'Delete', danger: true })) {
                    await deleteNiggle(n.id)
                  }
                }}
              >
                Delete
              </button>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
