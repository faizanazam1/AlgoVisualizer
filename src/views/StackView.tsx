// The stack View: one column per root, items stacked upwards, the top (the last item) marked (DESIGN.md sections 6 and
// 7; ticket 14). Items are fixed boxes (containers.ts), keyed by position; the column is keyed by Heap object id.
import type { SeqBody } from '../structures/cards'
import { ITEM_GAP, ITEM_HEIGHT, STACK_WIDTH } from '../structures/containers'
import { ROW_GAP, TRANSITION_MS } from '../structures/layout'
import { InlineView } from './InlineView'

const TRANSITION = `transform ${TRANSITION_MS}ms, opacity ${TRANSITION_MS}ms`

export function StackView({ body }: { body: SeqBody }) {
  return (
    <div className="flex flex-col" style={{ gap: ROW_GAP }}>
      {body.rows.map((row) => (
        <div
          key={row.id}
          data-testid="stack"
          data-id={row.id}
          className="flex flex-col-reverse"
          style={{ width: STACK_WIDTH, gap: ITEM_GAP, transition: TRANSITION }}
        >
          {row.items.length === 0 && (
            <div
              data-testid="stack-empty"
              className="flex items-center justify-center rounded-md border border-dashed border-neutral-400 text-sm text-neutral-500"
              style={{ height: ITEM_HEIGHT }}
            >
              empty
            </div>
          )}
          {row.items.map((item, i) => {
            const top = i === row.items.length - 1
            return (
              <div key={i} className="flex items-center justify-between gap-2" style={{ height: ITEM_HEIGHT }}>
                <div
                  data-testid="stack-item"
                  data-index={i}
                  data-top={top ? 'true' : undefined}
                  className="flex h-full min-w-0 flex-1 items-center overflow-x-auto rounded-md border border-neutral-400 bg-white px-2 dark:border-neutral-600 dark:bg-neutral-900"
                  style={{ outline: top ? '2px solid #2563eb' : undefined, outlineOffset: 2 }}
                >
                  <InlineView value={item} />
                </div>
                {top && (
                  <span data-testid="stack-top" className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                    top
                  </span>
                )}
              </div>
            )
          })}
          {row.more > 0 && <div className="text-xs text-neutral-500">…+{row.more} not shown</div>}
        </div>
      ))}
    </div>
  )
}
