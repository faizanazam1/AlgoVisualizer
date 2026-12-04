// The whole-Trace analysis of Structures (ADR-0001; DESIGN.md sections 5, 6 and 10; ticket 11). One sweep over
// the Steps works out, for every Structure, when it first appears, its identity key (D38), which Candidates hold
// at every Step of its lifetime (D25) and the largest size of each View. It runs once per Trace and is cached,
// so nothing here is worked out per Step while the user scrubs.
import type { Frame, HeapObj, Trace } from '../trace/types'
import type { TraceStore } from '../trace/traceStore'
import { DETECTORS, rankCandidates, viewNamed, type Candidate, type ViewId } from './detect'
import { groupHeap, objectRefs } from './grouping'
import { arraySize, maxSize, NO_SIZE, rawLineCount, rawSize, type Size } from './layout'
import { layoutLinked, linkNodeClasses } from './linkedList'

export interface StructureInfo {
  // The Structure's index in the membership (ordered by lowest member id).
  readonly index: number
  // Every Heap object of the Structure, ascending by id.
  readonly members: readonly number[]
  // The first Step at which a member is reachable from a Frame.
  readonly appearsAt: number
  // The identity key (D38): "function::variable" of the first Label that pointed at a root. Unique in the Trace.
  readonly key: string
  // The variable part of the key, used as the title when no variable of the Selected Frame points at a root.
  readonly keyVar: string
  // Ranked Candidates that held at every Step of the lifetime; the first one is the default View.
  readonly candidates: readonly Candidate[]
  // The largest content size of each View over the lifetime (before the Card maximum is applied).
  readonly size: Readonly<Record<ViewId, Size>>
}

export interface Analysis {
  readonly structures: readonly StructureInfo[]
  // The Structure index of every Heap object delivered in the Trace.
  readonly structureOf: ReadonlyMap<number, number>
}

export interface LabelRef {
  readonly func: string
  readonly name: string
}

// Locals that never name a Structure's identity key when another local points at it (ticket 12, DESIGN.md section 18).
const KEY_SKIPPED: ReadonlySet<string> = new Set(['self', 'cls'])

const refCache = new WeakMap<HeapObj, ReadonlySet<number>>()

// The Heap object ids a Heap object refers to, cached per delivered object (objects are never mutated).
export function refsOf(obj: HeapObj): ReadonlySet<number> {
  let refs = refCache.get(obj)
  if (!refs) refCache.set(obj, (refs = objectRefs(obj)))
  return refs
}

// The members of a Structure that are present in the heap, ascending. Roots are the present members that no
// other present member refers to (the entry points); a Structure with a cycle and no entry point uses all of them.
export function presentRoots(members: readonly number[], heap: ReadonlyMap<number, HeapObj>): { present: number[]; roots: number[] } {
  const present = members.filter((id) => heap.has(id))
  const presentSet = new Set(present)
  const referenced = new Set<number>()
  for (const id of present) {
    for (const to of refsOf(heap.get(id)!)) if (to !== id && presentSet.has(to)) referenced.add(to)
  }
  const roots = present.filter((id) => !referenced.has(id))
  return { present, roots: roots.length > 0 ? roots : present }
}

// The Heap objects reachable from the Frames of one Step, each with the first local that reaches it
// (outermost Frame first, locals in order). Every reachable object is in the result, in discovery order.
export function reachableOwners(heap: ReadonlyMap<number, HeapObj>, frames: readonly Frame[]): Map<number, LabelRef> {
  const owners = new Map<number, LabelRef>()
  for (const frame of frames) {
    for (const [name, value] of Object.entries(frame.locals)) {
      if (value.k !== 'ref' || owners.has(value.id) || !heap.has(value.id)) continue
      const owner: LabelRef = { func: frame.func, name }
      const todo = [value.id]
      owners.set(value.id, owner)
      while (todo.length > 0) {
        const id = todo.pop()!
        for (const to of refsOf(heap.get(id)!)) {
          if (owners.has(to) || !heap.has(to)) continue
          owners.set(to, owner)
          todo.push(to)
        }
      }
    }
  }
  return owners
}

// The cells an array View draws for a list: its items, plus one marker cell when items were dropped (DESIGN.md section 9).
export function arrayCellCount(obj: HeapObj): number {
  if (obj.t !== 'list') return 0
  return obj.items.length + (obj.truncated !== undefined ? 1 : 0)
}

interface Working {
  appearsAt: number
  rootLabel?: LabelRef
  fallbackLabel?: LabelRef
  labels: Set<string>
  alive: boolean[]
  size: Record<ViewId, Size>
}

