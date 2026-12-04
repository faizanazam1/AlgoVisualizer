// Indexed strings (DESIGN.md sections 5 and 6; ticket 13; D46). A string variable that has an Index binding (recorded or
// derived, D57) is a Structure drawn in the array View, one character per cell. A string has no Heap identity, so the
// Structure is keyed by its variable: (function, name) of the innermost Frame that holds it. Its Steps are worked out
// once per Trace as runs, the spans in which the variable holds the same text. A rebinding (`s = s[1:]`) is a new run
// of the same Structure, so its Card is updated in place. A string without an Index binding stays in the Value strip.
import type { Frame, Value } from '../trace/types'
import type { TraceStore } from '../trace/traceStore'
import { analysisOf } from './analysis'
import { indexBindingsOf, labelLinesOf } from './indexBindings'
import { arraySize, type Size } from './layout'

export interface StringRun {
  // The first and last Step (inclusive) at which the variable holds this text.
  readonly from: number
  readonly to: number
  // The kept text (the tracer keeps 200 characters, DESIGN.md section 9) and how many characters were dropped.
  readonly text: string
  readonly dropped: number
}

export interface StringStructure {
  // The identity key (D38): "function::variable", made unique among the heap Structures' keys.
  readonly key: string
  // The variable, which is the Card's title.
  readonly keyVar: string
  readonly func: string
  // Ordering after the heap Structures (Card order is by first appearance, then this).
  readonly index: number
  // Runs in ascending order, none overlapping.
  readonly runs: readonly StringRun[]
  // The content size of the largest run (one cell per character, a marker for dropped ones, and the ghost cell).
  readonly size: Size
}

// The key of a (function, variable) pair, as the tracer's facts are keyed.
export function stringRefKey(func: string, name: string): string {
  return `${func}\u0000${name}`
}

// The cells a string shows: one per character, then a marker for dropped characters (DESIGN.md section 9).
export function stringCells(run: StringRun): string[] {
  const cells = Array.from(run.text)
  return run.dropped > 0 ? [...cells, `…+${run.dropped}`] : cells
}

// The text a string Card shows at a Step (ticket 38): the Selected Frame's string when it holds the variable, the same
// local the Index Labels read (D61), otherwise the innermost run's text. The Structure, its key and its runs do not change.
export function shownRun(structure: StringStructure, run: StringRun, selected: Frame | undefined): StringRun {
  const value = selected?.func === structure.func ? selected.locals[structure.keyVar] : undefined
  if (value?.k !== 'prim' || typeof value.v !== 'string') return run
  const dropped = value.truncated ?? 0
  return value.v === run.text && dropped === run.dropped ? run : { from: run.from, to: run.to, text: value.v, dropped }
}

// The characters as Values, so the Index Labels and highlights treat them like the cells of a list.
export function stringItems(run: StringRun): Value[] {
  return Array.from(run.text, (ch): Value => ({ k: 'prim', v: ch }))
}

// The string Structures of a Trace, in order of first appearance (ticket 13). Worked out once per Trace.
const cache = new WeakMap<TraceStore, readonly StringStructure[]>()

export function stringStructuresOf(store: TraceStore): readonly StringStructure[] {
  let structures = cache.get(store)
  if (!structures) cache.set(store, (structures = computeStrings(store)))
  return structures
}

interface Open {
  readonly func: string
  readonly name: string
  readonly from: number
  readonly text: string
  readonly dropped: number
}

function computeStrings(store: TraceStore): StringStructure[] {
  const analysis = analysisOf(store)
  const indexed = new Set(indexBindingsOf(store.trace.hints).filter((b) => b.dim === undefined).map((b) => stringRefKey(b.func, b.array)))
  if (indexed.size === 0) return []
  const frames = new Map<number, Frame>()
  const open = new Map<string, Open>()
  const runs = new Map<string, { func: string; name: string; runs: StringRun[] }>()
  // The widest text each string holds in any Frame on the stack (ticket 38): a Card shows an outer Frame's text when selected.
  const widest = new Map<string, number>()
  const close = (ref: string, run: Open, to: number) => {
    const entry = runs.get(ref) ?? { func: run.func, name: run.name, runs: [] }
    entry.runs.push({ from: run.from, to, text: run.text, dropped: run.dropped })
    runs.set(ref, entry)
  }

  store.trace.steps.forEach((step, k) => {
    for (const [key, frame] of Object.entries(step.frameDelta)) frames.set(Number(key), frame)
    // The innermost Frame holding each indexed string decides its text at this Step.
    const held = new Map<string, { func: string; name: string; text: string; dropped: number }>()
    for (let i = step.stack.length - 1; i >= 0; i--) {
      const frame = frames.get(step.stack[i])
      if (!frame) continue
      for (const [name, value] of Object.entries(frame.locals)) {
        const ref = stringRefKey(frame.func, name)
        if (!indexed.has(ref) || value.k !== 'prim' || typeof value.v !== 'string') continue
        const width = Array.from(value.v).length + (value.truncated ? 1 : 0)
        if (width > (widest.get(ref) ?? 0)) widest.set(ref, width)
        if (!held.has(ref)) held.set(ref, { func: frame.func, name, text: value.v, dropped: value.truncated ?? 0 })
      }
    }
    for (const [ref, run] of open) {
      const now = held.get(ref)
      if (now?.text === run.text && now.dropped === run.dropped) continue
      close(ref, run, k - 1)
      open.delete(ref)
    }
    for (const [ref, now] of held) {
      if (!open.has(ref)) open.set(ref, { func: now.func, name: now.name, from: k, text: now.text, dropped: now.dropped })
    }
  })
  const last = store.length - 1
  for (const [ref, run] of open) close(ref, run, last)

  const taken = new Set(analysis.structures.map((s) => s.key))
  const found = [...runs.entries()]
    .map(([ref, entry]) => ({ ...entry, ref, from: entry.runs[0].from }))
    .sort((a, b) => a.from - b.from || a.func.localeCompare(b.func) || a.name.localeCompare(b.name))
  const ghost = 1 // a string with an Index binding reserves a cell past its end, as an array does (D37)
  return found.map((entry, i): StringStructure => {
    const base = `${entry.func}::${entry.name}`
    let key = base
    for (let n = 2; taken.has(key); n++) key = `${base}#${n}`
    taken.add(key)
    const longest = widest.get(entry.ref) ?? 0
    return {
      key,
      keyVar: entry.name,
      func: entry.func,
      index: analysis.structures.length + i,
      runs: entry.runs,
      size: arraySize([longest + ghost], true, labelLinesOf(store.trace.hints)), // an Index Label past either end is drawn under the row (ticket 53, D75)
    }
  })
}

// The run of a string Structure that holds at Step k (present), or the last run before k (greyed: the variable is no
// longer on the stack, so its Card keeps the text it last held, DESIGN.md section 10). Null before its first run.
export function stringStateAt(structure: StringStructure, k: number): { run: StringRun; present: boolean } | null {
  const runs = structure.runs
  let lo = 0
  let hi = runs.length - 1
  let before: StringRun | null = null
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    const run = runs[mid]
    if (run.from <= k && k <= run.to) return { run, present: true }
    if (run.to < k) {
      before = run
      lo = mid + 1
    } else {
      hi = mid - 1
    }
  }
  return before === null ? null : { run: before, present: false }
}
