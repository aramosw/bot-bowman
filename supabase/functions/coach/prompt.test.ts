import { describe, expect, it } from 'vitest'
import { CHANGE_KINDS } from '../../../src/lib/proposals'
import { SCHEMA } from './prompt'

/** Every object in the schema, depth first. */
function objects(node: unknown, out: Array<Record<string, unknown>> = []): Array<Record<string, unknown>> {
  if (Array.isArray(node)) node.forEach((n) => objects(n, out))
  else if (node && typeof node === 'object') {
    const o = node as Record<string, unknown>
    if (o.type === 'object') out.push(o)
    Object.values(o).forEach((v) => objects(v, out))
  }
  return out
}

describe('coach output schemas', () => {
  it('close every object, as structured outputs require', () => {
    for (const schema of Object.values(SCHEMA)) {
      for (const o of objects(schema)) expect(o.additionalProperties).toBe(false)
    }
  })

  it('offer the change kinds the app can apply (plan drafts come later)', () => {
    const kinds = objects(SCHEMA.proposals)
      .map((o) => (o.properties as Record<string, { enum?: string[] }> | undefined)?.kind?.enum?.[0])
      .filter(Boolean)
    expect(kinds.sort()).toEqual(CHANGE_KINDS.filter((k) => k !== 'plan_draft').sort())
  })
})
