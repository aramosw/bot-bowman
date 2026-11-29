// Claude adapter for the coach (Anthropic API through the official SDK).
import Anthropic from 'npm:@anthropic-ai/sdk'
import type { Usage } from './cost.ts'
import { NO_USAGE, turns, type Outcome, type Provider } from './providers.ts'

export function claudeProvider(apiKey: string): Provider {
  const client = new Anthropic({ apiKey })
  return {
    async complete(req) {
      const system: Anthropic.Beta.BetaTextBlockParam[] = req.system.map((text, i) =>
        i === 0 ? { type: 'text', text, cache_control: { type: 'ephemeral' } } : { type: 'text', text },
      )
      const messages: Anthropic.Beta.BetaMessageParam[] = turns(req).map((t, i) => ({
        role: t.role,
        content: t.texts.map((text, j): Anthropic.Beta.BetaTextBlockParam =>
          i === 0 && j === 0 ? { type: 'text', text, cache_control: { type: 'ephemeral' } } : { type: 'text', text },
        ),
      }))
      try {
        const stream = client.beta.messages.stream({
          model: req.model,
          max_tokens: 16000,
          betas: ['server-side-fallback-2026-07-01'],
          fallbacks: 'default',
          thinking: { type: 'adaptive' },
          output_config: { effort: req.effort, format: { type: 'json_schema', schema: req.schema } },
          system,
          messages,
        } as Anthropic.Beta.MessageCreateParamsStreaming)
        const m = await stream.finalMessage()
        const usage: Usage = {
          input: m.usage.input_tokens ?? 0,
          output: m.usage.output_tokens ?? 0,
          cacheRead: m.usage.cache_read_input_tokens ?? 0,
          cacheWrite: m.usage.cache_creation_input_tokens ?? 0,
        }
        const text = m.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('')
        const outcome: Outcome = m.stop_reason === 'refusal' ? 'refusal' : m.stop_reason === 'max_tokens' ? 'max_tokens' : 'ok'
        return { outcome, text, model: m.model, usage }
      } catch (e) {
        if (e instanceof Anthropic.RateLimitError) return { outcome: 'busy', model: req.model, usage: NO_USAGE }
        if (e instanceof Anthropic.AuthenticationError) return { outcome: 'auth', model: req.model, usage: NO_USAGE }
        if (e instanceof Anthropic.APIError) return { outcome: 'error', model: req.model, usage: NO_USAGE, detail: String(e.status) }
        return { outcome: 'error', model: req.model, usage: NO_USAGE }
      }
    },
  }
}

