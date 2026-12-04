// Index Labels, slice bands and read/write highlights on array Cards (DESIGN.md sections 5 and 6; ticket 12;
// D18, D37). Pure: it reads the static facts (trace.hints), the Selected Frame's locals and the heap, and it never
// runs user code. A subscript's index is evaluated only when it is plain arithmetic on names and integer constants
// (+ - * // %, and a unary sign), so the code is never run a second time.
//
// Only one-dimensional subscripts are handled here (dim undefined). A grid's row and column Labels and its
// highlights are the grid View's job (ticket 21).
import type { Frame, HeapObj, IndexExpr, Value } from '../trace/types'
import type { TraceStore } from '../trace/traceStore'
import { indexBindingsOf } from './indexBindings'

export interface IndexLabel {
  readonly name: string
  readonly value: number
  // The cell the Label sits under: 0 to n-1, or n for the ghost cell just past the end (D37).
  readonly cell?: number
  // Set instead of cell when the index is beyond an end: the Label sits at that edge, showing its value.
  readonly edge?: 'start' | 'end'
  // What is drawn: the name; `name=-1` on a negative index; for an edge, the name and its value as a marker.
  readonly text: string
}

// Cells from to to-1 (to is exclusive), for a slice `arr[from:to]` on the line that runs it.
export interface Band {
  readonly from: number
  readonly to: number
}

export interface RowMarks {
  readonly labels: readonly IndexLabel[]
  readonly bands: readonly Band[]
  // Cells read on the current line, ascending.
  readonly reads: readonly number[]
  // Cells changed at this Step, ascending (outline style differs from reads, not only the colour).
  readonly writes: readonly number[]
}

export interface ArrayMarks {
  readonly rows: ReadonlyMap<number, RowMarks>
  // The variables drawn as Index Labels at this Step. The Value strip leaves them out (D37).
  readonly labelled: ReadonlySet<string>
}

export const NO_ROW_MARKS: RowMarks = { labels: [], bands: [], reads: [], writes: [] }

const NO_MARKS: ArrayMarks = { rows: new Map(), labelled: new Set() }

function pyMod(a: number, b: number): number {
  const m = a % b
  return m !== 0 && (m < 0) !== (b < 0) ? m + b : m
}

// Python's // and % (floored), computed exactly on safe integers. Null for a result that is not a safe integer.
function binary(op: string, a: number, b: number): number | null {
  let result: number
  switch (op) {
    case '+':
      result = a + b
      break
    case '-':
      result = a - b
      break
    case '*':
      result = a * b
      break
    case '//':
      if (b === 0) return null
      result = (a - pyMod(a, b)) / b
      break
    case '%':
      if (b === 0) return null
      result = pyMod(a, b)
      break
    default:
      return null
  }
  return Number.isSafeInteger(result) ? result : null
}

// The integer a local holds, or null: not an int, a bool, a float or missing.
function intLocal(value: Value | undefined): number | null {
  if (value?.k !== 'prim' || typeof value.v !== 'number' || !Number.isInteger(value.v)) return null
  return value.v
}

// Evaluates an index expression from the Selected Frame's locals (DESIGN.md section 6). Null when it is not plain
// arithmetic on names and integers, a name is not an int, or the result is not computable (division by zero).
function evaluateIndex(expr: IndexExpr, locals: Readonly<Record<string, Value>>): number | null {
  switch (expr.k) {
    case 'int':
      return expr.v
    case 'name':
      return intLocal(locals[expr.id])
    case 'unary': {
      const x = evaluateIndex(expr.operand, locals)
      if (x === null) return null
      if (expr.op === '-') return -x
      return expr.op === '+' ? x : null
    }
    case 'bin': {
      const a = evaluateIndex(expr.left, locals)
      const b = evaluateIndex(expr.right, locals)
      return a === null || b === null ? null : binary(expr.op, a, b)
    }
    default:
      return null
  }
}

// The Heap object a dotted name refers to in a Frame (`nums`, or `self.arr` through an instance attribute), or null.
// A parameter that aliases the caller's array resolves to the same object, so its Labels land on the right Card.
function refIn(frame: Frame, dotted: string, heap: ReadonlyMap<number, HeapObj>): number | null {
  const [head, ...attrs] = dotted.split('.')
  let value: Value | undefined = frame.locals[head]
  for (const attr of attrs) {
    if (value?.k !== 'ref') return null
    const obj = heap.get(value.id)
    if (obj?.t !== 'instance') return null
    value = obj.attrs[attr]
  }
  return value?.k === 'ref' ? value.id : null
}

