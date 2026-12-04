// The raw-value View: every Heap object of the Structure as text, one block per object (DESIGN.md section 7;
// ticket 11). The fallback for anything without a better View. Blocks are keyed by Heap object id.
import type { RawBody } from '../structures/cards'
import { RAW_BLOCK_GAP, RAW_LINE_HEIGHT, TRANSITION_MS } from '../structures/layout'

const TRANSITION = `transform ${TRANSITION_MS}ms, opacity ${TRANSITION_MS}ms`

// `highlight` is the node the pointer is on in a Chip elsewhere (ticket 17): its block gets a thick outline.
export function RawView({ body, highlight }: { body: RawBody; highlight: number | null }) {
  return (
    <div className="flex flex-col font-mono text-sm" style={{ gap: RAW_BLOCK_GAP, lineHeight: `${RAW_LINE_HEIGHT}px` }}>
      {body.blocks.map((block) => (
        <div
          key={block.id}
          data-testid="raw-block"
          data-id={block.id}
          data-highlight={block.id === highlight ? 'true' : undefined}
          style={{ transition: TRANSITION, outline: block.id === highlight ? '3px solid #4f46e5' : undefined, outlineOffset: 2 }}
        >
          {block.lines.map((line, i) => (
            <div key={i} className={i === 0 ? 'font-semibold' : 'text-neutral-700 dark:text-neutral-300'}>
              {line}
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}
