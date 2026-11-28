// One card per test in the results template (TRAINING_PLAN §7.5). Every field saves as it's typed.
import { useState } from 'react'
import { SOURCE_OPTIONS } from '../db/swimLogging'
import { saveTestArrayValue, saveTestResult, type TestArrayField } from '../db/testing'
import type { PlannedSession, TestResult } from '../db/types'
import { jumpHeightCm, jumpPrecisionCm } from '../lib/jump'
import { formatSwimTime } from '../lib/swimTime'
import type { TestDef } from '../lib/testBattery'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { lapTimes } from '../lib/testMetrics'
import { Icon } from './Icon'
import { NumberInput, TextInput, TimeInput } from './inputs'
import { StatusMark } from './StatusMark'

const FPS_KEY = 'bot-bowman.jumpFps'
const defaultFps = () => Number(localStorage.getItem(FPS_KEY)) || 240

interface CardProps {
  planned: PlannedSession
  def: TestDef
  /** This test's results, by attempt. */
  results: Map<number, TestResult>
  /** Opened at first: tests with something entered, or the first test of an empty session. */
  startOpen?: boolean
}

/** Cards start closed on the phone unless `startOpen`; on the laptop they all start open. */
function useOpen(startOpen = false): [boolean, () => void] {
  const wide = useMediaQuery('(min-width: 900px)')
  const [choice, setChoice] = useState<boolean>()
  const open = choice ?? (startOpen || wide)
  return [open, () => setChoice(!open)]
}

/** Yes / No, tapping the chosen one again clears it (blank allowed). */
export function YesNo({ label, value, onChange }: { label: string; value?: boolean; onChange: (v?: boolean) => void }) {
  return (
    <div className="segmented segmented--small yes-no" role="group" aria-label={label}>
      {([true, false] as const).map((v) => (
        <button
          key={String(v)}
          className={`segmented__button${value === v ? ' segmented__button--on' : ''}`}
          aria-pressed={value === v}
          onClick={() => onChange(value === v ? undefined : v)}
        >
          {v ? 'Yes' : 'No'}
        </button>
      ))}
    </div>
  )
}

export function TestCard(props: CardProps) {
  if (props.def.kind === 'swim') return <SwimTestCard {...props} />
  if (props.def.kind === 'jump') return <JumpTestCard {...props} />
  return <LiftTestCard {...props} />
}

interface HeadProps {
  def: TestDef
  done: boolean
  open: boolean
  onToggle: () => void
  /** The best time of several attempts, formatted. */
  best?: string
  /** Shown while closed, e.g. "1 of 3". */
  progress?: string
}

/** The card's title row; tapping it opens or closes the card. */
function CardHead({ def, done, open, onToggle, best, progress }: HeadProps) {
  return (
    <h2 className="test-card__heading">
      <button className="test-card__head" aria-expanded={open} onClick={onToggle}>
        <span className="test-card__name">
          <span className="label test-card__title">
            {def.label}
            {def.attempts > 1 && ` · ${def.attempts} reps`}
          </span>
          {def.hint && <span className="muted test-card__hint">{def.hint}</span>}
        </span>
        <span className="test-card__end">
          {best !== undefined && (
            <>
              <span className="label">Best</span>
              <span className="display num test-card__best">{best}</span>
            </>
          )}
          {done ? <StatusMark status="done" showLabel={false} /> : !open && progress && <span className="muted">{progress}</span>}
          <Icon name={open ? 'chevronDown' : 'chevronRight'} size={16} />
        </span>
      </button>
    </h2>
  )
}

function SwimTestCard({ planned, def, results, startOpen }: CardProps) {
  const [open, toggle] = useOpen(startOpen)
  const attempts = Array.from({ length: def.attempts }, (_, i) => i + 1)
  const times = attempts.map((a) => results.get(a)?.value).filter((v): v is number => v !== undefined)
  const done = times.length === attempts.length
  const best = def.attempts > 1 && times.length ? formatSwimTime(Math.min(...times)) : undefined
  return (
    <li className={`card test-card${done ? ' test-card--done' : ''}`}>
      <CardHead def={def} done={done} open={open} onToggle={toggle} best={best} progress={`${times.length} of ${attempts.length}`} />
      {open &&
        attempts.map((attempt) => (
          <SwimAttempt key={attempt} planned={planned} def={def} attempt={attempt} result={results.get(attempt)} />
        ))}
    </li>
  )
}

