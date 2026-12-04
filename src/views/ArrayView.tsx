// The array View: one row of cells per root list, wrapping after CELLS_PER_ROW (DESIGN.md sections 6, 7 and 10; tickets
// 11 and 12). Index Labels sit under their cell, a ghost cell is drawn just past the end, and an index beyond an end
// is a Label at that edge. Reads are a solid outline, writes a dashed one, slice bands a thick top edge: the three
// differ by outline style, not only colour. Rows are keyed by Heap object id and fade and slide in 250 ms.
import type { ArrayBody, ArrayRow } from '../structures/cards'
import { CELLS_PER_ROW, CELL_BOX_HEIGHT, CELL_HEIGHT, CELL_WIDTH, LABEL_LINE_HEIGHT, ROW_GAP, TRANSITION_MS } from '../structures/layout'
import type { IndexLabel } from '../structures/labels'

const TRANSITION = `transform ${TRANSITION_MS}ms, opacity ${TRANSITION_MS}ms`
const READ_OUTLINE = '2px solid #2563eb'
const WRITE_OUTLINE = '2px dashed #dc2626'
// A band is an inset edge: a border shorthand here would reset the ghost cell's dashed border (React clears it).
const BAND_EDGE = 'inset 0 4px 0 #d97706'

function ArrayRowView({ row }: { row: ArrayRow }) {
  const ghost = row.labels.some((label) => label.cell === row.count)
  // Slots are the cells drawn: the items (and their marker), plus the ghost cell past the end when a Label is on it.
  const slots = Math.max(row.cells.length, ghost ? row.count + 1 : 0, 1)
  const width = Math.min(slots, CELLS_PER_ROW) * CELL_WIDTH
  const labelsAt = (i: number): IndexLabel[] => row.labels.filter((label) => label.cell === i)
  const edgeLabels = row.labels.filter((label) => label.edge !== undefined)
  // An empty list shows one placeholder cell, unless a Label marks its ghost cell.
  const placeholder = row.cells.length === 0 && !ghost

  return (
    <div className="flex flex-col">
      <div
        data-testid="array-row"
        data-id={row.id}
        className="flex flex-wrap"
        style={{ width, transition: TRANSITION }}
      >
        {Array.from({ length: slots }, (_, i) => {
          const isGhost = i >= row.cells.length && !placeholder
          const text = row.cells[i] ?? ''
          const read = row.reads.includes(i)
          const written = row.writes.includes(i)
          const band = row.bands.some((b) => i >= b.from && i < b.to)
          const outline = written ? WRITE_OUTLINE : read ? READ_OUTLINE : undefined
          return (
            <div key={i} className="flex flex-col items-center" style={{ width: CELL_WIDTH, height: CELL_HEIGHT }}>
              <div
                data-testid={isGhost ? 'ghost-cell' : 'cell'}
                data-index={i}
                data-read={read ? 'true' : undefined}
                data-written={written ? 'true' : undefined}
                data-band={band ? 'true' : undefined}
                title={text}
                className="flex items-center justify-center overflow-hidden rounded border border-neutral-400 bg-white px-1 font-mono text-sm dark:border-neutral-600 dark:bg-neutral-900"
                style={{
                  width: CELL_WIDTH - 4,
                  height: CELL_BOX_HEIGHT,
                  borderStyle: isGhost ? 'dashed' : undefined,
                  boxShadow: band ? BAND_EDGE : undefined,
                  outline,
                  outlineOffset: 2,
                  opacity: isGhost ? 0.5 : 1,
                }}
              >
                <span className="truncate">{placeholder ? 'empty' : text}</span>
              </div>
              <div className="flex w-full flex-col items-center overflow-hidden" style={{ height: LABEL_LINE_HEIGHT }}>
                {labelsAt(i).map((label) => (
                  <span key={label.name} data-testid="index-label" className="truncate text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                    {label.text}
                  </span>
                ))}
              </div>
            </div>
          )
        })}
      </div>
      {edgeLabels.map((label) => (
        <div
          key={label.name}
          data-testid="edge-label"
          data-edge={label.edge}
          className={`text-xs font-semibold text-indigo-700 dark:text-indigo-300 ${label.edge === 'end' ? 'text-right' : 'text-left'}`}
          style={{ width, marginTop: ROW_GAP / 2 }}
        >
          {label.text}
        </div>
      ))}
    </div>
  )
}

export function ArrayView({ body }: { body: ArrayBody }) {
  return (
    <div className="flex flex-col" style={{ gap: ROW_GAP }}>
      {body.rows.map((row) => (
        <ArrayRowView key={row.id} row={row} />
      ))}
    </div>
  )
}
