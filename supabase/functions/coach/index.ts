// Supabase Edge Function `coach` (SPEC §9.1, D5, D16, D17). A stateless proxy: checks the caller,
// checks this month's spend against the cap (COACH-7), adds the system prompt, calls the model with
// a structured output, records the usage and returns the JSON. The client builds the context packet
// and stores conversations and proposals itself. Secrets: ANTHROPIC_API_KEY (set by the user);
// optional COACH_MAX_GBP (default 20). SUPABASE_URL and the project's keys are provided by Supabase.
import Anthropic from 'npm:@anthropic-ai/sdk'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { canSpend, capGbp, costUsd, DEFAULT_MODEL, gbpRate, MODELS, monthKey } from './cost.ts'
import { EFFORT, MODE_TASK, SCHEMA, SYSTEM_PROMPT, type Mode } from './prompt.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

interface Body {
  mode: Mode
  /** The context packet as JSON text (lib/coachContext.ts). */
  context: string
  /** The conversation so far, oldest first; the last is the athlete's. */
  messages?: Array<{ role: 'user' | 'assistant'; content: string }>
}

/** The project's publishable key: the new key list if Supabase provides it, else the legacy anon key. */
function publishableKey(): string | undefined {
  const list = Deno.env.get('SUPABASE_PUBLISHABLE_KEYS')
  if (list) {
    try {
      const parsed = JSON.parse(list) as Record<string, string>
      const first = Object.values(parsed)[0]
      if (first) return first
    } catch {
      // fall through
    }
  }
  return Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ?? Deno.env.get('SUPABASE_ANON_KEY')
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405)

  const auth = req.headers.get('Authorization') ?? ''
  const url = Deno.env.get('SUPABASE_URL')
  const key = publishableKey()
  const apiKey = Deno.env.get('ANTHROPIC_API_KEY')
  if (!url || !key) return json({ error: 'The coach function is missing its Supabase settings.' }, 500)
  if (!apiKey) return json({ error: 'No API key is set for the coach yet.' }, 503)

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

  const { data: settingsRow } = await supabase.from('settings').select('coach').eq('id', 'settings').eq('deleted', false).maybeSingle()
  const coach = (settingsRow?.coach ?? {}) as { model?: string; capGbp?: number; usdToGbp?: number; instructions?: string }
  const model = MODELS.includes(coach.model as (typeof MODELS)[number]) ? coach.model! : DEFAULT_MODEL
  const ceiling = Number(Deno.env.get('COACH_MAX_GBP') ?? 20)
  const cap = capGbp(coach.capGbp, Number.isFinite(ceiling) && ceiling > 0 ? ceiling : 20)
  const rate = gbpRate(coach.usdToGbp)
  const month = monthKey(new Date())

  const { data: usageRows, error: usageError } = await supabase.from('coach_usage').select('cost_gbp').eq('month', month)
  if (usageError) return json({ error: 'Could not read this month’s coach spend.' }, 500)
  const spent = (usageRows ?? []).reduce((sum, r) => sum + Number(r.cost_gbp ?? 0), 0)
  if (!canSpend(spent, cap)) return json({ error: 'Monthly coach budget reached.', spentGbp: spent, capGbp: cap }, 402)

  const system: Anthropic.Beta.BetaTextBlockParam[] = [{ type: 'text', text: SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } }]
  if (coach.instructions?.trim()) system.push({ type: 'text', text: `The athlete's instructions for you:\n${coach.instructions.trim()}` })

  const history = (body.messages ?? []).filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
  const messages: Anthropic.Beta.BetaMessageParam[] = [
    {
      role: 'user',
      content: [
        { type: 'text', text: `<context>\n${body.context}\n</context>`, cache_control: { type: 'ephemeral' } },
        { type: 'text', text: MODE_TASK[body.mode] },
      ],
    },
    ...history.map((m) => ({ role: m.role, content: m.content })),
  ]
  // The conversation must end on the athlete's turn.
  if (messages.at(-1)?.role !== 'user') messages.push({ role: 'user', content: MODE_TASK[body.mode] })

  const client = new Anthropic({ apiKey })
  let message: Anthropic.Beta.BetaMessage
  try {
    const stream = client.beta.messages.stream({
      model,
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      thinking: { type: 'adaptive' },
      output_config: { effort: EFFORT[body.mode], format: { type: 'json_schema', schema: SCHEMA[body.mode] } },
      system,
      messages,
    } as Anthropic.Beta.MessageCreateParamsStreaming)
    message = await stream.finalMessage()
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return json({ error: 'The coach is busy. Try again in a minute.' }, 429)
    if (e instanceof Anthropic.AuthenticationError) return json({ error: 'The coach’s API key was refused.' }, 502)
    if (e instanceof Anthropic.APIError) return json({ error: `The coach failed (${e.status}).` }, 502)
    return json({ error: 'The coach could not be reached.' }, 502)
  }

  const usd = costUsd(message.model, message.usage)
  const gbp = usd * rate
  await supabase.from('coach_usage').insert({
    month,
    provider: 'claude',
    model: message.model,
    mode: body.mode,
    input_tokens: message.usage.input_tokens ?? 0,
    output_tokens: message.usage.output_tokens ?? 0,
    cache_read_tokens: message.usage.cache_read_input_tokens ?? 0,
    cache_write_tokens: message.usage.cache_creation_input_tokens ?? 0,
    cost_usd: usd,
    cost_gbp: gbp,
  })
  const spend = { costGbp: gbp, spentGbp: spent + gbp, capGbp: cap, model: message.model }

  if (message.stop_reason === 'refusal') return json({ error: 'The coach declined this request.', ...spend }, 422)
  if (message.stop_reason === 'max_tokens') return json({ error: 'The coach’s reply was cut off.', ...spend }, 502)
  const text = message.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('')
  try {
    return json({ output: JSON.parse(text), ...spend })
  } catch {
    return json({ error: 'The coach’s reply could not be read.', ...spend }, 502)
  }
})
