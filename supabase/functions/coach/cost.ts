// Price and spend-cap maths for the coach (COACH-7, D4). Plain TypeScript with no Deno or Node
// imports, so the function and Vitest share it. Prices are USD per million tokens from the
// claude-api skill's table (cached 3 Nov 2026); check them when changing models.

export interface Price {
  input: number
  output: number
  cacheRead: number
  /** 5-minute cache writes cost 1.25 × input. */
  cacheWrite: number
}

const p = (input: number, output: number, cacheRead: number): Price => ({ input, output, cacheRead, cacheWrite: input * 1.25 })

export const PRICES: Record<string, Price> = {
  'claude-sonnet-5-5': p(2, 10, 0.1),
  'claude-opus-5-5': p(4, 20, 0.2),
  // Possible server-side fallback targets.
  'claude-sonnet-5': p(2, 10, 0.2),
  'claude-opus-5': p(5, 25, 0.5),
  'claude-opus-4-8': p(5, 25, 0.5),
}

/** Models the user can pick in Settings. */
export const MODELS = ['claude-sonnet-5-5', 'claude-opus-5-5'] as const
export const DEFAULT_MODEL = 'claude-sonnet-5-5'

/** An unknown model is costed at the highest price, so the cap still holds. */
const UNKNOWN: Price = p(10, 50, 1)

export interface Usage {
  input_tokens?: number | null
  output_tokens?: number | null
  cache_read_input_tokens?: number | null
  cache_creation_input_tokens?: number | null
}

export function costUsd(model: string, usage: Usage): number {
  const price = PRICES[model] ?? UNKNOWN
  const n = (v?: number | null) => v ?? 0
  return (
    (n(usage.input_tokens) * price.input +
      n(usage.output_tokens) * price.output +
      n(usage.cache_read_input_tokens) * price.cacheRead +
      n(usage.cache_creation_input_tokens) * price.cacheWrite) /
    1_000_000
  )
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
