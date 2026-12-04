import { useState } from 'react'
import { acceptProposal, ProposalError, rejectProposal } from '../db/proposals'
import type { EvidenceGrade, Proposal, ProposalStatus, WeekType } from '../db/types'
import { WEEK_TYPE_LABEL, WEEK_TYPES } from '../lib/blocks'
import { SIGNAL_LABEL, type SignalType } from '../lib/fatigue'
import type { ProposalChange } from '../lib/proposals'
import { NumberInput, TextInput } from './inputs'

const GRADE_LABEL: Record<EvidenceGrade, string> = {
  S: 'Strong',
  M: 'Moderate',
  L: 'Limited',
  C: 'Coaching Consensus',
  J: 'Judgement',
}

const STATUS_LABEL: Record<ProposalStatus, string> = {
  pending: 'Pending',
  accepted: 'Accepted',
  edited: 'Accepted With Edits',
  rejected: 'Rejected',
  stale: 'Out of Date',
}

const STATUS_CHIP: Record<ProposalStatus, string> = {
  pending: '',
  accepted: ' chip--ok',
  edited: ' chip--ok',
  rejected: '',
  stale: ' chip--warn',
}

/** What the change is to, above it in small capitals. */
const CHANGE_LABEL: Record<ProposalChange['kind'], string> = {
  session_gym: 'Gym · This Week',
  session_swim: 'Swim · This Week',
  template_gym: 'Gym · Template',
  template_swim: 'Swim · Template',
  week: 'Week',
  layout: 'Week Layout',
  settings: 'Settings',
  plan_draft: 'Plan',
  note: 'Note',
}

const FIELD_LABEL: Record<string, string> = {
  sets: 'Sets',
  repMin: 'Rep Min',
  repMax: 'Rep Max',
  targetRir: 'RIR',
  weightKg: 'Load (kg)',
  restS: 'Rest (s)',
  reps: 'Reps',
  distanceM: 'Distance (m)',
  intervalS: 'Send-Off (s)',
  note: 'Note',
  notes: 'Notes',
  description: 'Description',
  target: 'Target',
  stroke: 'Stroke',
}

type SetChange = Extract<ProposalChange, { set?: object }>

function hasSet(c: ProposalChange): c is SetChange {
  return 'set' in c && !!c.set && Object.keys(c.set).length > 0
}

/** Whether the card offers Edit: changes with plain fields. */
function editable(c: ProposalChange): boolean {
  return hasSet(c) || c.kind === 'week' || (c.kind === 'settings' && !!c.threshold && !c.niggleAdvice && !c.strokeCountStrokes)
}

