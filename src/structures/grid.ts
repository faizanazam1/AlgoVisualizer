// Grids (DESIGN.md sections 6, 7 and 10; tickets 21 and 22; D58 to D60). Pure shape rules: which Heap objects are a
// grid at one Step, its cells, and the int-pair items of a set, queue or stack that can be drawn on a grid as the
// visited overlay. The Labels, reads and writes of a grid are in gridMarks.ts. Python records facts only; this file
// decides (ADR-0003).
import type { HeapObj, Value } from '../trace/types'
import { gridSize, type Size } from './layout'

// How a grid is drawn from its root: a list of lists (rows are Heap lists), a list of same-length tuples (rows are
// tuple values), or a dict whose keys are (row, column) pairs of non-negative ints (missing keys are empty cells).
export type GridKind = 'list' | 'tuple' | 'dict'

export interface GridMatrix {
  readonly kind: GridKind
  // cells[r][c]: the value at row r, column c. A dict's missing key is undefined. Rows may be ragged (lists).
  readonly cells: readonly (readonly (Value | undefined)[])[]
  // The Heap id of each row of a list of lists (null otherwise). A row's writes are found through it.
  readonly rowIds: readonly (number | null)[]
  // The widest row, which is the number of columns drawn.
  readonly cols: number
}

// A grid of more cells than this is not drawn as one (a dict with keys far apart would make a huge table).
export const GRID_MAX_CELLS = 10_000

const PRIMITIVE_KINDS: ReadonlySet<Value['k']> = new Set(['prim', 'big', 'float'])

function isPrimitive(value: Value): boolean {
  return PRIMITIVE_KINDS.has(value.k)
}

// A non-negative int: the only index a grid's dict key or pair may hold (a negative index is not drawn).
function gridIndex(value: Value): number | null {
  return value.k === 'prim' && typeof value.v === 'number' && Number.isInteger(value.v) && value.v >= 0 ? value.v : null
}

function matrix(kind: GridKind, cells: (Value | undefined)[][], rowIds: (number | null)[]): GridMatrix {
  return { kind, cells, rowIds, cols: cells.reduce((widest, row) => Math.max(widest, row.length), 0) }
}

function listMatrix(items: readonly Value[], heap: ReadonlyMap<number, HeapObj>): GridMatrix | null {
  if (items.length === 0) return matrix('list', [], [])
  if (items.every((item) => item.k === 'ref')) {
    const cells: Value[][] = []
    const rowIds: number[] = []
    for (const item of items) {
      if (item.k !== 'ref') return null
      const row = heap.get(item.id)
      if (row?.t !== 'list' || !row.items.every(isPrimitive)) return null
      cells.push(row.items)
      rowIds.push(item.id)
    }
    return matrix('list', cells, rowIds)
  }
  if (items.every((item) => item.k === 'tuple')) {
    // A list of same-length tuples of primitives: one row per tuple (the tuples are inline values, not Heap objects).
    const width = items[0].k === 'tuple' ? items[0].items.length : 0
    if (width === 0) return null
    for (const item of items) {
      if (item.k !== 'tuple' || item.items.length !== width || !item.items.every(isPrimitive)) return null
    }
    return matrix('tuple', items.map((item) => (item.k === 'tuple' ? item.items : [])), items.map(() => null))
  }
  return null
}

function dictMatrix(entries: readonly [Value, Value][]): GridMatrix | null {
  if (entries.length === 0) return matrix('dict', [], [])
  const placed: [number, number, Value][] = []
  for (const [key, value] of entries) {
    if (key.k !== 'tuple' || key.items.length !== 2) return null
    const r = gridIndex(key.items[0])
    const c = gridIndex(key.items[1])
    if (r === null || c === null) return null
    placed.push([r, c, value])
  }
  const rows = Math.max(...placed.map(([r]) => r)) + 1
  const cols = Math.max(...placed.map(([, c]) => c)) + 1
  if (rows * cols > GRID_MAX_CELLS) return null
  const cells: (Value | undefined)[][] = Array.from({ length: rows }, () => new Array<Value | undefined>(cols).fill(undefined))
  for (const [r, c, value] of placed) cells[r][c] = value
  return matrix('dict', cells, new Array<number | null>(rows).fill(null))
}

// The grid a Heap object is, when it is drawn as one: a list whose items are all lists of primitives (ragged rows
// allowed), or all same-length tuples of primitives; or a dict whose keys are all (row, column) pairs. Null otherwise.
// An empty list is an empty grid, so `dp = []` is a grid from its first Step (ticket 21).
export function gridMatrixOf(obj: HeapObj, heap: ReadonlyMap<number, HeapObj>): GridMatrix | null {
  if (obj.t === 'list') return listMatrix(obj.items, heap)
  if (obj.t === 'dict') return dictMatrix(obj.entries)
  return null
}

// The grid drawn for one Structure's roots at a Step: the one root that is a grid. A grid is still being built while its
// rows are not yet linked to it (`rows = []`, then `row = [1]`, then `rows.append(row)`), so the other roots may be rows
// that are not grids themselves; two roots that are grids have no single grid to draw.
export function gridMatrixAt(roots: readonly number[], heap: ReadonlyMap<number, HeapObj>): GridMatrix | null {
  const grids = roots.flatMap((id) => {
    const obj = heap.get(id)
    const grid = obj ? gridMatrixOf(obj, heap) : null
    return grid === null ? [] : [grid]
  })
  return grids.length === 1 ? grids[0] : null
}

