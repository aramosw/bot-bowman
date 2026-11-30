// Supabase Edge Function `coach` (SPEC §9.1, D5, D16, D17). A stateless proxy: checks the caller,
// checks this month's spend against the cap (COACH-7), adds the system prompt, calls the chosen
// provider with a structured output, records the usage and returns the JSON. The client builds the
// context packet and stores conversations and proposals itself.
// Secrets (set by the user): GEMINI_API_KEY and/or ANTHROPIC_API_KEY. Optional: COACH_MAX_GBP
// (default 20), COACH_DEFAULT_PROVIDER, GEMINI_TIER ("free" by default: nothing billed).
// SUPABASE_URL and the project's keys are provided by Supabase.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { claudeProvider } from './claude.ts'
import { canSpend, capGbp, costUsd, gbpRate, MODELS, monthKey, pickModel, type ProviderId } from './cost.ts'
import { EFFORT, MODE_TASK, SCHEMA, SYSTEM_PROMPT, type Mode } from './prompt.ts'
import { geminiProvider, type Provider } from './providers.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

interface Body {
  mode: Mode
  /** The context packet as JSON text (src/lib/coachContext.ts). */
  context: string
  /** The conversation so far, oldest first. */
  messages?: Array<{ role: 'user' | 'assistant'; content: string }>
}

/** The project's publishable key: the new key list if Supabase provides it, else the legacy anon key. */
function publishableKey(): string | undefined {
  const list = Deno.env.get('SUPABASE_PUBLISHABLE_KEYS')
  if (list) {
    try {
      const first = Object.values(JSON.parse(list) as Record<string, string>)[0]
      if (first) return first
    } catch {
      // fall through
    }
  }
  return Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ?? Deno.env.get('SUPABASE_ANON_KEY')
}

/** The user's choice, else the preset, else the provider whose key is set (Gemini first while it's free). */
function chooseProvider(setting?: string): ProviderId {
  if (setting === 'claude' || setting === 'gemini') return setting
  const preset = Deno.env.get('COACH_DEFAULT_PROVIDER')
  if (preset === 'claude' || preset === 'gemini') return preset
  return Deno.env.get('GEMINI_API_KEY') ? 'gemini' : 'claude'
}

function providerFor(id: ProviderId): Provider | undefined {
  const key = Deno.env.get(id === 'gemini' ? 'GEMINI_API_KEY' : 'ANTHROPIC_API_KEY')
  if (!key) return undefined
  return id === 'gemini' ? geminiProvider(key, MODELS.gemini) : claudeProvider(key)
}

const OUTCOME_ERROR = {
  refusal: ['The coach declined this request.', 422],
  max_tokens: ['The coach’s reply was cut off.', 502],
  busy: ['The coach’s model is busy right now (high demand or a rate limit). Try again in a minute or two.', 503],
  auth: ['The coach’s API key was refused.', 502],
  error: ['The coach failed.', 502],
} as const

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405)

  const auth = req.headers.get('Authorization') ?? ''
  const url = Deno.env.get('SUPABASE_URL')
  const key = publishableKey()
  if (!url || !key) return json({ error: 'The coach function is missing its Supabase settings.' }, 500)

  // A client acting as the caller, so row-level security applies to every read and write.
  const supabase = createClient(url, key, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } })
  const { data: userData, error: userError } = await supabase.auth.getUser(auth.replace(/^Bearer\s+/i, ''))
  if (userError || !userData.user) return json({ error: 'Sign in to use the coach.' }, 401)

  let body: Body
  try {
    body = (await req.json()) as Body
  } catch {
    return json({ error: 'Bad request.' }, 400)
  }
  if (!['questions', 'proposals', 'chat'].includes(body.mode) || typeof body.context !== 'string') return json({ error: 'Bad request.' }, 400)
  if (body.context.length > 400_000) return json({ error: 'The context is too large.' }, 413)

  // Only accounts granted coach access may spend on the coach (AUTH-8); the row can't be self-granted.
  const { data: access, error: accessError } = await supabase.from('coach_access').select('active').maybeSingle()
  if (accessError) return json({ error: 'Could not check coach access.' }, 500)
  if (!access?.active) return json({ error: 'The coach isn’t available on this account yet.', locked: true }, 403)

  const { data: settingsRow } = await supabase.from('settings').select('coach').eq('id', 'settings').eq('deleted', false).maybeSingle()
  const coach = (settingsRow?.coach ?? {}) as { provider?: string; model?: string; capGbp?: number; usdToGbp?: number; instructions?: string }
  const providerId = chooseProvider(coach.provider)
  const provider = providerFor(providerId)
  if (!provider) return json({ error: `No API key is set for ${providerId === 'gemini' ? 'Gemini' : 'Claude'} yet.` }, 503)
  const model = pickModel(providerId, coach.model)
  const freeTier = providerId === 'gemini' && (Deno.env.get('GEMINI_TIER') ?? 'free') === 'free'

  const ceiling = Number(Deno.env.get('COACH_MAX_GBP') ?? 20)
  const cap = capGbp(coach.capGbp, Number.isFinite(ceiling) && ceiling > 0 ? ceiling : 20)
  const rate = gbpRate(coach.usdToGbp)
  const month = monthKey(new Date())
  const { data: usageRows, error: usageError } = await supabase.from('coach_usage').select('cost_gbp').eq('month', month)
  if (usageError) return json({ error: 'Could not read this month’s coach spend.' }, 500)
  const spent = (usageRows ?? []).reduce((sum, r) => sum + Number(r.cost_gbp ?? 0), 0)
  if (!canSpend(spent, cap)) return json({ error: 'Monthly coach budget reached.', spentGbp: spent, capGbp: cap }, 402)

  const system = [SYSTEM_PROMPT]
  if (coach.instructions?.trim()) system.push(`The athlete's instructions for you:\n${coach.instructions.trim()}`)

  const result = await provider.complete({
    model,
    system,
    context: body.context,
    task: MODE_TASK[body.mode],
    history: body.messages ?? [],
    schema: SCHEMA[body.mode],
    effort: EFFORT[body.mode],
  })

  const usd = costUsd(result.model, result.usage, freeTier)
  const gbp = usd * rate
  if (result.usage.input || result.usage.output) {
    await supabase.from('coach_usage').insert({
      month,
      provider: providerId,
      model: result.model,
      mode: body.mode,
      input_tokens: result.usage.input,
      output_tokens: result.usage.output,
      cache_read_tokens: result.usage.cacheRead,
      cache_write_tokens: result.usage.cacheWrite,
      cost_usd: usd,
      cost_gbp: gbp,
    })
  }
  const spend = { provider: providerId, model: result.model, freeTier, costGbp: gbp, spentGbp: spent + gbp, capGbp: cap }

  if (result.outcome !== 'ok') {
    const [message, status] = OUTCOME_ERROR[result.outcome]
    if (result.detail) console.error(`coach ${providerId} ${result.outcome}: ${result.detail}`)
    return json({ error: message, ...spend }, status)
  }
  try {
    return json({ output: JSON.parse(result.text ?? ''), ...spend })
  } catch {
    return json({ error: 'The coach’s reply could not be read.', ...spend }, 502)
  }
})
