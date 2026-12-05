// Card layout rules (DESIGN.md section 10, D26; ticket 11): sizes, the content maximum, and the order of Cards.
// Pure numbers in CSS pixels; the views draw with the same constants, so a Card never resizes while scrubbing.
import type { HeapObj } from '../trace/types'
import { stackHeight } from './tags'

// Decided in ticket 11 (DESIGN.md section 18): the content of a Card is at most this big, then it scrolls inside.
export const CARD_MAX_WIDTH = 800
export const CARD_MAX_HEIGHT = 480

export const CELL_WIDTH = 56 // one array cell with its gap
export const CELL_BOX_HEIGHT = 40 // the cell itself
export const LABEL_LINE_HEIGHT = 16 // the Index Labels under a cell (ticket 12)
export const CELL_HEIGHT = CELL_BOX_HEIGHT + LABEL_LINE_HEIGHT + 8 // a cell, its Label line and the gap below

// The room under a cell for a stack of `lines` Index Label tags (ticket 60, D83): one line is LABEL_LINE_HEIGHT.
export function labelArea(lines: number): number {
  return Math.max(LABEL_LINE_HEIGHT, stackHeight(lines))
}

// A cell, the room for `lines` stacked Index Labels under it, and the gap below (CELL_HEIGHT for one line).
export function cellHeight(lines = 1): number {
  return CELL_BOX_HEIGHT + labelArea(lines) + 8
}
export const CELLS_PER_ROW = Math.floor(CARD_MAX_WIDTH / CELL_WIDTH)
export const ROW_GAP = 8

// CSS transitions on elements keyed by Heap object id (DESIGN.md section 10, D44). No animation library.
// 250 ms until ticket 83 (D110) slowed the base speed to 0.7×: 250 / 0.7, rounded.
export const TRANSITION_MS = 357

export const RAW_WIDTH = 360
export const RAW_LINE_HEIGHT = 20
export const RAW_BLOCK_GAP = 8

export interface Size {
  readonly width: number
  readonly height: number
}

export const NO_SIZE: Size = { width: 0, height: 0 }

// An Index Label past either end of an array is drawn on a line under its row (ArrayView.tsx): a margin and one text line.
export const EDGE_LABEL_LINE = 20

// The content size of an array View with one row per root list, given each row's cell count.
// Cells wrap after CELLS_PER_ROW, so a row is at most CELLS_PER_ROW cells wide. `edgeLabels` reserves the line under each
// row for an out-of-range Label (ticket 53, D75); a program with Index bindings may draw one at any Step. `lines` is the most
// Index Labels one cell can stack (labelLinesOf, ticket 60).
export function arraySize(rowLengths: readonly number[], edgeLabels = false, lines = 1): Size {
  if (rowLengths.length === 0) return NO_SIZE
  let width = 0
  let height = 0
  for (const length of rowLengths) {
    const cells = Math.max(length, 1) // an empty list shows one placeholder cell
    width = Math.max(width, Math.min(cells, CELLS_PER_ROW) * CELL_WIDTH)
    height += Math.ceil(cells / CELLS_PER_ROW) * cellHeight(lines) + (edgeLabels ? EDGE_LABEL_LINE : 0)
  }
  height += (rowLengths.length - 1) * ROW_GAP
  return { width, height }
}

// Grid cells (ticket 21; DESIGN.md section 18): a square cell with a gap, a left gutter for row Labels and a line on top
// for column Labels. An empty grid keeps one placeholder cell, as an empty array does.
export const GRID_CELL = 40
export const GRID_GAP = 8
export const GRID_GUTTER = 32
export const GRID_LABEL_LINE = 16
const GRID_PITCH = GRID_CELL + GRID_GAP

// The content size of a grid with `rows` rows and `cols` columns (the widest row).
export function gridSize(rows: number, cols: number): Size {
  return {
    width: GRID_GUTTER + Math.max(cols, 1) * GRID_PITCH - GRID_GAP,
    height: GRID_LABEL_LINE + Math.max(rows, 1) * GRID_PITCH - GRID_GAP,
  }
}

// The number of text lines a Heap object takes in the raw View: a container is one line, an instance is a
// header line plus one line per attribute. Kept in step with the lines the raw View draws (cards.ts).
export function rawLineCount(obj: HeapObj): number {
  return obj.t === 'instance' ? 1 + Object.keys(obj.attrs).length : 1
}

// The content size of a raw View with one block per object, given each block's line count.
export function rawSize(blockLines: readonly number[]): Size {
  if (blockLines.length === 0) return NO_SIZE
  const lines = blockLines.reduce((sum, n) => sum + n, 0)
  return {
    width: RAW_WIDTH,
    height: lines * RAW_LINE_HEIGHT + (blockLines.length - 1) * RAW_BLOCK_GAP,
  }
}

// The largest of two sizes in each dimension: a Card's size is the largest state over the Trace.
export function maxSize(a: Size, b: Size): Size {
  return { width: Math.max(a.width, b.width), height: Math.max(a.height, b.height) }
}

// Clamps a content size to the Card maximum; anything bigger scrolls inside the Card.
export function clampContent(size: Size): Size {
  return {
    width: Math.min(size.width, CARD_MAX_WIDTH),
    height: Math.min(size.height, CARD_MAX_HEIGHT),
  }
}

// Which axes of an unclamped content size are over the Card maximum (ticket 57, D78). A Card scrolls on those axes only,
// so the Card body makes room for the scrollbar on the other axis (Canvas.tsx).
export function clampedAxes(size: Size): { readonly width: boolean; readonly height: boolean } {
  return { width: size.width > CARD_MAX_WIDTH, height: size.height > CARD_MAX_HEIGHT }
}

// Cards flow vertically: pinned first, then in order of first appearance, then by Structure index.
export function orderCards<T extends { pinned: boolean; appearsAt: number; index: number }>(cards: readonly T[]): T[] {
  return [...cards].sort(
    (a, b) =>
      Number(b.pinned) - Number(a.pinned) || a.appearsAt - b.appearsAt || a.index - b.index,
  )
}
