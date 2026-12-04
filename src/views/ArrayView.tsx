// The array View: one row of cells per root list or indexed string, wrapping after CELLS_PER_ROW (DESIGN.md sections 6,
// 7 and 10; tickets 11, 12, 13, 20 and 60). Index Labels are tags stacked under their cell, a ghost cell is drawn just
// past the end, and an index beyond an end is a Label at that edge. Reads are a solid outline, writes a dashed one, slice bands a thick top
// edge, and sorted cells a shaded fill with a thick bottom edge: each differs by outline style, not only colour.
//
// Cells are placed absolutely, so a move is a transform change. A cell keeps the key of the cell it came from in the
// Step before (value-matched, ticket 20), so React moves the same element and its transform transitions: a value that
// slides keeps its element. A Step that is not the next one drawn (a scrub, a jump) gets fresh elements, which appear
// in place.
import { useLayoutEffect, useRef } from 'react'
import type { ArrayBody, ArrayRow } from '../structures/cards'
import { CELLS_PER_ROW, CELL_BOX_HEIGHT, CELL_WIDTH, cellHeight, labelArea, ROW_GAP, TRANSITION_MS } from '../structures/layout'
import { TAG_CLASS, TAG_GAP } from '../structures/tags'
import type { IndexLabel } from '../structures/labels'
import { ChipView } from './ChipView'

const TRANSITION = `transform ${TRANSITION_MS}ms, opacity ${TRANSITION_MS}ms`
export const READ_OUTLINE = '2px solid #2563eb'
export const WRITE_OUTLINE = '2px dashed #dc2626'
// A band is an inset edge: a border shorthand here would reset the ghost cell's dashed border (React clears it).
export const BAND_EDGE = 'inset 0 4px 0 #d97706'
// A sorted cell has a thick bottom edge as well as its shading (ticket 20).
export const SORTED_EDGE = 'inset 0 -4px 0 #059669'
// A cell the pointer is on, in a heap, is ringed; its tree node is ringed too (ticket 19).
const HOVER_RING = '0 0 0 3px #2563eb'

// The element keys of a row's item cells, from the Step the row was last drawn at.
interface Drawn {
  readonly step: number
  readonly keys: readonly string[]
}

let freshKeys = 0

// The key of each item cell (ticket 20): the key of its source cell when the row was last drawn at the Step before this one,
// otherwise a new key.
export function cellKeys(row: ArrayRow, drawn: Drawn | null): string[] {
  if (drawn !== null && drawn.step === row.step) return [...drawn.keys]
  const keyed = drawn !== null && row.previous !== null && drawn.step === row.previous
  return Array.from({ length: row.count }, (_, j) => {
    const source = keyed ? row.from[j] : -1
    if (source >= 0 && source < drawn!.keys.length) return drawn!.keys[source]
    freshKeys += 1
    return `cell-${freshKeys}`
  })
}

// `hovered` and `onHover` let a heap link a cell to its tree node (ticket 19). They are optional: the array View has neither.
export function ArrayRowView({
  row,
  hovered = null,
  onHover,
}: {
  row: ArrayRow
  hovered?: number | null
  onHover?: (index: number | null) => void
}) {
  const drawn = useRef<Drawn | null>(null)
  const keys = cellKeys(row, drawn.current)
  useLayoutEffect(() => {
    drawn.current = { step: row.step, keys }
  })

  const ghost = row.labels.some((label) => label.cell === row.count)
  // Slots are the cells drawn: the items (and their marker), plus the ghost cell past the end when a Label is on it.
  const slots = Math.max(row.cells.length, ghost ? row.count + 1 : 0, 1)
  const width = Math.min(slots, CELLS_PER_ROW) * CELL_WIDTH
  const pitch = cellHeight(row.lines)
  const height = Math.ceil(slots / CELLS_PER_ROW) * pitch
  const labelsAt = (i: number): IndexLabel[] => row.labels.filter((label) => label.cell === i)
  const edgeLabels = row.labels.filter((label) => label.edge !== undefined)
  // An empty list shows one placeholder cell, unless a Label marks its ghost cell.
  const placeholder = row.cells.length === 0 && !ghost

  return (
    <div className="flex flex-col">
      <div data-testid="array-row" data-id={row.id} className="relative" style={{ width, height }}>
        {Array.from({ length: slots }, (_, i) => {
          const isGhost = i >= row.cells.length && !placeholder
          const isItem = i < row.count
          const key = isItem ? keys[i] : isGhost ? 'ghost' : 'more'
          const text = row.cells[i] ?? ''
          const read = row.reads.includes(i)
          const written = row.writes.includes(i)
          const band = row.bands.some((b) => i >= b.from && i < b.to)
          const sorted = row.sorted.includes(i)
          const outline = written ? WRITE_OUTLINE : read ? READ_OUTLINE : undefined
          const shadows = [band ? BAND_EDGE : null, sorted ? SORTED_EDGE : null, hovered === i ? HOVER_RING : null].filter(Boolean)
          return (
            <div
              key={key}
              data-slot={i}
              className="absolute flex flex-col items-center"
              style={{
                left: (i % CELLS_PER_ROW) * CELL_WIDTH,
                top: Math.floor(i / CELLS_PER_ROW) * pitch,
                width: CELL_WIDTH,
                height: pitch,
                transition: TRANSITION,
              }}
            >
              <div
                data-testid={isGhost ? 'ghost-cell' : 'cell'}
                data-index={i}
                data-hover={hovered === i ? 'true' : undefined}
                onMouseEnter={onHover && isItem ? () => onHover(i) : undefined}
                onMouseLeave={onHover && isItem ? () => onHover(null) : undefined}
                // A tap or the keyboard does what hover does (ticket 28): the cell takes focus.
                tabIndex={onHover && isItem ? 0 : undefined}
                role={onHover && isItem ? 'button' : undefined}
                aria-label={onHover && isItem ? `Item ${i}: ${text}` : undefined}
                onFocus={onHover && isItem ? () => onHover(i) : undefined}
                onBlur={onHover && isItem ? () => onHover(null) : undefined}
                data-from={isItem && row.previous !== null ? row.from[i] : undefined}
                data-read={read ? 'true' : undefined}
                data-written={written ? 'true' : undefined}
                data-band={band ? 'true' : undefined}
                data-sorted={sorted ? 'true' : undefined}
                title={text}
                className={`flex items-center justify-center overflow-hidden rounded-md border border-neutral-400 px-1 font-mono text-sm dark:border-neutral-600 ${
                  sorted ? 'bg-emerald-100 dark:bg-emerald-900' : 'bg-white dark:bg-neutral-900'
                }`}
                style={{
                  width: CELL_WIDTH - 4,
                  height: CELL_BOX_HEIGHT,
                  borderStyle: isGhost ? 'dashed' : undefined,
                  boxShadow: shadows.length > 0 ? shadows.join(', ') : undefined,
                  outline,
                  outlineOffset: 2,
                  opacity: isGhost ? 0.5 : 1,
                }}
              >
                {!placeholder && isItem && row.chipIds[i] !== null ? (
                  <ChipView id={row.chipIds[i]!} text={text} />
                ) : (
                  <span className="truncate">{placeholder ? 'empty' : text}</span>
                )}
              </div>
              <div className="flex w-full flex-col items-center" style={{ height: labelArea(row.lines), gap: TAG_GAP }}>
                {labelsAt(i).map((label) => (
                  <span key={label.name} data-testid="index-label" className={TAG_CLASS}>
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
