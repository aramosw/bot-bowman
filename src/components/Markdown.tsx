// The little Markdown the coach writes: paragraphs, headings, bullet and numbered lists, bold, italics
// and code. Built as React elements, so nothing in a reply is ever treated as HTML.
import type { ReactNode } from 'react'
import { parseBlocks } from '../lib/markdown'

const INLINE = /(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\*[^*\s][^*]*\*|_[^_\s][^_]*_)/g

function inline(text: string): ReactNode[] {
  return text.split(INLINE).map((part, i) => {
    if (/^(\*\*|__).+\1$/.test(part)) return <strong key={i}>{part.slice(2, -2)}</strong>
    if (/^`.+`$/.test(part)) return <code key={i}>{part.slice(1, -1)}</code>
    if (/^([*_]).+\1$/.test(part)) return <em key={i}>{part.slice(1, -1)}</em>
    return part
  })
}

export function Markdown({ text }: { text: string }) {
  return (
    <div className="md">
      {parseBlocks(text).map((b, i) => {
        if (b.kind === 'h') return <h3 key={i}>{inline(b.text)}</h3>
        if (b.kind !== 'p') {
          const List = b.kind
          return <List key={i}>{b.items.map((it, j) => <li key={j}>{inline(it)}</li>)}</List>
        }
        return (
          <p key={i}>
            {b.lines.map((l, j) => (
              <span key={j}>
                {j > 0 && <br />}
                {inline(l)}
              </span>
            ))}
          </p>
        )
      })}
    </div>
  )
}
