// The queue View: one row per root, items left to right, the front (the first item, next to leave) on the left
// (DESIGN.md sections 6 and 7; ticket 14). Cells are fixed widths (containers.ts), keyed by Heap object id per row.
import type { SeqBody } from '../structures/cards'
import { ITEM_HEIGHT, LABEL_HEIGHT, QUEUE_CELL_WIDTH } from '../structures/containers'
import { ROW_GAP, TRANSITION_MS } from '../structures/layout'
import { InlineView } from './InlineView'

const TRANSITION = `transform ${TRANSITION_MS}ms, opacity ${TRANSITION_MS}ms`

export function QueueView({ body }: { body: SeqBody }) {
  return (
    <div className="flex flex-col" style={{ gap: ROW_GAP }}>
      {body.rows.map((row) => (
        <div key={row.id} data-testid="queue" data-id={row.id} className="flex items-start" style={{ transition: TRANSITION }}>
          {row.items.length === 0 && (
            <div
              className="flex items-center justify-center rounded-md border border-dashed border-neutral-400 text-sm text-neutral-500"
              style={{ width: QUEUE_CELL_WIDTH - 8, height: ITEM_HEIGHT }}
            >
              empty
            </div>
          )}
          {row.items.map((item, i) => {
            const last = i === row.items.length - 1
            return (
              <div
                key={i}
                data-testid="queue-cell"
                data-index={i}
                data-front={i === 0 ? 'true' : undefined}
                className="flex flex-col items-center"
                style={{ width: QUEUE_CELL_WIDTH }}
              >
                <div
                  className="flex items-center justify-center overflow-x-auto rounded-md border border-neutral-400 bg-white px-1 dark:border-neutral-600 dark:bg-neutral-900"
                  style={{ width: QUEUE_CELL_WIDTH - 8, height: ITEM_HEIGHT }}
                >
                  <InlineView value={item} />
                </div>
                <span className="text-xs text-neutral-500" style={{ height: LABEL_HEIGHT }}>
                  {i === 0 ? 'front' : last ? 'back' : ''}
                </span>
              </div>
            )
          })}
          {row.more > 0 && <span className="self-center text-xs text-neutral-500">…+{row.more}</span>}
        </div>
      ))}
    </div>
  )
}
