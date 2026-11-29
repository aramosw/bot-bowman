import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { MODELS, type ProviderId } from '../../supabase/functions/coach/cost'
import { coachIsFake } from '../coach/client'
import { useCoachSpend } from '../coach/useCoachSpend'
import { db } from '../db/db'
import { SETTINGS_ID, updateSettings } from '../db/settings'
import type { CoachSettings as Coach } from '../db/types'
import type { AuthState } from '../hooks/useAuth'
import { NumberInput } from './inputs'

const PROVIDER_LABEL: Record<ProviderId, string> = { gemini: 'Gemini (Free Tier)', claude: 'Claude' }

const MODEL_LABEL: Record<string, string> = {
  'gemini-3.8-flash': 'Gemini 3.8 Flash',
  'gemini-3.5-flash-lite': 'Gemini 3.5 Flash-Lite',
  'claude-sonnet-5-5': 'Claude Sonnet 5.5',
  'claude-haiku-5-5': 'Claude Haiku 5.5',
  'claude-opus-5-5': 'Claude Opus 5.5',
}

const gbp = (n: number) => `£${n.toFixed(2)}`

/** COACH-7, D16, D17: provider, model, monthly cap, rate, profile and instructions; this month's spend. */
export function CoachSettings({ auth }: { auth: AuthState }) {
  const row = useLiveQuery(async () => (await db.settings.get(SETTINGS_ID)) ?? null, [])
  const spend = useCoachSpend(auth.status === 'signed-in')
  if (row === undefined) return <p className="muted">Loading…</p>
  const coach: Coach = row?.coach ?? {}
  const provider: ProviderId = coach.provider ?? 'gemini'
  const set = (changes: Partial<Coach>) => updateSettings({ coach: { ...coach, ...changes } })
  const cap = coach.capGbp ?? 20
  const model = coach.model && MODELS[provider].includes(coach.model) ? coach.model : MODELS[provider][0]

  return (
    <div className="card coach-settings">
      {coachIsFake && <p className="banner">The fake coach is on: replies are canned and nothing is sent.</p>}
      <div className="field">
        <span>Provider</span>
        <div className="segmented" role="group" aria-label="Coach provider">
          {(Object.keys(PROVIDER_LABEL) as ProviderId[]).map((p) => (
            <button
              key={p}
              className={`segmented__button${p === provider ? ' segmented__button--on' : ''}`}
              aria-pressed={p === provider}
              onClick={() => set({ provider: p, model: MODELS[p][0] })}
            >
              {PROVIDER_LABEL[p]}
            </button>
          ))}
        </div>
      </div>
      <p className="muted">
        {provider === 'gemini'
          ? 'Free tier: nothing is billed, but Google uses what you send to improve its products. Switch to Claude to keep it private.'
          : 'Pay as you go on your Anthropic key. Set a monthly limit on the key in the Anthropic Console as well.'}
      </p>
      <label className="field">
        <span>Model</span>
        <select className="input" value={model} onChange={(e) => set({ model: e.target.value })}>
          {MODELS[provider].map((m) => (
            <option key={m} value={m}>
              {MODEL_LABEL[m] ?? m}
            </option>
          ))}
        </select>
      </label>
      <div className="field-grid field-grid--2">
        <label className="field">
          <span>Monthly Cap (£)</span>
          <NumberInput
            label="Monthly cap in pounds"
            placeholder="20"
            decimal
            value={coach.capGbp}
            onChange={(capGbp) => set({ capGbp: capGbp === undefined ? undefined : Math.min(capGbp, 20) })}
          />
        </label>
        <label className="field">
          <span>£ per $1</span>
          <NumberInput label="Pounds per dollar" placeholder="1.00" decimal value={coach.usdToGbp} onChange={(usdToGbp) => set({ usdToGbp })} />
        </label>
      </div>
      <p className="muted">
        This Month:{' '}
        {spend.status === 'ok'
          ? `${gbp(spend.spentGbp)} of ${gbp(cap)} · ${spend.calls} call${spend.calls === 1 ? '' : 's'}`
          : spend.status === 'loading'
            ? 'Loading…'
            : spend.reason}
      </p>
      <TextArea
        label="Athlete Profile"
        hint="Age, background, events, injuries, equipment: what the coach should know about you."
        value={coach.profile}
        onSave={(profile) => set({ profile })}
      />
      <TextArea
        label="Coach Instructions"
        hint="Added to the coach's instructions, e.g. how blunt to be or what to focus on."
        value={coach.instructions}
        onSave={(instructions) => set({ instructions })}
      />
    </div>
  )
}

function TextArea({ label, hint, value, onSave }: { label: string; hint: string; value?: string; onSave: (v: string | undefined) => void }) {
  const [text, setText] = useState(value ?? '')
  return (
    <label className="field">
      <span>{label}</span>
      <textarea
        className="input coach-settings__text"
        rows={4}
        placeholder={hint}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => text !== (value ?? '') && onSave(text.trim() || undefined)}
      />
    </label>
  )
}
