// Labels, read and write highlights on grid Cards (DESIGN.md sections 5 and 6; tickets 21 and 12; D18, D37). Pure: it
// reads the static facts, the Selected Frame's locals and the heap, and never runs user code. The row and column of
// `grid[r][c]` are the two dimensions of a 2-D Index binding (tracer `dim`): dimension 0 labels the row on the left
// edge, dimension 1 the column on top (D37). A read is a whole chain (`dp[i-1][j]`) evaluated by the same evaluator as
// the 1-D reads (labels.ts), so no user code runs again.
import type { Frame } from '../trace/types'
import type { TraceStore } from '../trace/traceStore'
import { indexBindingsOf } from './indexBindings'
import { evaluateIndex, placeLabel, refIn, type IndexLabel } from './labels'
import { inGrid, type GridMatrix } from './grid'

export interface GridMarks {
  // Row Labels (dimension 0) and column Labels (dimension 1), as the labels.ts placement puts them.
  readonly rows: readonly IndexLabel[]
  readonly cols: readonly IndexLabel[]
  readonly reads: readonly (readonly [number, number])[]
  readonly writes: readonly (readonly [number, number])[]
}

export interface GridMarksAt {
  // By the grid's root Heap id.
  readonly marks: ReadonlyMap<number, GridMarks>
  // The variables drawn as Labels on a grid: the Value strip leaves them out (D37).
  readonly labelled: ReadonlySet<string>
}

const NONE: GridMarksAt = { marks: new Map(), labelled: new Set() }

// The cells of a list of lists changed at this Step: a row object in the Step's heap delta, cell by cell against the
// Step before (as the 1-D writes, ticket 12). A tuple grid and a dict grid have no writes (their values are immutable
// or keyed by position).
function writesOf(store: TraceStore, k: number, grid: GridMatrix): [number, number][] {
  if (grid.kind !== 'list' || k === 0) return []
  const delta = store.step(k).heapDelta
  const before = store.heapAt(k - 1)
  const written: [number, number][] = []
  grid.rowIds.forEach((id, r) => {
    if (id === null || !(String(id) in delta)) return
    const prior = before.get(id)
    if (prior?.t !== 'list') return
    grid.cells[r].forEach((value, c) => {
      const previous = prior.items[c]
      if (previous === undefined || JSON.stringify(previous) !== JSON.stringify(value)) written.push([r, c])
    })
  })
  return written
}

// The marks of every grid drawn at Step k. `grids` maps each drawn grid's root id to its matrix at this Step.
export function gridMarksAt(
  store: TraceStore,
  k: number,
  selected: Frame | undefined,
  grids: ReadonlyMap<number, GridMatrix>,
): GridMarksAt {
  if (!selected || grids.size === 0) return NONE
  const heap = store.heapAt(k)
  const hints = store.trace.hints
  const rowLabels = new Map<number, IndexLabel[]>()
  const colLabels = new Map<number, IndexLabel[]>()
  const reads = new Map<number, Set<string>>()
  const labelled = new Set<string>()

  // The grid a dotted name refers to in the Selected Frame, if that grid is drawn at this Step.
  const gridOf = (dotted: string): number | null => {
    const id = refIn(selected, dotted, heap)
    return id !== null && grids.has(id) ? id : null
  }

  // Index Labels (D37): one per variable on each dimension of a grid, however many lines index with it.
  for (const binding of indexBindingsOf(hints)) {
    if (binding.func !== selected.func || binding.dim === undefined || binding.dim > 1) continue
    const id = gridOf(binding.array)
    if (id === null) continue
    const grid = grids.get(id)!
    const value = evaluateIndex({ k: 'name', id: binding.index }, selected.locals)
    if (value === null) continue
    const byDim = binding.dim === 0 ? rowLabels : colLabels
    const count = binding.dim === 0 ? grid.cells.length : grid.cols
    const list = byDim.get(id) ?? []
    byDim.set(id, list)
    if (list.some((label) => label.name === binding.index)) continue
    list.push(placeLabel(binding.index, value, count))
    labelled.add(binding.index)
  }

  // Read highlights: each read chain of the current line (dimension 0 carries the whole chain, ticket 21).
  for (const sub of hints.subscripts) {
    if (sub.func !== selected.func || sub.line !== selected.line || sub.dim !== 0) continue
    if (!sub.chain || sub.chain.length !== 2) continue
    const id = gridOf(sub.array)
    if (id === null) continue
    const grid = grids.get(id)!
    const r0 = evaluateIndex(sub.chain[0], selected.locals)
    const c0 = evaluateIndex(sub.chain[1], selected.locals)
    if (r0 === null || c0 === null) continue
    const r = r0 < 0 ? r0 + grid.cells.length : r0
    const c = c0 < 0 && r >= 0 && r < grid.cells.length ? c0 + grid.cells[r].length : c0
    if (!inGrid(grid, r, c)) continue
    const set = reads.get(id) ?? new Set<string>()
    reads.set(id, set.add(`${r},${c}`))
  }

  const marks = new Map<number, GridMarks>()
  for (const [id, grid] of grids) {
    marks.set(id, {
      rows: rowLabels.get(id) ?? [],
      cols: colLabels.get(id) ?? [],
      reads: [...(reads.get(id) ?? [])].map((key) => key.split(',').map(Number) as [number, number]),
      writes: writesOf(store, k, grid),
    })
  }
  return { marks, labelled: new Set([...labelled].sort()) }
}