function analyse(trace: Trace): Analysis {
  const { structureOf, members } = groupHeap(trace.steps)
  // An array Card reserves one cell past its last item for a ghost cell (D37), when the program has Index bindings.
  const ghostCells = trace.hints.indexBindings.length > 0 ? 1 : 0
  const work: Working[] = members.map(() => ({
    appearsAt: -1,
    labels: new Set<string>(),
    alive: DETECTORS.map(() => true),
    size: { array: NO_SIZE, raw: NO_SIZE, linked: NO_SIZE },
  }))
  const active: number[] = []
  const heap = new Map<number, HeapObj>()
  const frames = new Map<number, Frame>()
  const ctx = { heap, nodeClasses: linkNodeClasses(trace.steps) }
  // The current roots of each Structure, as of the last Step that changed it.
  const rootsOf = new Map<number, Set<number>>()

  for (let k = 0; k < trace.steps.length; k++) {
    const step = trace.steps[k]
    // Only a Structure whose Heap objects changed at this Step can change its roots, Candidates or sizes.
    const changed = new Set<number>()
    for (const [key, obj] of Object.entries(step.heapDelta)) {
      heap.set(Number(key), obj)
      const s = structureOf.get(Number(key))
      if (s !== undefined) changed.add(s)
    }
    for (const [key, frame] of Object.entries(step.frameDelta)) frames.set(Number(key), frame)
    const stack = step.stack.map((id) => frames.get(id)).filter((f): f is Frame => f !== undefined)

    const owners = reachableOwners(heap, stack)
    // Structures reached at this Step appear now; their first reaching local is their fallback label.
    for (const [id, owner] of owners) {
      const s = structureOf.get(id)
      if (s === undefined) continue
      const w = work[s]
      if (w.appearsAt < 0) {
        w.appearsAt = k
        active.push(s)
        changed.add(s)
      }
      w.fallbackLabel ??= owner
      w.labels.add(owner.name)
    }

    // The Structures that changed: their roots, which Candidates still hold, and their sizes at this Step.
    for (const s of changed) {
      const w = work[s]
      const { present, roots } = presentRoots(members[s], heap)
      rootsOf.set(s, new Set(roots))
      const objs = present.map((id) => heap.get(id)!)
      DETECTORS.forEach((detector, d) => {
        w.alive[d] = w.alive[d] && detector.holds(objs, ctx)
      })
      const lists = roots.map((id) => heap.get(id)!).filter((obj) => obj.t === 'list')
      w.size = {
        array: maxSize(w.size.array, arraySize(lists.map((obj) => arrayCellCount(obj) + ghostCells))),
        raw: maxSize(w.size.raw, rawSize(objs.map(rawLineCount))),
        linked: maxSize(w.size.linked, layoutLinked(present, heap).size),
      }
    }

    // A local that points straight at a root gives the Structure its identity key (D38), the first time. `self` and
    // `cls` are skipped (ticket 12), so an object built in __init__ takes the key of the variable that receives it.
    for (const frame of stack) {
      for (const [name, value] of Object.entries(frame.locals)) {
        if (value.k !== 'ref') continue
        const s = structureOf.get(value.id)
        if (s === undefined || !rootsOf.has(s)) continue
        const w = work[s]
        w.labels.add(name)
        if (!w.rootLabel && !KEY_SKIPPED.has(name) && rootsOf.get(s)!.has(value.id)) w.rootLabel = { func: frame.func, name }
      }
    }
  }

  // Identity keys are unique: the Structures that appear first keep the plain key, later ones get "#2", "#3".
  const order = [...active].sort((a, b) => work[a].appearsAt - work[b].appearsAt || a - b)
  const keyCount = new Map<string, number>()
  const keys = new Map<number, { key: string; keyVar: string }>()
  for (const s of order) {
    const w = work[s]
    const label = w.rootLabel ?? w.fallbackLabel!
    const base = `${label.func}::${label.name}`
    const seen = (keyCount.get(base) ?? 0) + 1
    keyCount.set(base, seen)
    keys.set(s, { key: seen === 1 ? base : `${base}#${seen}`, keyVar: label.name })
  }

  // Magic comments name variables; a Structure bound to one of them gets that View ranked first (D34).
  const structures: StructureInfo[] = [...active].sort((a, b) => a - b).map((s) => {
    const w = work[s]
    const magicViews = new Set<ViewId>()
    for (const magic of trace.hints.magic) {
      const view = viewNamed(magic.view)
      if (view !== null && w.labels.has(magic.var)) magicViews.add(view)
    }
    const { key, keyVar } = keys.get(s)!
    return {
      index: s,
      members: members[s],
      appearsAt: w.appearsAt,
      key,
      keyVar,
      candidates: rankCandidates(w.alive, magicViews),
      size: w.size,
    }
  })
  return { structures, structureOf }
}

const cache = new WeakMap<TraceStore, Analysis>()

// The analysis of a Trace, worked out on first use and kept for that Trace.
export function analysisOf(store: TraceStore): Analysis {
  let analysis = cache.get(store)
  if (!analysis) cache.set(store, (analysis = analyse(store.trace)))
  return analysis
}