/** One proposal line (S6, COACH-2/3): the change, why, how strong the evidence is, and Accept / Edit / Reject. */
export function ProposalCard({ proposal }: { proposal: Proposal }) {
  const change = proposal.change as unknown as ProposalChange
  const [editing, setEditing] = useState<ProposalChange>()
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const pending = proposal.status === 'pending'

  async function run(fn: () => Promise<unknown>) {
    setBusy(true)
    setError(undefined)
    try {
      await fn()
      setEditing(undefined)
    } catch (e) {
      setError(e instanceof ProposalError ? e.message : 'That didn’t work. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <article className={`card proposal proposal--${proposal.status}`}>
      <div className="card__head">
        <span className="proposal__kind">{CHANGE_LABEL[change.kind] ?? 'Change'}</span>
        <span className="proposal__chips">
          {!pending && <span className={`chip${STATUS_CHIP[proposal.status]}`}>{STATUS_LABEL[proposal.status]}</span>}
          <span className="chip" title={GRADE_LABEL[proposal.evidenceGrade]}>
            [{proposal.evidenceGrade}] {GRADE_LABEL[proposal.evidenceGrade]}
          </span>
        </span>
      </div>
      <p className="proposal__diff">{proposal.diff}</p>
      <p className="proposal__why">{proposal.rationale}</p>
      <p className="proposal__meta">
        From: {proposal.source === 'literature' ? `literature (${proposal.evidenceIds?.join(', ')})` : 'your data'}
        {proposal.signals?.map((s, i) => (
          <span key={i}>
            {' · '}
            {SIGNAL_LABEL[s.type as SignalType] ?? s.type}
            {s.value ? ` ${s.value}` : ''}
          </span>
        ))}
      </p>
      {proposal.checkText && <p className="proposal__check">Check: {proposal.checkText}</p>}
      {proposal.warnings?.map((w) => (
        <p key={w} className="muted proposal__warning">
          {w}
        </p>
      ))}
      {proposal.status === 'stale' && <p className="muted">The plan changed after this was suggested, so it wasn’t applied.</p>}
      {editing && <EditFields change={editing} onChange={setEditing} />}
      {error && <p className="banner banner--error">{error}</p>}
      {pending && (
        <div className="proposal__actions">
          {editing ? (
            <>
              <button className="button button--primary" disabled={busy} onClick={() => run(() => acceptProposal(proposal.id, editing))}>
                Accept Edited
              </button>
              <button className="button" disabled={busy} onClick={() => setEditing(undefined)}>
                Cancel
              </button>
            </>
          ) : (
            <>
              <button className="button button--primary" disabled={busy} onClick={() => run(() => acceptProposal(proposal.id))}>
                {change.kind === 'note' ? 'Noted' : 'Accept'}
              </button>
              {editable(change) && (
                <button className="button" disabled={busy} onClick={() => setEditing(structuredClone(change))}>
                  Edit
                </button>
              )}
              <button className="button" disabled={busy} onClick={() => run(() => rejectProposal(proposal.id))}>
                {change.kind === 'note' ? 'Dismiss' : 'Reject'}
              </button>
            </>
          )}
        </div>
      )}
    </article>
  )
}

function EditFields({ change, onChange }: { change: ProposalChange; onChange: (c: ProposalChange) => void }) {
  if (change.kind === 'week') {
    return (
      <div className="field-grid field-grid--2">
        <label className="field">
          <span>Week Type</span>
          <select className="input" value={change.type ?? ''} onChange={(e) => onChange({ ...change, type: (e.target.value || undefined) as WeekType | undefined })}>
            <option value="">No Change</option>
            {WEEK_TYPES.map((t) => (
              <option key={t} value={t}>
                {WEEK_TYPE_LABEL[t]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Note</span>
          <TextInput multiline label="Week note" value={change.notes} onChange={(notes) => onChange({ ...change, notes })} />
        </label>
      </div>
    )
  }
  if (change.kind === 'settings' && change.threshold) {
    const threshold = change.threshold
    return (
      <label className="field">
        <span>{threshold.key}</span>
        <NumberInput label={threshold.key} decimal value={threshold.value} onChange={(v) => v !== undefined && onChange({ ...change, threshold: { ...threshold, value: v } })} />
      </label>
    )
  }
  if (!hasSet(change)) return null
  const set = change.set as Record<string, unknown>
  const update = (key: string, value: unknown) => onChange({ ...change, set: { ...set, [key]: value } } as ProposalChange)
  return (
    <div className="field-grid field-grid--2">
      {Object.entries(set).map(([key, value]) =>
        typeof value === 'number' ? (
          <label key={key} className="field">
            <span>{FIELD_LABEL[key] ?? key}</span>
            <NumberInput label={FIELD_LABEL[key] ?? key} decimal={key === 'weightKg' || key === 'distanceM'} value={value} onChange={(v) => update(key, v)} />
          </label>
        ) : typeof value === 'string' ? (
          <label key={key} className="field">
            <span>{FIELD_LABEL[key] ?? key}</span>
            <TextInput label={FIELD_LABEL[key] ?? key} value={value} onChange={(v) => update(key, v)} />
          </label>
        ) : null,
      )}
    </div>
  )
}
