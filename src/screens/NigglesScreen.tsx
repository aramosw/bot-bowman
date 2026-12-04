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
import { dayLong, formatDayMonth, formatDayMonthLong, type IsoDate } from '../lib/dates'
import { niggleRule } from '../lib/fatigue'
import { useFatigueSettings } from '../db/settings'
import { href } from '../routes'
import { Icon } from '../components/Icon'
import { WaterHeader } from '../components/pool/Water'

const SEVERITIES: NiggleSeverity[] = [1, 2, 3]

/** The first word of the severity's label ("Mild"), for the keys. */
const SEVERITY_WORD = (s: NiggleSeverity) => SEVERITY_LABEL[s].split(':')[0]

/** MOB-1: flag a niggle (area, severity 1–3, start / end). Open niggles show on the dashboard. */
export function NigglesScreen() {
  const today = appToday()
  const niggles = useLiveQuery(() => db.niggles.orderBy('startDate').reverse().toArray(), [])
  const open = niggles?.filter((n) => !n.endDate || n.endDate >= today) ?? []
  const past = niggles?.filter((n) => !open.includes(n)) ?? []

  return (
    <>
      <WaterHeader
        back={{ href: href({ name: 'coach' }), label: 'Coach' }}
        title="Niggles"
        lede="Small aches worth watching. The coach plans round open ones; anything sharp or getting worse is one for a physio."
      />
      {!niggles ? (
        <p className="muted">Loading…</p>
      ) : (
        <section className="niggles">
          <h2 className="section-title">Open</h2>
          {open.length === 0 ? (
            <p className="muted niggles__empty">No open niggles.</p>
          ) : (
            <ul className="plain-list niggles__list">
              {open.map((n) => (
                <OpenNiggle key={n.id} niggle={n} today={today} />
              ))}
            </ul>
          )}
          <h2 className="section-title">Flag a Niggle</h2>
          <NiggleForm today={today} />
          {past.length > 0 && (
            <>
              <h2 className="section-title">Resolved</h2>
              <ul className="plain-list niggles__list">
                {past.map((n) => (
                  <PastNiggle key={n.id} niggle={n} />
                ))}
              </ul>
            </>
          )}
        </section>
      )}
    </>
  )
}

/** Three keys, warmer as they go: yellow, amber, red. */
function SeverityKeys({ value, onChange, label }: { value: NiggleSeverity; onChange: (s: NiggleSeverity) => void; label: string }) {
  return (
    <div className="sev-keys" role="radiogroup" aria-label={label}>
      {SEVERITIES.map((s) => (
        <button
          key={s}
          type="button"
          role="radio"
          aria-checked={value === s}
          title={SEVERITY_LABEL[s]}
          className={`sev-key sev-key--${s}${value >= s ? ' sev-key--on' : ''}`}
          onClick={() => onChange(s)}
        >
          <b>{s}</b> {SEVERITY_WORD(s)}
        </button>
      ))}
    </div>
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
      <div className="field">
        <span>Area</span>
        <div className="area-chips" role="group" aria-label="Area">
          {NIGGLE_AREAS.map((a) => (
            <button
              key={a}
              className={`area-chip${!other && area === a ? ' area-chip--on' : ''}`}
              aria-pressed={!other && area === a}
              onClick={() => pick(!other && area === a ? '' : a, false)}
            >
              {a}
            </button>
          ))}
          <button className={`area-chip${other ? ' area-chip--on' : ''}`} aria-pressed={other} onClick={() => pick('', !other)}>
            Other
          </button>
        </div>
        {other && <TextInput label="Other area" placeholder="e.g. left wrist" value={area} onChange={(v) => setArea(v ?? '')} />}
      </div>
      <div className="field">
        <span className="niggle-form__sev-head">
          Severity <b>{SEVERITY_LABEL[severity].split(': ')[1]}</b>
        </span>
        <SeverityKeys value={severity} onChange={setSeverity} label="Severity" />
      </div>
      <label className="field">
        <span>Since</span>
        <input className="input" type="date" value={startDate} onChange={(e) => e.target.value && setStartDate(e.target.value)} />
      </label>
      <label className="field">
        <span>Note</span>
        <TextInput multiline label="Niggle note" value={note} placeholder="What it feels like, what sets it off" onChange={setNote} />
      </label>
      <button className="button button--primary" disabled={!area.trim()} onClick={submit}>
        Flag It
      </button>
      {saved && <p className="muted niggle-form__saved">Saved. It shows under Open.</p>}
    </div>
  )
}

function OpenNiggle({ niggle: n, today }: { niggle: Niggle; today: IsoDate }) {
  const settings = useFatigueSettings()
  const rule = niggleRule(n.bodyArea, settings?.niggleAdvice)
  return (
    <li className="card niggle">
      <div className="card__head">
        <span className="niggle__name">
          <i className={`niggle__bead niggle__bead--${n.severity}`} aria-hidden="true" />
          <h3 className="card__title">{n.bodyArea}</h3>
        </span>
        <span className={`chip ${n.severity === 3 ? 'chip--bad' : 'chip--warn'}`}>{n.severity} / 3</span>
      </div>
      {n.note && <p className="niggle__note">{n.note}</p>}
      {rule && <p className="carry-note">{rule} (suggested, not applied)</p>}
      <p className="niggle__since">
        Since {dayLong(n.startDate)} {formatDayMonthLong(n.startDate)}
      </p>
      <SeverityKeys
        value={n.severity}
        onChange={(severity) => updateNiggle(n.id, { severity })}
        label={`${n.bodyArea} severity`}
      />
      <label className="field niggle__end">
        <span>Last Day</span>
        <input
          className="input"
          type="date"
          aria-label={`${n.bodyArea} last day`}
          value={n.endDate ?? ''}
          min={n.startDate}
          onChange={(e) => (e.target.value ? resolveNiggle(n.id, e.target.value) : reopenNiggle(n.id))}
        />
      </label>
      <div className="niggle__actions">
        {!n.endDate && (
          <button className="button" onClick={() => resolveNiggle(n.id, today)}>
            Resolved Today
          </button>
        )}
        <DeleteButton niggle={n} />
      </div>
    </li>
  )
}

function PastNiggle({ niggle: n }: { niggle: Niggle }) {
  return (
    <li className="card niggle niggle--past">
      <i className="niggle__bead" aria-hidden="true" />
      <span className="niggle__past-text">
        <b>{n.bodyArea}</b>
        <span>
          {formatDayMonth(n.startDate)} – {formatDayMonth(n.endDate ?? n.startDate)} · {n.severity} / 3
        </span>
      </span>
      <button className="link-button" onClick={() => reopenNiggle(n.id)}>
        Reopen
      </button>
      <DeleteButton niggle={n} small />
    </li>
  )
}

function DeleteButton({ niggle: n, small }: { niggle: Niggle; small?: boolean }) {
  async function remove() {
    if (await confirmAction(`Delete the ${n.bodyArea.toLowerCase()} niggle?`, { confirmLabel: 'Delete', danger: true })) {
      await deleteNiggle(n.id)
    }
  }
  return small ? (
    <button className="log-card__icon" aria-label={`Delete the ${n.bodyArea} niggle`} onClick={remove}>
      <Icon name="trash" size={18} />
    </button>
  ) : (
    <button className="button" onClick={remove}>
      Delete
    </button>
  )
}