function SwimAttempt({ planned, def, attempt, result }: { planned: PlannedSession; def: TestDef; attempt: number; result?: TestResult }) {
  const name = def.attempts > 1 ? `${def.label} #${attempt}` : def.label
  const save = (changes: Partial<TestResult>) => saveTestResult(planned, def.key, attempt, changes)
  const saveAt = (field: TestArrayField, i: number) => (v?: number) =>
    saveTestArrayValue(planned, def.key, attempt, field, i, v)
  const source = result?.source ?? 'video'
  const laps = def.splits ? lapTimes(result?.splits ?? def.splits.map(() => null), result?.value) : []
  const showLaps = laps.some((l) => l !== null)

  const counts = (field: TestArrayField, labels: string[] | undefined, title: string) =>
    labels?.map((l, i) => (
      <label key={`${field}-${l}`} className="field">
        <span>
          {title} {l}
        </span>
        <NumberInput label={`${name} ${title} ${l}`} value={result?.[field]?.[i] ?? undefined} onChange={saveAt(field, i)} />
      </label>
    ))

  return (
    <div className="test-attempt">
      <div className="test-grid">
        <label className="field test-grid__time">
          <span>{def.attempts > 1 ? `#${attempt} time` : 'Time'}</span>
          <TimeInput label={`${name} time`} value={result?.value} onChange={(value) => save({ value })} />
        </label>
        {def.splits?.map((d, i) => (
          <label key={`split-${d}`} className="field">
            <span>{d} m split</span>
            <TimeInput label={`${name} ${d} m split`} value={result?.splits?.[i] ?? undefined} onChange={saveAt('splits', i)} />
          </label>
        ))}
        {counts('strokeCounts', def.strokes, 'Strokes')}
        {counts('breaths', def.breaths, 'Breaths')}
        {counts('udkCounts', def.udk?.length === 1 ? undefined : def.udk, 'UDK')}
        {def.udk?.length === 1 && (
          <label className="field">
            <span>UDK</span>
            <NumberInput label={`${name} UDK count`} value={result?.udkCounts?.[0] ?? undefined} onChange={saveAt('udkCounts', 0)} />
          </label>
        )}
        {def.breakout && (
          <label className="field">
            <span>Breakout (m)</span>
            <NumberInput decimal label={`${name} breakout metres`} value={result?.breakoutM} onChange={(breakoutM) => save({ breakoutM })} />
          </label>
        )}
        {def.pullout && (
          <div className="field">
            <span>Pullout OK?</span>
            <YesNo label={`${name} pullout OK`} value={result?.pulloutOk} onChange={(pulloutOk) => save({ pulloutOk })} />
          </div>
        )}
      </div>
      {def.stops && (
        <label className="field">
          <span>Stops (where, how long)</span>
          <TextInput label={`${name} stops`} value={result?.stops} onChange={(stops) => save({ stops })} />
        </label>
      )}
      <div className="test-attempt__foot">
        <div className="segmented segmented--small" role="group" aria-label={`${name} time source`}>
          {SOURCE_OPTIONS.map((o) => (
            <button
              key={o.source}
              className={`segmented__button${source === o.source ? ' segmented__button--on' : ''}`}
              aria-pressed={source === o.source}
              onClick={() => save({ source: o.source })}
            >
              {o.label}
            </button>
          ))}
        </div>
        {showLaps && (
          <span className="muted test-attempt__laps">
            Laps {laps.map((l) => (l === null ? '–' : formatSwimTime(l))).join(' · ')}
          </span>
        )}
      </div>
    </div>
  )
}

function JumpTestCard({ planned, def, results, startOpen }: CardProps) {
  const [open, toggle] = useOpen(startOpen)
  const result = results.get(1)
  const [frameMode, setFrameMode] = useState(result?.frames !== undefined)
  const fps = result?.fps ?? defaultFps()
  const save = (changes: Partial<TestResult>) => saveTestResult(planned, def.key, 1, changes)
  const fromFrames = (frames: number | undefined, f: number) =>
    save({ frames, fps: f, value: jumpHeightCm(frames, f), precision: jumpPrecisionCm(frames, f), source: 'video' })

  return (
    <li className={`card test-card${result?.value !== undefined ? ' test-card--done' : ''}`}>
      <CardHead def={def} done={result?.value !== undefined} open={open} onToggle={toggle} />
      {open && (
        <div className="test-grid">
          {frameMode ? (
            <>
              <label className="field">
                <span>Frames</span>
                <NumberInput label={`${def.label} frames`} value={result?.frames} onChange={(frames) => fromFrames(frames, fps)} />
              </label>
              <label className="field">
                <span>fps</span>
                <NumberInput
                  label={`${def.label} fps`}
                  value={fps}
                  onChange={(next) => {
                    if (!next) return
                    localStorage.setItem(FPS_KEY, String(next))
                    void fromFrames(result?.frames, next)
                  }}
                />
              </label>
              <div className="field">
                <span>Height</span>
                <output className="test-output" aria-label={`${def.label} height`}>
                  {result?.value !== undefined ? `${result.value} cm` : '–'}
                  {result?.precision !== undefined && result.frames !== undefined && (
                    <small className="muted"> ±{result.precision}</small>
                  )}
                </output>
              </div>
            </>
          ) : (
            <label className="field">
              <span>cm</span>
              <NumberInput
                decimal
                label={`${def.label} cm`}
                value={result?.value}
                onChange={(value) => save({ value, source: 'manual', precision: 1, frames: undefined, fps: undefined })}
              />
            </label>
          )}
        </div>
      )}
      {open && def.frames && (
        <button className="link-button" onClick={() => setFrameMode(!frameMode)}>
          {frameMode ? 'Enter centimetres instead' : 'Enter frames @ fps instead'}
        </button>
      )}
    </li>
  )
}

function LiftTestCard({ planned, def, results, startOpen }: CardProps) {
  const [open, toggle] = useOpen(startOpen)
  const result = results.get(1)
  const save = (changes: Partial<TestResult>) => saveTestResult(planned, def.key, 1, changes)
  return (
    <li className={`card test-card${result?.reps !== undefined ? ' test-card--done' : ''}`}>
      <CardHead def={def} done={result?.reps !== undefined} open={open} onToggle={toggle} />
      {open && (
        <div className="test-grid">
          <label className="field">
            <span>{def.bodyweight ? 'Added kg' : 'kg'}</span>
            <NumberInput
              decimal
              label={`${def.label} ${def.bodyweight ? 'added kg' : 'kg'}`}
              placeholder={def.bodyweight ? 'BW' : undefined}
              value={result?.weight}
              onChange={(weight) => save({ weight })}
            />
          </label>
          <label className="field">
            <span>Reps</span>
            <NumberInput label={`${def.label} reps`} value={result?.reps} onChange={(reps) => save({ reps })} />
          </label>
          {!def.bodyweight && (
            <label className="field">
              <span>RIR</span>
              <NumberInput decimal label={`${def.label} RIR`} value={result?.rir} onChange={(rir) => save({ rir })} />
            </label>
          )}
        </div>
      )}
    </li>
  )
}
