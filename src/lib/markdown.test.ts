import { describe, expect, it } from 'vitest'
import { parseBlocks } from './markdown'

describe('parseBlocks', () => {
  it('groups paragraphs, headings and lists', () => {
    const blocks = parseBlocks('Good work.\nKeep going.\n\n## Next week\n- Rest more\n- Eat\n\n1. How was it?\n2. Any pain?')
    expect(blocks).toEqual([
      { kind: 'p', lines: ['Good work.', 'Keep going.'] },
      { kind: 'h', text: 'Next week' },
      { kind: 'ul', items: ['Rest more', 'Eat'] },
      { kind: 'ol', items: ['How was it?', 'Any pain?'] },
    ])
  })
})
