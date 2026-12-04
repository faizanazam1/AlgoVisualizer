// The grid View (DESIGN.md sections 6, 7 and 10; tickets 21 and 22): a table of cells with its row Labels on the left edge
// and its column Labels on top (D37). A read cell has a solid outline, a written cell a dashed one (as the array View,
// D18: colour is not the only signal). The visited overlay (ticket 22) shades a cell with a diagonal pattern; a queued
// or stacked pair has a dotted outline and its place in the queue as a number.
import type { GridBody, GridOverlay } from '../structures/grid'
import { GRID_CELL, GRID_GAP, GRID_GUTTER, GRID_LABEL_LINE, gridSize } from '../structures/layout'

const PITCH = GRID_CELL + GRID_GAP
const READ_OUTLINE = '2px solid #2563eb'
const WRITE_OUTLINE = '2px dashed #dc2626'
export const VISITED_FILL = 'repeating-linear-gradient(45deg, rgba(5, 150, 105, 0.45) 0 4px, transparent 4px 8px)'
export const QUEUED_BORDER = '2px dotted #7c3aed'

// The Labels that sit on one row or column, joined where several name it (`r, i`).
function groupLabels(labels: GridBody['rowLabels']): Map<number, string> {
  const grouped = new Map<number, string[]>()
  for (const label of labels) grouped.set(label.at, [...(grouped.get(label.at) ?? []), label.text])
  return new Map([...grouped].map(([at, texts]) => [at, texts.join(', ')]))
}

function overlaysAt(overlays: readonly GridOverlay[], row: number, col: number): GridOverlay[] {
  return overlays.filter((overlay) => overlay.row === row && overlay.col === col)
}

export function GridView({ body }: { body: GridBody }) {
  if (body.rowCount === 0) {
    return (
      <div data-testid="grid-empty" className="font-mono text-sm text-neutral-500">
        empty
      </div>
    )
  }
  const { width, height } = gridSize(body.rowCount, body.colCount)
  const rowText = groupLabels(body.rowLabels)
  const colText = groupLabels(body.colLabels)
  return (
    <div className="flex flex-col">
      <div data-testid="grid" className="relative" style={{ width, height }}>
        {[...colText].map(([col, text]) => (
          <span
            key={`col-${col}`}
            data-testid="grid-col-label"
            data-col={col}
            className="absolute truncate text-center text-xs font-semibold text-indigo-700 dark:text-indigo-300"
            style={{ left: GRID_GUTTER + col * PITCH, top: 0, width: GRID_CELL, height: GRID_LABEL_LINE }}
          >
            {text}
          </span>
        ))}
        {[...rowText].map(([row, text]) => (
          <span
            key={`row-${row}`}
            data-testid="grid-row-label"
            data-row={row}
            className="absolute truncate pr-1 text-right text-xs font-semibold text-indigo-700 dark:text-indigo-300"
            style={{ left: 0, top: GRID_LABEL_LINE + row * PITCH, width: GRID_GUTTER - 4, height: GRID_CELL, lineHeight: `${GRID_CELL}px` }}
          >
            {text}
          </span>
        ))}
        {body.cells.flatMap((cells, r) =>
          cells.map((text, c) => {
            const read = body.reads.some(([row, col]) => row === r && col === c)
            const written = body.writes.some(([row, col]) => row === r && col === c)
            const here = overlaysAt(body.overlays, r, c)
            const visited = here.some((overlay) => overlay.kind === 'visited')
            const queued = here.find((overlay) => overlay.kind === 'queued')
            const outline = written ? WRITE_OUTLINE : read ? READ_OUTLINE : undefined
            return (
              <div
                key={`${r},${c}`}
                data-testid="grid-cell"
                data-row={r}
                data-col={c}
                data-read={read ? 'true' : undefined}
                data-written={written ? 'true' : undefined}
                data-visited={visited ? 'true' : undefined}
                data-queued={queued ? String(queued.order) : undefined}
                title={text}
                className="absolute flex items-center justify-center overflow-hidden rounded-md border border-neutral-400 bg-white px-1 font-mono text-sm dark:border-neutral-600 dark:bg-neutral-900"
                style={{
                  left: GRID_GUTTER + c * PITCH,
                  top: GRID_LABEL_LINE + r * PITCH,
                  width: GRID_CELL,
                  height: GRID_CELL,
                  outline,
                  outlineOffset: 2,
                  backgroundImage: visited ? VISITED_FILL : undefined,
                  border: queued ? QUEUED_BORDER : undefined,
                }}
              >
                <span className="truncate">{text}</span>
                {queued && (
                  <span
                    data-testid="grid-overlay-order"
                    className="absolute -right-1 -top-1 rounded-full bg-violet-700 px-1 text-[10px] leading-4 text-white"
                  >
                    {queued.order}
                  </span>
                )}
              </div>
            )
          }),
        )}
      </div>
      {body.edges.map((text) => (
        <div key={text} data-testid="grid-edge-label" className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
          {text}
        </div>
      ))}
    </div>
  )
}