// Whether a Structure's members at one Step are a grid. A dict grid is one dict root with (row, column) keys. A list grid
// has an outer list that is a grid, and every other member is a row of primitives (a row not yet linked to the outer
// list counts, since membership is worked out over the whole Trace, D25). A list of lists with a deeper level is not.
export function gridFits(members: readonly HeapObj[], roots: readonly HeapObj[], heap: ReadonlyMap<number, HeapObj>): boolean {
  if (members.some((m) => m.t === 'dict')) {
    return roots.length === 1 && gridMatrixOf(roots[0], heap)?.kind === 'dict' && members.every((m) => m.t !== 'instance')
  }
  if (!members.every((m) => m.t === 'list')) return false
  const isGrid = (m: HeapObj) => gridMatrixOf(m, heap) !== null
  return members.some(isGrid) && members.every((m) => isGrid(m) || (m.t === 'list' && m.items.every(isPrimitive)))
}

// The number of columns of a dict drawn as an array (ticket 21, D59): every key a non-negative int, cell i holds key i.
// Null when a key is not such an int. An empty dict has no cells.
export function intKeyCells(obj: HeapObj): number | null {
  if (obj.t !== 'dict') return null
  let top = -1
  for (const [key] of obj.entries) {
    const i = key.k === 'prim' ? gridIndex(key) : null
    if (i === null) return null
    top = Math.max(top, i)
  }
  return top + 1
}

// Whether a Structure's members at one Step are an int-keyed dict drawn as an array (D59).
export function intKeysFit(members: readonly HeapObj[], roots: readonly HeapObj[]): boolean {
  return roots.length === 1 && intKeyCells(roots[0]) !== null && members.every((m) => m.t !== 'instance')
}

// The content size of a grid's matrix: one cell per row and column, plus `ghost` rows and columns past the end for an Index
// Label that sits on the end (placeLabel puts a value equal to the length there; ticket 53, D75).
export function gridSizeOf(grid: GridMatrix, ghost = 0): Size {
  return gridSize(grid.cells.length + ghost, grid.cols + ghost)
}

// Whether a cell is inside a grid: a row that exists, and a column inside that row (ragged rows have their own width).
export function inGrid(grid: GridMatrix, r: number, c: number): boolean {
  return r >= 0 && c >= 0 && r < grid.cells.length && c < grid.cells[r].length
}

// The (row, column) of a set, queue or stack item that is a pair of ints, or null.
export function pairOf(value: Value): [number, number] | null {
  if (value.k !== 'tuple' || value.items.length !== 2) return null
  const [a, b] = value.items
  if (a.k !== 'prim' || b.k !== 'prim' || typeof a.v !== 'number' || typeof b.v !== 'number') return null
  if (!Number.isInteger(a.v) || !Number.isInteger(b.v)) return null
  return [a.v, b.v]
}

// The pairs of a set, queue or stack (in its order), or null when it is another kind or holds a non-pair (ticket 22).
export function pairItemsOf(obj: HeapObj): [number, number][] | null {
  if (obj.t !== 'set' && obj.t !== 'deque' && obj.t !== 'list') return null
  const pairs: [number, number][] = []
  for (const item of obj.items) {
    const pair = pairOf(item)
    if (pair === null) return null
    pairs.push(pair)
  }
  return pairs
}

// The grid a pair structure can overlay (ticket 22): every pair is a cell of the grid, at this Step.
export function pairsInside(pairs: readonly [number, number][], grid: GridMatrix): boolean {
  return pairs.every(([r, c]) => inGrid(grid, r, c))
}

// The body of a grid Card, as the views draw it (tickets 21 and 22). Cells are text; the Labels are placed by gridMarks.ts.
export interface GridLabel {
  // The row (for a row Label) or the column the Label is on.
  readonly at: number
  readonly text: string
}

// One cell of the visited overlay or a queued pair (ticket 22). `order` is the item's place in the set or queue (from 1).
export interface GridOverlay {
  readonly row: number
  readonly col: number
  readonly kind: 'visited' | 'queued'
  readonly order: number
  // The identity key of the Structure the pair belongs to.
  readonly key: string
}

export interface GridBody {
  readonly kind: 'grid'
  readonly rowCount: number
  readonly colCount: number
  // The text of each cell, row by row (a row may be shorter than colCount: ragged lists).
  readonly cells: readonly (readonly string[])[]
  // Index Labels on rows (on the left edge) and on columns (on top), and edge Labels drawn under the grid.
  readonly rowLabels: readonly GridLabel[]
  readonly colLabels: readonly GridLabel[]
  readonly edges: readonly string[]
  // Cells read on the current line, and cells written at this Step (ticket 21).
  readonly reads: readonly (readonly [number, number])[]
  readonly writes: readonly (readonly [number, number])[]
  readonly overlays: readonly GridOverlay[]
}