// Where an index of `value` goes on a row of `n` cells (DESIGN.md section 6, D37).
function placeLabel(name: string, value: number, n: number): IndexLabel {
  if (value > n) return { name, value, edge: 'end', text: `${name} → ${value}` }
  if (value < -n) return { name, value, edge: 'start', text: `${name}=${value} ←` }
  if (value < 0) return { name, value, cell: value + n, text: `${name}=${value}` }
  return { name, value, cell: value, text: name }
}

// Python's slice bound for a row of n cells: negative counts from the end, and the bound is clamped to 0..n.
function sliceBound(x: number, n: number): number {
  const y = x < 0 ? x + n : x
  return Math.min(n, Math.max(0, y))
}

// The Labels, slice bands and highlights of every array Card drawn at Step k. `rows` maps each drawn list's Heap
// object id to its items. Only the Selected Frame's Labels and the current line's subscripts are drawn (D27).
export function arrayMarks(
  store: TraceStore,
  k: number,
  selected: Frame | undefined,
  rows: ReadonlyMap<number, readonly Value[]>,
): ArrayMarks {
  if (!selected || rows.size === 0) return NO_MARKS
  const heap = store.heapAt(k)
  const hints = store.trace.hints
  const labelled = new Set<string>()
  const labels = new Map<number, IndexLabel[]>()
  const bands = new Map<number, Band[]>()
  const reads = new Map<number, Set<number>>()

  const rowOf = (dotted: string): number | null => {
    const id = refIn(selected, dotted, heap)
    return id !== null && rows.has(id) ? id : null
  }

  // The recorded bindings plus the ones derived from assignments (D57).
  for (const binding of indexBindingsOf(hints)) {
    if (binding.func !== selected.func || binding.dim !== undefined) continue
    const id = rowOf(binding.array)
    if (id === null) continue
    const value = intLocal(selected.locals[binding.index])
    if (value === null) continue
    const list = labels.get(id) ?? []
    labels.set(id, list)
    // One Label per variable on a Card, even when several lines index with it.
    if (list.some((label) => label.name === binding.index)) continue
    list.push(placeLabel(binding.index, value, rows.get(id)!.length))
    labelled.add(binding.index)
  }

  // Subscripts on the line the Selected Frame is on.
  for (const sub of hints.subscripts) {
    if (sub.func !== selected.func || sub.line !== selected.line || sub.dim !== undefined) continue
    const id = rowOf(sub.array)
    if (id === null) continue
    const n = rows.get(id)!.length
    if (sub.kind === 'index') {
      if (!sub.index) continue
      const i = evaluateIndex(sub.index, selected.locals)
      if (i === null) continue
      const cell = i < 0 ? i + n : i
      if (cell < 0 || cell >= n) continue
      const set = reads.get(id) ?? new Set<number>()
      reads.set(id, set.add(cell))
    } else if (!sub.stepped) {
      const from = sub.lower ? evaluateIndex(sub.lower, selected.locals) : 0
      const to = sub.upper ? evaluateIndex(sub.upper, selected.locals) : n
      if (from === null || to === null) continue
      const lo = sliceBound(from, n)
      const hi = sliceBound(to, n)
      if (hi > lo) bands.set(id, [...(bands.get(id) ?? []), { from: lo, to: hi }])
    }
  }

  const out = new Map<number, RowMarks>()
  for (const [id, items] of rows) {
    out.set(id, {
      labels: labels.get(id) ?? [],
      bands: bands.get(id) ?? [],
      reads: [...(reads.get(id) ?? [])].sort((a, b) => a - b),
      writes: writtenCells(store, k, id, items),
    })
  }
  return { rows: out, labelled: new Set([...labelled].sort()) }
}

// The cells of a list whose value differs from the previous Step, when the list changed at this Step.
function writtenCells(store: TraceStore, k: number, id: number, items: readonly Value[]): number[] {
  if (k === 0 || !(String(id) in store.step(k).heapDelta)) return []
  const before = store.heapAt(k - 1).get(id)
  if (before?.t !== 'list') return []
  const written: number[] = []
  items.forEach((value, i) => {
    const previous = before.items[i]
    if (previous === undefined || JSON.stringify(previous) !== JSON.stringify(value)) written.push(i)
  })
  return written
}
