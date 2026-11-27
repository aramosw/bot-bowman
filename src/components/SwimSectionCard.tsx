import { useState } from 'react'
import type { SessionKey } from '../db/logging'
import { saveSwimSet, setSwimStatus } from '../db/swimLogging'
import type { SwimSectionRow } from '../hooks/useSwimLog'
import { formatSwimSet, SECTION_LABEL } from '../lib/swimPlan'
import { TextInput } from './inputs'
import { SwimOverridePanel } from './SwimOverridePanel'

/** A non-main section (warm-up, technique, kick, cool-down): one tap "as planned" (SWIM-4). */
export function SwimSectionCard({ sessionKey, row }: { sessionKey: SessionKey; row: SwimSectionRow }) {
  const { log } = row
  const [noteOpen, setNoteOpen] = useState(!!log?.note)
  const [editing, setEditing] = useState<string>()
  const done = log?.status === 'done'
  const skipped = log?.status === 'skipped'

  return (
    <li className={`card swim-card swim-card--section${done ? ' swim-card--done' : ''}${skipped ? ' swim-card--skipped' : ''}`}>
      <h2 className="swim-card__title">{SECTION_LABEL[row.section]}</h2>
      <ul className="swim-card__sets">
        {row.sets.map(({ set, templateSet, override }) => (
          <li key={set.id}>
            <span className="swim-card__set">{formatSwimSet(set)}</span>
            {set.description && <span className="muted"> · {set.description}</span>}
            {set.overridden && <span className="pill pill--small">this week</span>}
            {sessionKey.plannedSessionId && editing !== set.id && (
              <button className="link-button" onClick={() => setEditing(set.id)}>
                Edit
              </button>
            )}
            {editing === set.id && sessionKey.plannedSessionId && (
              <SwimOverridePanel
                plannedSessionId={sessionKey.plannedSessionId}
                set={templateSet}
                override={override}
                onClose={() => setEditing(undefined)}
              />
            )}
          </li>
        ))}
      </ul>
      <div className="swim-card__actions">
        <button
          className={`big-toggle${done ? ' big-toggle--on' : ''}`}
          aria-pressed={done}
          onClick={() => setSwimStatus(sessionKey, row.ref, done ? 'open' : 'done')}
        >
          {done ? '✓ Done' : 'As planned'}
        </button>
        <button
          className={`big-toggle big-toggle--quiet${skipped ? ' big-toggle--skip' : ''}`}
          aria-pressed={skipped}
          onClick={() => setSwimStatus(sessionKey, row.ref, skipped ? 'open' : 'skipped')}
        >
          {skipped ? 'Skipped' : 'Skip'}
        </button>
        <button
          className={`big-toggle big-toggle--icon${log?.note ? ' big-toggle--noted' : ''}`}
          aria-label={`${SECTION_LABEL[row.section]} note`}
          aria-expanded={noteOpen}
          onClick={() => setNoteOpen(!noteOpen)}
        >
          ✎
        </button>
      </div>
      {noteOpen && (
        <TextInput
          label={`${SECTION_LABEL[row.section]} note`}
          placeholder="Note (what changed, how it felt)"
          value={log?.note}
          onChange={(note) => saveSwimSet(sessionKey, row.ref, { note })}
        />
      )}
    </li>
  )
}
