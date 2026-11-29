import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from '../db/db'
import { remove, save } from '../db/repo'
import type { EvidenceGrade, EvidenceItem } from '../db/types'
import { confirmAction } from '../lib/confirm'
import { newId } from '../lib/exercises'
import { href } from '../routes'

const GRADES: Array<[EvidenceGrade, string]> = [
  ['S', 'Strong'],
  ['M', 'Moderate'],
  ['L', 'Limited'],
  ['C', 'Coaching Consensus'],
  ['J', 'Judgement'],
]

const blank = (): EvidenceItem => ({ id: newId('ev'), title: '', claim: '', grade: 'L', verified: false })

/** COACH-4: the evidence library. Only verified items go to the coach, and it may cite only those. */
export function EvidenceScreen() {
  const items = useLiveQuery(() => db.evidenceItems.toArray(), [])
  const [editing, setEditing] = useState<EvidenceItem>()
  if (!items) return <p className="muted">Loading…</p>
  const sorted = [...items].sort((a, b) => Number(b.verified) - Number(a.verified) || a.title.localeCompare(b.title))

  return (
    <section className="evidence">
      <p>
        <a href={href({ name: 'coach' })}>← Coach</a>
      </p>
      <h1 className="screen-title">Evidence Library</h1>
      <p className="muted">
        Claims the coach may cite, with their sources. Only items ticked Verified (you checked the source yourself) are sent to the coach; anything else it
        must grade as your data, coaching consensus or judgement.
      </p>
      {!editing && (
        <div className="button-row">
          <button className="button button--primary" onClick={() => setEditing(blank())}>
            Add Item
          </button>
        </div>
      )}
      {editing && <EvidenceForm item={editing} onClose={() => setEditing(undefined)} />}
      {sorted.length === 0 && !editing && <p className="muted">The library is empty.</p>}
      <ul className="plain-list evidence__list">
        {sorted.map((e) => (
          <li key={e.id} className="card evidence__item">
            <p>
              <strong>{e.title}</strong> <span className="pill pill--small">{e.grade}</span>{' '}
              <span className={`pill pill--small${e.verified ? '' : ' evidence__unverified'}`}>{e.verified ? 'Verified' : 'Not Verified'}</span>
            </p>
            <p>{e.claim}</p>
            {e.implications && <p className="muted">{e.implications}</p>}
            {e.sources?.map((s, i) => (
              <p key={i} className="muted">
                {s.url ? (
                  <a href={s.url} target="_blank" rel="noreferrer">
                    {s.citation}
                  </a>
                ) : (
                  s.citation
                )}
              </p>
            ))}
            {e.caveats && <p className="muted">Caveats: {e.caveats}</p>}
            <div className="button-row">
              <button className="button button--small" onClick={() => setEditing(e)}>
                Edit
              </button>
              <button
                className="button button--small"
                onClick={async () => {
                  if (await confirmAction(`Delete “${e.title}”?`, { confirmLabel: 'Delete', danger: true })) await remove('evidenceItems', [e.id])
                }}
              >
                Delete
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

function EvidenceForm({ item, onClose }: { item: EvidenceItem; onClose: () => void }) {
  const [draft, setDraft] = useState(item)
  const [sources, setSources] = useState((item.sources ?? []).map((s) => (s.url ? `${s.citation} | ${s.url}` : s.citation)).join('\n'))
  const set = (changes: Partial<EvidenceItem>) => setDraft({ ...draft, ...changes })
  const ok = draft.title.trim() && draft.claim.trim()

  async function submit() {
    const parsed = sources
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => {
        const [citation, url] = l.split('|').map((x) => x.trim())
        return url ? { citation, url } : { citation }
      })
    await save('evidenceItems', {
      ...draft,
      title: draft.title.trim(),
      claim: draft.claim.trim(),
      implications: draft.implications?.trim() || undefined,
      caveats: draft.caveats?.trim() || undefined,
      sources: parsed.length ? parsed : undefined,
    })
    onClose()
  }

  return (
    <div className="card evidence__form">
      <label className="field">
        <span>Title</span>
        <input className="input" value={draft.title} onChange={(e) => set({ title: e.target.value })} />
      </label>
      <label className="field">
        <span>Claim</span>
        <textarea className="input" rows={3} value={draft.claim} onChange={(e) => set({ claim: e.target.value })} />
      </label>
      <label className="field">
        <span>What It Means for Training</span>
        <textarea className="input" rows={2} value={draft.implications ?? ''} onChange={(e) => set({ implications: e.target.value })} />
      </label>
      <label className="field">
        <span>Sources</span>
        <textarea
          className="input"
          rows={3}
          placeholder="One per line: citation | link (the link is optional)"
          value={sources}
          onChange={(e) => setSources(e.target.value)}
        />
      </label>
      <label className="field">
        <span>Caveats</span>
        <input className="input" value={draft.caveats ?? ''} onChange={(e) => set({ caveats: e.target.value })} />
      </label>
      <div className="field">
        <span>Grade</span>
        <div className="chips" role="group" aria-label="Grade">
          {GRADES.map(([g, label]) => (
            <button key={g} className={`rpe__button${draft.grade === g ? ' rpe__button--on' : ''}`} aria-pressed={draft.grade === g} title={label} onClick={() => set({ grade: g })}>
              {g}
            </button>
          ))}
        </div>
      </div>
      <label className="evidence__verified">
        <input type="checkbox" checked={draft.verified} onChange={(e) => set({ verified: e.target.checked })} /> Verified: I checked the source says this
      </label>
      <div className="button-row">
        <button className="button button--primary" disabled={!ok} onClick={submit}>
          Save Item
        </button>
        <button className="button" onClick={onClose}>
          Cancel
        </button>
      </div>
    </div>
  )
}
