// The array View: one row of cells per root list, wrapping after CELLS_PER_ROW (DESIGN.md section 7; ticket 11).
// Rows are keyed by Heap object id and fade and slide in 250 ms (layout.ts sizes the same cells).
import type { ArrayBody } from '../structures/cards'
import { CELLS_PER_ROW, CELL_HEIGHT, CELL_WIDTH, ROW_GAP, TRANSITION_MS } from '../structures/layout'

const TRANSITION = `transform ${TRANSITION_MS}ms, opacity ${TRANSITION_MS}ms`

export function ArrayView({ body }: { body: ArrayBody }) {
  return (
    <div className="flex flex-col" style={{ gap: ROW_GAP }}>
      {body.rows.map((row) => {
        const cells = row.cells.length === 0 ? [''] : row.cells
        const width = Math.min(cells.length, CELLS_PER_ROW) * CELL_WIDTH
        return (
          <div
            key={row.id}
            data-testid="array-row"
            data-id={row.id}
            className="flex flex-wrap"
            style={{ width, transition: TRANSITION }}
          >
            {cells.map((text, i) => (
              <div
                key={i}
                data-testid="cell"
                data-index={i}
                title={text}
                className="flex items-center justify-center overflow-hidden rounded border border-neutral-400 bg-white px-1 font-mono text-sm dark:border-neutral-600 dark:bg-neutral-900"
                style={{ width: CELL_WIDTH - 4, height: CELL_HEIGHT - 8, marginRight: 4, marginBottom: 8 }}
              >
                <span className="truncate">{row.cells.length === 0 ? 'empty' : text}</span>
              </div>
            ))}
          </div>
        )
      })}
    </div>
  )
}
