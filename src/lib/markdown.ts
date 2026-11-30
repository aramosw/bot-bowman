// Parses the little Markdown the coach writes into blocks (components/Markdown.tsx draws them).

export type MdBlock = { kind: 'p'; lines: string[] } | { kind: 'h'; text: string } | { kind: 'ul' | 'ol'; items: string[] }

export function parseBlocks(text: string): MdBlock[] {
  const blocks: MdBlock[] = []
  for (const raw of text.replace(/\r\n/g, '\n').split('\n')) {
    const line = raw.trimEnd()
    const last = blocks.at(-1)
    const heading = /^#{1,4}\s+(.*)$/.exec(line)
    const bullet = /^\s*[-*•]\s+(.*)$/.exec(line)
    const numbered = /^\s*\d+[.)]\s+(.*)$/.exec(line)
    if (!line.trim()) blocks.push({ kind: 'p', lines: [] })
    else if (heading) blocks.push({ kind: 'h', text: heading[1] })
    else if (bullet || numbered) {
      const kind = bullet ? 'ul' : 'ol'
      const item = (bullet ?? numbered)![1]
      if (last?.kind === kind) last.items.push(item)
      else blocks.push({ kind, items: [item] })
    } else if (last?.kind === 'p') last.lines.push(line)
    else blocks.push({ kind: 'p', lines: [line] })
  }
  return blocks.filter((b) => b.kind !== 'p' || b.lines.length > 0)
}
