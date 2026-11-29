import { describe, expect, it } from 'vitest'
import { geminiAttempts, geminiBody, geminiProvider, readGemini, turns } from './providers'

const req = {
  model: 'gemini-3.8-flash',
  system: ['You are the coach.', 'Keep it short.'],
  context: '{"today":"2026-12-09"}',
  task: 'Ask 2 questions.',
  history: [
    { role: 'user' as const, content: 'Felt flat.' },
    { role: 'user' as const, content: 'Slept badly.' },
    { role: 'assistant' as const, content: '{"reply":"Noted"}' },
  ],
  schema: { type: 'object' },
  effort: 'low' as const,
}

describe('coach providers', () => {
  it('merges turns of the same role and ends on the athlete', () => {
    const t = turns(req)
    expect(t.map((x) => x.role)).toEqual(['user', 'assistant', 'user'])
    expect(t[0].texts).toEqual(['<context>\n{"today":"2026-12-09"}\n</context>', 'Ask 2 questions.', 'Felt flat.', 'Slept badly.'])
    expect(t[2].texts).toEqual(['Ask 2 questions.'])
  })

  it('builds a Gemini request with a JSON schema and thinking level', () => {
    const b = geminiBody(req)
    expect(b.systemInstruction.parts).toEqual([{ text: 'You are the coach.' }, { text: 'Keep it short.' }])
    expect(b.contents.map((c) => c.role)).toEqual(['user', 'model', 'user'])
    expect(b.generationConfig).toMatchObject({ responseMimeType: 'application/json', responseJsonSchema: { type: 'object' }, thinkingConfig: { thinkingLevel: 'LOW' } })
  })

  it('reads a Gemini reply, its usage and refusals', () => {
    const ok = readGemini('gemini-3.8-flash', {
      candidates: [{ content: { parts: [{ text: 'thinking…', thought: true }, { text: '{"reply":"Hi"}' }] }, finishReason: 'STOP' }],
      usageMetadata: { promptTokenCount: 1000, cachedContentTokenCount: 400, candidatesTokenCount: 50, thoughtsTokenCount: 200 },
    })
    expect(ok).toEqual({ outcome: 'ok', text: '{"reply":"Hi"}', model: 'gemini-3.8-flash', usage: { input: 600, output: 250, cacheRead: 400, cacheWrite: 0 } })
    expect(readGemini('m', { candidates: [{ finishReason: 'SAFETY' }] }).outcome).toBe('refusal')
    expect(readGemini('m', { promptFeedback: { blockReason: 'OTHER' } }).outcome).toBe('refusal')
    expect(readGemini('m', { candidates: [{ finishReason: 'MAX_TOKENS' }] }).outcome).toBe('max_tokens')
  })

  it('retries an overloaded model, then falls back', async () => {
    expect(geminiAttempts('gemini-3.8-flash', ['gemini-3.8-flash', 'gemini-3.5-flash-lite'])).toEqual(['gemini-3.8-flash', 'gemini-3.8-flash', 'gemini-3.5-flash-lite'])
    const asked: string[] = []
    const ok = { candidates: [{ content: { parts: [{ text: '{"reply":"Hi"}' }] }, finishReason: 'STOP' }] }
    const fetchFn = async (url: string) => {
      asked.push(url.split('/models/')[1].split(':')[0])
      return asked.length < 3 ? new Response('{"error":{"code":503}}', { status: 503 }) : new Response(JSON.stringify(ok), { status: 200 })
    }
    const p = geminiProvider('k', ['gemini-3.8-flash', 'gemini-3.5-flash-lite'], fetchFn, async () => {})
    const r = await p.complete(req)
    expect(asked).toEqual(['gemini-3.8-flash', 'gemini-3.8-flash', 'gemini-3.5-flash-lite'])
    expect(r).toMatchObject({ outcome: 'ok', model: 'gemini-3.5-flash-lite', text: '{"reply":"Hi"}' })
  })

  it('reports busy when every attempt is overloaded, and stops on other errors', async () => {
    const busy = geminiProvider('k', ['gemini-3.5-flash-lite'], async () => new Response('busy', { status: 503 }), async () => {})
    expect((await busy.complete(req)).outcome).toBe('busy')
    let calls = 0
    const bad = geminiProvider('k', ['gemini-3.5-flash-lite'], async () => (calls++, new Response('bad', { status: 400 })), async () => {})
    expect((await bad.complete(req)).outcome).toBe('error')
    expect(calls).toBe(1)
  })
})
