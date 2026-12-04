import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { EditableTitle } from '../components/EditableTitle'
import { Icon } from '../components/Icon'
import { NumberInput, TextInput } from '../components/inputs'
import { WaterHeader } from '../components/pool/Water'
import {
  addNamedLayout,
  addWeek,
  applyPattern,
  createBlock,
  customiseWeek,
  deleteBlock,
  deleteNamedLayout,
  moveBlockStart,
  PlanError,
  relayoutWeeksNotStarted,
  removeLastWeek,
  setWeekLayout,
  setWeekNote,
  setWeekType,
  updateBlock,
  updateNamedLayout,
  weeksNotStarted,
} from '../db/blocks'
import { db } from '../db/db'
import { sortTemplates } from '../db/templates'
import type { Block, LayoutEntry, NamedLayout, SessionTemplate, Slot, WeekLayouts, WeekPlan, WeekType } from '../db/types'
import {
  blockWeekSummary,
  isMonday,
  namedLayoutOf,
  sortBlocks,
  upcomingMonday,
  WEEK_TYPE_LABEL,
  WEEK_TYPES,
  weekRange,
  weeksOf,
} from '../lib/blocks'
import { appToday } from '../lib/clock'
import { confirmAction } from '../lib/confirm'
import { weekEnd } from '../lib/calendar'
import { addDays, dayShort, formatDayMonth, formatRange, mondayOf, type IsoDate } from '../lib/dates'
import { href, navigate } from '../routes'

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const SLOTS: Slot[] = ['am', 'pm']

/** Runs a plan change, turning a refusal into a message for the screen. */
function useRunner(): [string | undefined, (fn: () => Promise<unknown>) => Promise<void>] {
  const [error, setError] = useState<string>()
  async function run(fn: () => Promise<unknown>) {
    setError(undefined)
    try {
      await fn()
    } catch (e) {
      if (e instanceof PlanError) setError(e.message)
      else throw e
    }
  }
  return [error, run]
}

/** A block's editor (PLAN-4–6): name, dates, AM / PM times, weeks and their types, and week layouts. */
export function BlockEditor({ blockId }: { blockId: string }) {
  if (blockId === 'new') return <NewBlock />
  return <EditBlock blockId={blockId} />
}

const BACK = { href: href({ name: 'plan' }), label: 'Plan' }

/** The block on the water: its dates, its name (renamed in place), and a bead a week on glass. */
function BlockHeader({ block, weeks, today }: { block: Block; weeks: WeekPlan[]; today: IsoDate }) {
  const now = weeks.find((w) => w.startDate <= today && weekEnd(w) >= today)
  const summary = blockWeekSummary(weeks, block)
  return (
    <WaterHeader back={BACK} eyebrow={formatRange(block.startDate, block.endDate)} className="template-head">
      <h1 className="visually-hidden">{block.name}</h1>
      <EditableTitle label="Block name" value={block.name} onChange={(name) => updateBlock(block.id, { name })} />
      <div className="water-note block-head__weeks">
        <div className="block-head__line">
          <span>
            {weeks.length} week{weeks.length === 1 ? '' : 's'}
          </span>
          {summary && <span>{summary}</span>}
        </div>
        {weeks.length > 0 && (
          <span className="block-rope" aria-hidden="true">
            {weeks.map((w) => (
              <span key={w.id} className="block-rope__week">
                <i
                  className={['block-rope__bead', `block-rope__bead--${w.type}`, w === now && 'is-shown', weekEnd(w) < today && 'is-past']
                    .filter(Boolean)
                    .join(' ')}
                >
                  {w === now ? w.weekNo : w.type === 'test' ? 'T' : w.type === 'deload' ? 'D' : ''}
                </i>
              </span>
            ))}
          </span>
        )}
      </div>
    </WaterHeader>
  )
}

/** The first free Monday: the coming one, or the one after the last block. */
function suggestedStart(blocks: Block[]): string {
  const monday = upcomingMonday(appToday())
  const last = sortBlocks(blocks).at(-1)
  if (!last || last.endDate < monday) return monday
  return addDays(last.endDate, 1)
}

function NewBlock() {
  const blocks = useLiveQuery(() => db.blocks.toArray(), [])
  if (!blocks) return <p className="muted">Loading…</p>
  return <NewBlockForm blocks={sortBlocks(blocks)} />
}

