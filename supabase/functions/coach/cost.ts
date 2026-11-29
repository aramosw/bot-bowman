// Price and spend-cap maths for the coach (COACH-7, D4). Plain TypeScript with no Deno or Node
// imports, so the function and Vitest share it. Prices are USD per million tokens: Claude from the
// claude-api skill's table (cached 3 Nov 2026), Gemini from Google's pricing page (read 29 Nov 2026).
// Check them when changing models.

export type ProviderId = 'claude' | 'gemini'

export interface Price {
  input: number
  output: number
  cacheRead: number
  cacheWrite: number
}

/** Claude 5-minute cache writes cost 1.25 × input. */
const claude = (input: number, output: number, cacheRead: number): Price => ({ input, output, cacheRead, cacheWrite: input * 1.25 })

export const PRICES: Record<string, Price> = {
  'claude-sonnet-5-5': claude(2, 10, 0.1),
  'claude-opus-5-5': claude(4, 20, 0.2),
  // Cache read assumed at 0.1 × input [J]; the skill's table lists input and output only.
  'claude-haiku-5-5': claude(0.1, 0.5, 0.01),
  // Possible server-side fallback targets.
  'claude-sonnet-5': claude(2, 10, 0.2),
  'claude-opus-5': claude(5, 25, 0.5),
  'claude-opus-4-8': claude(5, 25, 0.5),
  // Paid tier. gemini-3.8-flash doubles to $1.50 / $7.50 on 1 Jan 2027. Output includes thinking.
  'gemini-3.8-flash': { input: 0.75, output: 3.75, cacheRead: 0.075, cacheWrite: 0.75 },
  'gemini-3.5-flash-lite': { input: 0.3, output: 2.5, cacheRead: 0.03, cacheWrite: 0.3 },
}

/** Models the user can pick in Settings, per provider; the first is the default. */
export const MODELS: Record<ProviderId, string[]> = {
  claude: ['claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-opus-5-5'],
  gemini: ['gemini-3.8-flash', 'gemini-3.5-flash-lite'],
}

export function pickModel(provider: ProviderId, setting?: string): string {
  return setting && MODELS[provider].includes(setting) ? setting : MODELS[provider][0]
}

/** An unknown model is costed at the highest price, so the cap still holds. */
const UNKNOWN: Price = claude(10, 50, 1)

/** Token counts, normalised across providers. `input` excludes cache reads and writes. */
export interface Usage {
  input: number
  output: number
  cacheRead: number
  cacheWrite: number
}

/** Cost of one call. On Gemini's free tier nothing is billed, so it costs nothing. */
export function costUsd(model: string, usage: Usage, freeTier = false): number {
  if (freeTier) return 0
  const price = PRICES[model] ?? UNKNOWN
  return (usage.input * price.input + usage.output * price.output + usage.cacheRead * price.cacheRead + usage.cacheWrite * price.cacheWrite) / 1_000_000
}

/** "2026-12" for the month in Europe/London (D7). */
export function monthKey(at: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit' }).formatToParts(at)
  const get = (t: string) => parts.find((x) => x.type === t)?.value
  return `${get('year')}-${get('month')}`
}

/** Stop this close to the cap, since one call's cost is only known afterwards. */
export const CAP_MARGIN_GBP = 0.25

/** The cap in force: the user's setting, never above the function's ceiling (D4). */
export function capGbp(setting: number | undefined, ceiling: number): number {
  const s = setting !== undefined && Number.isFinite(setting) && setting > 0 ? setting : ceiling
  return Math.min(s, ceiling)
}

/** £ per $1; until the user sets it, $1 counts as £1 (more than it is worth, so the cap holds). */
export function gbpRate(setting: number | undefined): number {
  return setting !== undefined && Number.isFinite(setting) && setting > 0 && setting <= 2 ? setting : 1
}

export function canSpend(spentGbp: number, cap: number): boolean {
  return spentGbp < cap - CAP_MARGIN_GBP
}
