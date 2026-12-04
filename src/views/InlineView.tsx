// A value drawn inside a container View (DESIGN.md section 5, D28; ticket 14): plain text, or a container drawn as a
// mini View, nested up to two levels (the cards' Inline model decides what is drawn; this only draws it).
import type { Inline } from '../structures/cards'

const CHIP = 'flex shrink-0 items-center rounded border border-neutral-400 px-1 font-mono text-xs dark:border-neutral-600'
const BRACKETS: Record<'list' | 'deque' | 'set', [string, string]> = {
  list: ['[', ']'],
  deque: ['deque([', '])'],
  set: ['{', '}'],
}

export function InlineView({ value }: { value: Inline }) {
  if (value.kind === 'text') {
    return <span className="whitespace-nowrap font-mono text-sm">{value.text}</span>
  }
  if (value.kind === 'seq') {
    const [open, close] = BRACKETS[value.type]
    return (
      <span data-testid="inline-seq" data-type={value.type} className="inline-flex items-center gap-1 whitespace-nowrap">
        <span className="text-xs text-neutral-500">{open}</span>
        {value.items.map((item, i) => (
          <span key={i} data-testid="inline-item" className={CHIP}>
            <InlineView value={item} />
          </span>
        ))}
        {value.more > 0 && <span className="text-xs text-neutral-500">…+{value.more}</span>}
        <span className="text-xs text-neutral-500">{close}</span>
      </span>
    )
  }
  return (
    <span data-testid="inline-map" className="inline-flex flex-col gap-0.5">
      {value.entries.map((entry, i) => (
        <span key={i} className="inline-flex items-center gap-1">
          <span className="font-mono text-xs">{entry.key}:</span>
          <InlineView value={entry.value} />
        </span>
      ))}
      {value.more > 0 && <span className="text-xs text-neutral-500">…+{value.more}</span>}
    </span>
  )
}
