// Model providers for the coach (D16): Claude (Anthropic API) and Gemini (Google AI). Each takes the
// same request and returns the reply text with normalised usage, so the rest of the function, the
// spend cap and the client don't depend on the provider. No npm imports here, so Vitest can test it;
// the Claude adapter (which needs the Anthropic SDK) is in claude.ts.
import type { Usage } from './cost.ts'

export interface CompletionRequest {
  model: string
  /** System prompt blocks: the fixed prompt first (cached), then the athlete's instructions. */
  system: string[]
  /** The context packet, sent first so it can be cached. */
  context: string
  /** What this call is for (MODE_TASK). */
  task: string
  /** The conversation so far, oldest first. */
  history: Array<{ role: 'user' | 'assistant'; content: string }>
  schema: Record<string, unknown>
  effort: 'low' | 'medium'
}

export type Outcome = 'ok' | 'refusal' | 'max_tokens' | 'busy' | 'auth' | 'error'

export interface Completion {
  outcome: Outcome
  text?: string
  /** The model that answered (a fallback may differ from the one asked). */
  model: string
  usage: Usage
  detail?: string
}

export interface Provider {
  complete(req: CompletionRequest): Promise<Completion>
}

export const NO_USAGE: Usage = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }

/** Merges consecutive turns of the same role and makes sure the last turn is the athlete's. */
export function turns(req: Pick<CompletionRequest, 'context' | 'task' | 'history'>): Array<{ role: 'user' | 'assistant'; texts: string[] }> {
  const out: Array<{ role: 'user' | 'assistant'; texts: string[] }> = [{ role: 'user', texts: [`<context>\n${req.context}\n</context>`, req.task] }]
  for (const m of req.history) {
    if (typeof m.content !== 'string' || !m.content.trim() || (m.role !== 'user' && m.role !== 'assistant')) continue
    const last = out[out.length - 1]
    if (last.role === m.role) last.texts.push(m.content)
    else out.push({ role: m.role, texts: [m.content] })
  }
  if (out[out.length - 1].role !== 'user') out.push({ role: 'user', texts: [req.task] })
  return out
}

interface GeminiResponse {
  candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> }; finishReason?: string }>
  promptFeedback?: { blockReason?: string }
  usageMetadata?: { promptTokenCount?: number; cachedContentTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number }
}

const GEMINI_BLOCKED = ['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII', 'RECITATION']

/** Reads a generateContent response into a completion. Exported for tests. */
export function readGemini(model: string, data: GeminiResponse): Completion {
  const meta = data.usageMetadata ?? {}
  const cached = meta.cachedContentTokenCount ?? 0
  const usage: Usage = {
    input: Math.max(0, (meta.promptTokenCount ?? 0) - cached),
    output: (meta.candidatesTokenCount ?? 0) + (meta.thoughtsTokenCount ?? 0),
    cacheRead: cached,
    cacheWrite: 0,
  }
  const candidate = data.candidates?.[0]
  if (data.promptFeedback?.blockReason || GEMINI_BLOCKED.includes(candidate?.finishReason ?? '')) return { outcome: 'refusal', model, usage }
  if (candidate?.finishReason === 'MAX_TOKENS') return { outcome: 'max_tokens', model, usage }
  const text = (candidate?.content?.parts ?? [])
    .filter((p) => !p.thought && p.text)
    .map((p) => p.text)
    .join('')
  return { outcome: 'ok', text, model, usage }
}

/** The generateContent body for a request. Exported for tests. */
export function geminiBody(req: CompletionRequest) {
  return {
    systemInstruction: { parts: req.system.map((text) => ({ text })) },
    contents: turns(req).map((t) => ({ role: t.role === 'assistant' ? 'model' : 'user', parts: t.texts.map((text) => ({ text })) })),
    generationConfig: {
      responseMimeType: 'application/json',
      responseJsonSchema: req.schema,
      maxOutputTokens: 16000,
      thinkingConfig: { thinkingLevel: req.effort === 'low' ? 'LOW' : 'MEDIUM' },
    },
  }
}

/** HTTP statuses Gemini uses when a model is overloaded or rate limited: worth a retry. */
const GEMINI_RETRY = [429, 500, 503, 504]

/**
 * The models to try, in order: the chosen one twice (free-tier models are often briefly overloaded,
 * "high demand" 503s), then each fallback once.
 */
export function geminiAttempts(model: string, fallbacks: string[]): string[] {
  return [model, model, ...fallbacks.filter((m) => m !== model)]
}

type Fetch = (url: string, init: RequestInit) => Promise<Response>

export function geminiProvider(
  apiKey: string,
  fallbacks: string[] = [],
  fetchFn: Fetch = fetch,
  wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms)),
): Provider {
  async function once(req: CompletionRequest, model: string): Promise<{ result?: Completion; retry: boolean }> {
    let res: Response
    try {
      res = await fetchFn(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify(geminiBody(req)),
      })
    } catch {
      return { retry: true }
    }
    if (GEMINI_RETRY.includes(res.status)) return { retry: true, result: { outcome: 'busy', model, usage: NO_USAGE, detail: `${res.status} ${(await res.text()).slice(0, 200)}` } }
    if (res.status === 401 || res.status === 403) return { retry: false, result: { outcome: 'auth', model, usage: NO_USAGE } }
    if (!res.ok) return { retry: false, result: { outcome: 'error', model, usage: NO_USAGE, detail: `${res.status} ${(await res.text()).slice(0, 300)}` } }
    return { retry: false, result: readGemini(model, (await res.json()) as GeminiResponse) }
  }

  return {
    async complete(req) {
      let last: Completion = { outcome: 'error', model: req.model, usage: NO_USAGE }
      const attempts = geminiAttempts(req.model, fallbacks)
      for (let i = 0; i < attempts.length; i++) {
        if (i > 0) await wait(i === 1 ? 1500 : 500)
        const { result, retry } = await once(req, attempts[i])
        if (result) last = result
        if (!retry) return last
      }
      return last.outcome === 'error' ? last : { ...last, outcome: 'busy' }
    },
  }
}