function NewBlockForm({ blocks }: { blocks: Block[] }) {
  const [name, setName] = useState(`Block ${blocks.length + 1}`)
  const [startDate, setStartDate] = useState(suggestedStart(blocks))
  const [weeks, setWeeks] = useState<number | undefined>(8)
  const [firstWeekNo, setFirstWeekNo] = useState(1)
  const [copyFrom, setCopyFrom] = useState(blocks.at(-1)?.id ?? '')
  const [error, run] = useRunner()

  async function create() {
    const source = blocks.find((b) => b.id === copyFrom)
    await run(async () => {
      const id = await createBlock({
        name,
        startDate,
        weeks: weeks ?? 1,
        firstWeekNo,
        slotTimes: source?.slotTimes,
        layouts: source?.layouts,
        namedLayouts: source?.namedLayouts,
      })
      navigate({ name: 'block', blockId: id })
    })
  }

  return (
    <>
      <WaterHeader back={BACK} title="New Block" lede="A run of weeks with their sessions. Set deload and test weeks once it's made." />
    <section className="editor block-editor">
      <div className="card block-editor__form">
        <label className="field">
          <span>Name</span>
          <TextInput label="Block name" value={name} onChange={(v) => setName(v ?? '')} />
        </label>
        <label className="field">
          <span>Starts (a Monday)</span>
          <input className="input" type="date" value={startDate} onChange={(e) => e.target.value && setStartDate(e.target.value)} />
        </label>
        <label className="field">
          <span>Weeks</span>
          <NumberInput label="Number of weeks" value={weeks} onChange={setWeeks} />
        </label>
        <div className="field">
          <span>First week</span>
          <div className="segmented segmented--small" role="group" aria-label="First week number">
            {[0, 1].map((n) => (
              <button
                key={n}
                className={`segmented__button${firstWeekNo === n ? ' segmented__button--on' : ''}`}
                aria-pressed={firstWeekNo === n}
                onClick={() => setFirstWeekNo(n)}
              >
                Week {n}
              </button>
            ))}
          </div>
        </div>
        {blocks.length > 0 && (
          <label className="field">
            <span>Layouts and times</span>
            <select className="input" value={copyFrom} onChange={(e) => setCopyFrom(e.target.value)}>
              <option value="">Start empty</option>
              {blocks.map((b) => (
                <option key={b.id} value={b.id}>
                  Copy from {b.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {!isMonday(startDate) && <p className="muted">Starts on Monday {formatDayMonth(mondayOf(startDate))} instead.</p>}
        {error && <p className="banner">{error}</p>}
        <div className="button-row">
          <button
            className="button button--primary"
            disabled={!name.trim() || !weeks}
            onClick={() => {
              if (!isMonday(startDate)) setStartDate(mondayOf(startDate))
              else void create()
            }}
          >
            {isMonday(startDate) ? 'Create Block' : 'Use That Monday'}
          </button>
        </div>
        <p className="muted">Weeks start as training weeks; set deload and test weeks next.</p>
      </div>
    </section>
    </>
  )
}

function EditBlock({ blockId }: { blockId: string }) {
  const block = useLiveQuery(() => db.blocks.get(blockId), [blockId], null)
  const weekRows = useLiveQuery(() => db.weekPlans.where('blockId').equals(blockId).toArray(), [blockId])
  const templates = useLiveQuery(() => db.sessionTemplates.toArray(), [])
  const [error, run] = useRunner()
  // The Week Layouts tab: a week type, or a named layout's id.
  const [tab, setTab] = useState<string>('normal')
  if (block === null || !weekRows || !templates) return <p className="muted">Loading…</p>
  if (!block) {
    return (
      <>
        <WaterHeader back={BACK} title="Block Not Found" />
        <section className="editor">
          <p className="banner">Block not found.</p>
        </section>
      </>
    )
  }

  const weeks = weeksOf(weekRows, blockId)
  const today = appToday()

  async function remove() {
    if (await confirmAction(`Delete ${block!.name} with its weeks and planned sessions?`, { confirmLabel: 'Delete', danger: true })) {
      await run(async () => {
        await deleteBlock(blockId)
        navigate({ name: 'plan' })
      })
    }
  }

  return (
    <>
      <BlockHeader block={block} weeks={weeks} today={today} />
    <section className="editor block-editor">
      {error && <p className="banner" role="alert">{error}</p>}

      <h2 className="section-title">Dates and Times</h2>
      <div className="card block-editor__form">
        <label className="field">
          <span>Starts (a Monday)</span>
          <input
            className="input"
            type="date"
            value={block.startDate}
            onChange={(e) => e.target.value && run(() => moveBlockStart(blockId, mondayOf(e.target.value)))}
          />
        </label>
        {SLOTS.map((slot) => (
          <label key={slot} className="field">
            <span>{slot.toUpperCase()} Time</span>
            <input
              className="input"
              type="time"
              aria-label={`${slot.toUpperCase()} time`}
              value={block.slotTimes?.[slot] ?? ''}
              onChange={(e) => updateBlock(blockId, { slotTimes: { ...block.slotTimes, [slot]: e.target.value || undefined } })}
            />
          </label>
        ))}
        <p className="muted block-editor__hint">The start moves only while nothing in the block is logged, skipped, moved or changed.</p>
      </div>

      <h2 className="section-title">Weeks</h2>
      <ol className="plain-list card block-weeks">
        {weeks.map((w) => (
          <WeekRow
            key={w.id}
            week={w}
            block={block}
            onType={(type) => run(() => setWeekType(w.id, type))}
            onLayout={(layoutId) => run(() => setWeekLayout(w.id, layoutId))}
            onCustomise={() =>
              run(async () => {
                setTab(await customiseWeek(w.id))
                document.getElementById('week-layouts')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
              })
            }
          />
        ))}
      </ol>
      <div className="button-row">
        <button className="button" onClick={() => run(() => addWeek(blockId))}>
          <Icon name="plus" size={16} />
          Add Week
        </button>
        <button className="button" disabled={weeks.length <= 1} onClick={() => run(() => removeLastWeek(blockId))}>
          Remove Last Week
        </button>
      </div>
      <p className="muted">
        Changing a week&apos;s type or layout re-plans its sessions from that layout; sessions already logged, skipped, moved or changed
        stay.
      </p>

      <Pattern block={block} weeks={weeks} onApply={(from, to, sequence) => run(() => applyPattern(blockId, from, to, sequence))} />

      <h2 className="section-title" id="week-layouts">
        Week Layouts
      </h2>
      <Layouts
        block={block}
        weeks={weeks}
        tab={tab}
        onTab={setTab}
        templates={sortTemplates(templates)}
        notStarted={weeksNotStarted(weeks, blockId, today).length}
        onApply={() => run(() => relayoutWeeksNotStarted(blockId, today))}
        onDelete={(layout) => run(() => deleteNamedLayout(blockId, layout.id, today))}
      />

      <div className="editor__foot">
        <button className="button" onClick={remove}>
          Delete Block
        </button>
      </div>
    </section>
    </>
  )
}

const CUSTOMISE = '__customise'

interface WeekRowProps {
  week: WeekPlan
  block: Block
  onType: (type: WeekType) => void
  onLayout: (layoutId: string | undefined) => void
  onCustomise: () => void
}

function WeekRow({ week, block, onType, onLayout, onCustomise }: WeekRowProps) {
  const following = namedLayoutOf(block, week)
  return (
    <li className={`block-week block-week--${week.type}`}>
      <span className="block-week__name">
        <strong>Week {week.weekNo}</strong>
        <span>
          {dayShort(week.startDate)} {formatDayMonth(week.startDate)}
        </span>
      </span>
      <div className="block-week__plan">
        <div className="segmented segmented--small" role="group" aria-label={`Week ${week.weekNo} type`}>
          {WEEK_TYPES.map((t) => (
            <button
              key={t}
              className={`segmented__button${week.type === t ? ' segmented__button--on' : ''}`}
              aria-pressed={week.type === t}
              onClick={() => onType(t)}
            >
              {WEEK_TYPE_LABEL[t]}
            </button>
          ))}
        </div>
        {week.type === 'normal' && (
          <select
            className="input block-week__layout"
            aria-label={`Week ${week.weekNo} layout`}
            value={following?.id ?? ''}
            onChange={(e) => (e.target.value === CUSTOMISE ? onCustomise() : onLayout(e.target.value || undefined))}
          >
            <option value="">Training Layout</option>
            {(block.namedLayouts ?? []).map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
            <option value={CUSTOMISE}>Customise This Week…</option>
          </select>
        )}
      </div>
      <TextInput
        className="block-week__note"
        multiline
        label={`Week ${week.weekNo} note`}
        placeholder="Note, e.g. Retest"
        value={week.notes}
        onChange={(v) => setWeekNote(week.id, v)}
      />
    </li>
  )
}

interface PatternProps {
  block: Block
  weeks: WeekPlan[]
  onApply: (fromNo: number, toNo: number, sequence: Array<string | undefined>) => Promise<void>
}

/** Repeats a sequence of layouts over a run of weeks: a phase (one step), A / B weeks, every 3rd week… */
function Pattern({ block, weeks, onApply }: PatternProps) {
  const training = weeks.filter((w) => w.type === 'normal')
  const [from, setFrom] = useState<number | undefined>(training[0]?.weekNo)
  const [to, setTo] = useState<number | undefined>(training.at(-1)?.weekNo)
  const [steps, setSteps] = useState<string[]>([''])
  const [done, setDone] = useState<string>()
  const named = block.namedLayouts ?? []
  if (named.length === 0 || training.length === 0) return null
  const valid = from !== undefined && to !== undefined && from <= to

  return (
    <div className="card block-pattern">
      <h3 className="block-pattern__title">Layout Pattern</h3>
      <div className="block-pattern__range">
        <label className="field">
          <span>From Week</span>
          <NumberInput label="From week" value={from} onChange={setFrom} />
        </label>
        <label className="field">
          <span>To Week</span>
          <NumberInput label="To week" value={to} onChange={setTo} />
        </label>
      </div>
      <ol className="plain-list block-pattern__steps" aria-label="Pattern">
        {steps.map((step, i) => (
          <li key={i} className="block-pattern__step">
            <span className="label">{i + 1}</span>
            <select
              className="input"
              aria-label={`Pattern step ${i + 1}`}
              value={step}
              onChange={(e) => setSteps(steps.map((x, j) => (j === i ? e.target.value : x)))}
            >
              <option value="">Training Layout</option>
              {named.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
            {steps.length > 1 && (
              <button className="icon-button" aria-label={`Remove step ${i + 1}`} onClick={() => setSteps(steps.filter((_, j) => j !== i))}>
                <Icon name="x" size={14} />
              </button>
            )}
          </li>
        ))}
      </ol>
      <div className="button-row">
        <button className="button" disabled={steps.length >= 4} onClick={() => setSteps([...steps, ''])}>
          <Icon name="plus" size={16} />
          Add Step
        </button>
        <button
          className="button button--primary"
          disabled={!valid}
          onClick={async () => {
            await onApply(from!, to!, steps.map((x) => x || undefined))
            setDone(`Weeks ${from}–${to} follow the pattern.`)
          }}
        >
          Apply Pattern
        </button>
      </div>
      {done && <p className="muted" role="status">{done}</p>}
      <p className="muted">
        The steps repeat week by week. One step makes a phase; two alternate; Training, Training, then another puts it every 3rd week.
        Deload and Test weeks take their turn but keep their own layout.
      </p>
    </div>
  )
}

interface LayoutsProps {
  block: Block
  weeks: WeekPlan[]
  tab: string
  onTab: (tab: string) => void
  templates: SessionTemplate[]
  notStarted: number
  onApply: () => void
  onDelete: (layout: NamedLayout) => Promise<void>
}

/** Which session goes on which day and slot: per week type, and in each named layout (PLAN-6). */
function Layouts({ block, weeks, tab, onTab, templates, notStarted, onApply, onDelete }: LayoutsProps) {
  const [changed, setChanged] = useState(false)
  const layouts: WeekLayouts = block.layouts ?? {}
  const named = block.namedLayouts ?? []
  const current = named.find((l) => l.id === tab)
  const type: WeekType = current ? 'normal' : WEEK_TYPES.includes(tab as WeekType) ? (tab as WeekType) : 'normal'
  const followsTraining = !current && type === 'deload' && !layouts.deload
  const entries = current?.entries ?? layouts[type] ?? (type === 'deload' ? layouts.normal : undefined) ?? []
  const byId = new Map(templates.map((t) => [t.id, t]))
  const pickable = templates.filter((t) => !t.archived)
  const label = current?.name ?? WEEK_TYPE_LABEL[type]
  const following = current ? weeks.filter((w) => namedLayoutOf(block, w)?.id === current.id).map((w) => w.weekNo) : []

  async function setEntries(next: LayoutEntry[] | undefined) {
    if (current) {
      await updateNamedLayout(block.id, current.id, { entries: next ?? [] })
    } else {
      const all: WeekLayouts = { ...layouts }
      if (next) all[type] = next
      else delete all[type]
      await updateBlock(block.id, { layouts: all })
    }
    setChanged(true)
  }

  async function add() {
    const names = new Set(named.map((l) => l.name))
    let n = named.length + 1
    while (names.has(`Layout ${n}`)) n++
    onTab(await addNamedLayout(block.id, `Layout ${n}`))
  }

  async function remove(layout: NamedLayout) {
    const ok = await confirmAction(`Delete ${layout.name}? Its weeks go back to the Training layout.`, { confirmLabel: 'Delete', danger: true })
    if (!ok) return
    await onDelete(layout)
    onTab('normal')
  }

  return (
    <div className="card block-layouts">
      <div className="segmented segmented--small layout-tabs" role="tablist" aria-label="Layouts">
        {WEEK_TYPES.map((t) => (
          <button
            key={t}
            role="tab"
            className={`segmented__button${!current && type === t ? ' segmented__button--on' : ''}`}
            aria-selected={!current && type === t}
            onClick={() => onTab(t)}
          >
            {WEEK_TYPE_LABEL[t]}
          </button>
        ))}
        {named.map((l) => (
          <button
            key={l.id}
            role="tab"
            className={`segmented__button${current?.id === l.id ? ' segmented__button--on' : ''}`}
            aria-selected={current?.id === l.id}
            onClick={() => onTab(l.id)}
          >
            {l.name}
          </button>
        ))}
        <button className="segmented__button layout-tabs__add" onClick={add}>
          <Icon name="plus" size={14} />
          Layout
        </button>
      </div>
      {current && (
        <div className="layout-named">
          <label className="field">
            <span>Name</span>
            <TextInput label="Layout name" value={current.name} onChange={(v) => v && updateNamedLayout(block.id, current.id, { name: v })} />
          </label>
          <p className="muted">
            {following.length ? `Followed by ${weekRange(following)}.` : 'No weeks follow it yet: choose it for a week above, or apply a pattern.'}
          </p>
        </div>
      )}
      {!current && type === 'deload' && (
        <label className="check">
          <input
            type="checkbox"
            checked={followsTraining}
            onChange={(e) => setEntries(e.target.checked ? undefined : [...(layouts.normal ?? [])])}
          />
          Same as Training
        </label>
      )}
      <ol className="plain-list layout-grid" aria-label={`${label} layout`}>
        {DAYS.map((day, d) => (
          <li key={day} className="layout-day">
            <span className="label layout-day__name">{day}</span>
            {SLOTS.map((slot) => {
              const here = entries.filter((e) => e.day === d && e.slot === slot)
              return (
                <div key={slot} className="layout-slot">
                  <span className="layout-slot__label">{slot.toUpperCase()}</span>
                  {here.map((e, i) => {
                    const t = byId.get(e.templateId)
                    return (
                      <span key={`${e.templateId}-${i}`} className={`layout-chip layout-chip--${t?.kind ?? 'gym'}`}>
                        {t?.name ?? 'Unknown'}
                        {!followsTraining && (
                          <button
                            className="layout-chip__x"
                            aria-label={`Remove ${t?.name ?? 'session'} from ${day} ${slot.toUpperCase()}`}
                            onClick={() => setEntries(entries.filter((x) => x !== e))}
                          >
                            <Icon name="x" size={12} />
                          </button>
                        )}
                      </span>
                    )
                  })}
                  {!followsTraining && (
                    <select
                      className="layout-slot__add"
                      aria-label={`Add a session on ${day} ${slot.toUpperCase()}`}
                      value=""
                      onChange={(e) => e.target.value && setEntries([...entries, { day: d, slot, templateId: e.target.value }])}
                    >
                      <option value="">+</option>
                      {pickable.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )
            })}
          </li>
        ))}
      </ol>
      <div className="button-row">
        <button className={`button${changed ? ' button--primary' : ''}`} disabled={notStarted === 0} onClick={onApply}>
          Update {notStarted} Week{notStarted === 1 ? '' : 's'} Not Started
        </button>
        {current && (
          <button className="button" onClick={() => remove(current)}>
            Delete Layout
          </button>
        )}
      </div>
      <p className="muted">
        Each Training week follows the Training layout unless you choose another for it. New weeks follow these layouts. Weeks already
        planned change only when you update them; sessions logged, skipped, moved or changed stay.
      </p>
    </div>
  )
}
