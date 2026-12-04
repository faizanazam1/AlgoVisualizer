// The set View: the items in the order they first appeared (the tracer keeps that order, D35), one row per root
// (DESIGN.md section 6; ticket 14). A removed item is simply absent from later Steps; nothing reorders.
import type { SeqBody } from '../structures/cards'
import { ITEM_HEIGHT, QUEUE_CELL_WIDTH } from '../structures/containers'
import { ROW_GAP, TRANSITION_MS } from '../structures/layout'
import { InlineView } from './InlineView'

const TRANSITION = `transform ${TRANSITION_MS}ms, opacity ${TRANSITION_MS}ms`

export function SetView({ body }: { body: SeqBody }) {
  return (
    <div className="flex flex-col" style={{ gap: ROW_GAP }}>
      {body.rows.map((row) => (
        <div key={row.id} data-testid="set" data-id={row.id} className="flex flex-wrap items-center gap-2" style={{ transition: TRANSITION }}>
          <span className="font-mono text-neutral-500">{'{'}</span>
          {row.items.length === 0 && <span className="text-sm text-neutral-500">empty</span>}
          {row.items.map((item, i) => (
            <span
              key={i}
              data-testid="set-item"
              data-index={i}
              className="flex items-center justify-center overflow-x-auto rounded-md border border-neutral-400 bg-white px-1 dark:border-neutral-600 dark:bg-neutral-900"
              style={{ minWidth: QUEUE_CELL_WIDTH - 8, height: ITEM_HEIGHT }}
            >
              <InlineView value={item} />
            </span>
          ))}
          {row.more > 0 && <span className="text-xs text-neutral-500">…+{row.more}</span>}
          <span className="font-mono text-neutral-500">{'}'}</span>
        </div>
      ))}
    </div>
  )
}
