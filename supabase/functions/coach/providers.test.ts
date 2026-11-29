import { describe, expect, it } from 'vitest'
import { geminiBody, readGemini, turns } from './providers'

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
})
