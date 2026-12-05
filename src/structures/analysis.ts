// The whole-Trace analysis of Structures (ADR-0001; DESIGN.md sections 5, 6 and 10; ticket 11). One sweep over
// the Steps works out, for every Structure, when it first appears, its identity key (D38), which Candidates hold
// at every Step of its lifetime (D25) and the largest size of each View. It runs once per Trace and is cached,
// so nothing here is worked out per Step while the user scrubs.
import type { Frame, HeapObj, Step, Trace } from '../trace/types'
import type { TraceStore } from '../trace/traceStore'
import { DETECTORS, rankCandidates, type Candidate, type Evidence, type Shape, type ViewId } from './detect'
import { appliesTo, labelKey, magicWarnings, rejectedWarning, viewNamed, type MagicFact } from './magic'
import { groupHeap, objectRefs } from './grouping'
import { arraySize, maxSize, NO_SIZE, rawLineCount, rawSize, type Size } from './layout'
import { hashSize, isSequence, itemCount, rowsSize, setSize, stackSize } from './containers'
import { heapSize } from './heap'
import { layoutLinked, linkNodeClasses, listHandleClassesOf, listNodeIdsOf, type LinkedContext } from './linkedList'
import { recordSize } from './record'
import { nodeSlotsOf, PARENT, treeFactsOf, treeSize, type TreeFacts } from './tree'
import { gridMatrixAt, gridSizeOf, intKeyCells, pairItemsOf, pairsInside } from './grid'
import { indexBindingsOf, labelLinesOf } from './indexBindings'
import { graphRuleOf, type GraphRule } from './graph'
import { graphLayoutOf, type GraphPlan } from './graphLayout'
import { memberIdsOf, MODULE_FUNC } from './graphMarks'
import { roomsOf, type StructureRoom } from './rooms'
import { maxRoom, NO_ROOM, tagWidth } from './tags'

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
  // The "+ Add view" choices (ticket 43, D74): the Views that are not Candidates and hold at some Step, in DETECTORS order.
  readonly added: readonly ViewId[]
  // The added Views that do not hold at every Step (ticket 43). Their Cards draw the raw value at the Steps they do not hold, with a warning.
  readonly partial: readonly ViewId[]
  // The largest content size of each View over the lifetime (before the Card maximum is applied).
  readonly size: Readonly<Record<ViewId, Size>>
  // The key of the grid Structure this set, queue or stack is drawn on as the visited overlay (ticket 22), when its pairs
  // are cells of that grid at every Step of its lifetime. Undefined otherwise.
  readonly overlayOn?: string
  // The key of the graph Structure whose vertices this set, dict or queue marks (ticket 64): visited for a set or hash map,
  // queued for a queue. It keeps its own Card. Undefined otherwise.
  readonly graphOn?: string
  // Forced Views (`# viz:`, ticket 23) that cannot take effect for this Structure: one warning each, for its Card.
  readonly warnings: readonly string[]
  // The graph layout of this Structure (ticket 52), when a graph shape holds at every Step of its lifetime. Undefined otherwise.
  readonly graph?: GraphPlan
  // The room its drawings reserve for tags, extra arrows and trie edge labels over the Trace (ticket 60, D83).
  readonly room: StructureRoom
}

export interface Analysis {
  readonly structures: readonly StructureInfo[]
  // The Structure index of every Heap object delivered in the Trace.
  readonly structureOf: ReadonlyMap<number, number>
  // The Trace-wide tree facts (ticket 16), which the tree Views need to lay out a Step.
  readonly trees: TreeFacts
  // The classes that have a list node at some Step (linkNodeClasses), which Chip text needs (ticket 17).
  readonly linkClasses: ReadonlySet<string>
  // The classes that hold list nodes without being one at some Step (listHandleClassesOf, ticket 77).
  readonly listHandleClasses: ReadonlySet<string>
  // The classes of the nodes of a node graph (ticket 52), which Chip text needs: a node of these shows as a graph vertex.
  readonly graphClasses: ReadonlySet<string>
  // Warnings about `# viz:` comments for the whole Trace: an unknown View word, or a variable no Structure holds (ticket 23).
  readonly magicNotes: readonly string[]
}

export interface LabelRef {
  readonly func: string
  readonly name: string
}

// Locals that never name a Structure's identity key when another local points at it (ticket 12, DESIGN.md section 18).
// The names a constructor or method binds to its object or class: never named as a key or in a Card title (ticket 12, 30).
export const KEY_SKIPPED: ReadonlySet<string> = new Set(['self', 'cls'])

const refCache = new WeakMap<HeapObj, ReadonlySet<number>>()

// The Heap object ids a Heap object refers to, cached per delivered object (objects are never mutated).
export function refsOf(obj: HeapObj): ReadonlySet<number> {
  let refs = refCache.get(obj)
  if (!refs) refCache.set(obj, (refs = objectRefs(obj)))
  return refs
}

const rootRefCache = new WeakMap<HeapObj, ReadonlySet<number>>()

// The ids that find a Structure's entry points: as refsOf, but a `parent` attribute does not count, since a child refers to
// its parent and the parent is still the entry point (ticket 16).
function rootRefsOf(obj: HeapObj): ReadonlySet<number> {
  if (obj.t !== 'instance' || !(PARENT in obj.attrs)) return refsOf(obj)
  let refs = rootRefCache.get(obj)
  if (!refs) {
    const attrs = Object.fromEntries(Object.entries(obj.attrs).filter(([name]) => name !== PARENT))
    rootRefCache.set(obj, (refs = objectRefs({ t: 'instance', cls: obj.cls, attrs })))
  }
  return refs
}

// The members of a Structure that are present in the heap, ascending. Roots are the present members that no
// other present member refers to (the entry points); a Structure with a cycle and no entry point uses all of them.
export function presentRoots(members: readonly number[], heap: ReadonlyMap<number, HeapObj>): { present: number[]; roots: number[] } {
  const present = members.filter((id) => heap.has(id))
  const presentSet = new Set(present)
  const referenced = new Set<number>()
  for (const id of present) {
    for (const to of rootRefsOf(heap.get(id)!)) if (to !== id && presentSet.has(to)) referenced.add(to)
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

// The Views, once each, in DETECTORS order (array has two detectors), and the View of each detector by its place here (ticket 43).
const VIEWS: readonly ViewId[] = [...new Set(DETECTORS.map((detector) => detector.view))]
const VIEW_OF: readonly number[] = DETECTORS.map((detector) => VIEWS.indexOf(detector.view))

interface Working {
  appearsAt: number
  rootLabel?: LabelRef
  fallbackLabel?: LabelRef
  labels: Set<string>
  // The (function, variable) pairs, as labelKey keys them, under which a Label of this Structure is a local (ticket 37).
  labelIn: Set<string>
  // The functions (Frames) a Label of this Structure is a local of, over the lifetime (ticket 64: the frame a graph overlay needs).
  funcs: Set<string>
  // The (function, variable) pairs of the locals that point straight at a member (ticket 14: usage is per variable).
  refs: Map<string, LabelRef>
  // The Heap object types among the members, over the lifetime (a deque is a runtime shape, ticket 14).
  kinds: Set<string>
  // Whether a member has been a tree node at some Step (ticket 16).
  nodes: boolean
  alive: boolean[]
  // Per View (ticket 43; D74, indexed as VIEWS): whether it held at every Step so far, and at some Step. A View holds at a
  // Step when one of its detectors does, so this is not the per-detector `alive`.
  viewEvery: boolean[]
  viewSome: boolean[]
  size: Record<ViewId, Size>
  // Grid evidence over the lifetime (tickets 21 and 22): the most rows of a grid root, and whether a root was a tuple grid.
  rowsMax: number
  tuples: boolean
  // Every item of every member is a pair of ints, at every Step so far (ticket 22). `pairsFrom` is the first Step with an
  // item (-1 while there is none); `pairsMiss` holds the grids that did not hold those pairs at some Step since then.
  pairs: boolean
  pairsFrom: number
  pairsMiss: Set<number>
  // Whether a member could be a graph's vertex: an instance is a member, or a root holds a reference (ticket 52). Only such a
  // Structure is checked over its lifetime for a graph shape, so the other Structures cost nothing extra.
  graphy: boolean
}

const NO_SIZES: Record<ViewId, Size> = {
  array: NO_SIZE,
  stack: NO_SIZE,
  queue: NO_SIZE,
  heap: NO_SIZE,
  hashMap: NO_SIZE,
  set: NO_SIZE,
  linked: NO_SIZE,
  binary: NO_SIZE,
  nary: NO_SIZE,
  trie: NO_SIZE,
  graph: NO_SIZE,
  grid: NO_SIZE,
  record: NO_SIZE,
  raw: NO_SIZE,
  overlay: NO_SIZE,
}

// The static usage ops of every (function, variable) pair (tracer section 4).
function usageByVariable(trace: Trace): Map<string, ReadonlySet<string>> {
  const out = new Map<string, ReadonlySet<string>>()
  for (const fact of trace.hints.usage) out.set(labelKey(fact.func, fact.var), new Set(fact.ops))
  return out
}

// What the code does with a Structure over its lifetime: the usage of the variables that name it (ticket 14).
// `twoD` holds the (function, variable) pairs that are indexed with two subscripts (tickets 21 and 22).
function evidenceOf(
  w: Working,
  usage: ReadonlyMap<string, ReadonlySet<string>>,
  twoD: ReadonlySet<string>,
  graph: Evidence['graph'],
): Evidence {
  const ops = new Set<string>()
  for (const ref of w.refs.values()) for (const op of usage.get(labelKey(ref.func, ref.name)) ?? []) ops.add(op)
  const indexedTwice = [...w.refs.values()].some((ref) => twoD.has(labelKey(ref.func, ref.name)))
  return {
    ops,
    names: w.labels,
    deque: w.kinds.has('deque'),
    nodes: w.nodes,
    graph,
    twoD: indexedTwice,
    dict: w.kinds.has('dict'),
    tuples: w.tuples,
    rowsMax: w.rowsMax,
  }
}

// The position of the graph Candidate in DETECTORS (ticket 52): its liveness is set from the graph rule, not per Step.
const GRAPH_AT = DETECTORS.findIndex((detector) => detector.view === 'graph')

function analyse(trace: Trace): Analysis {
  const { structureOf, members } = groupHeap(trace.steps)
  // An array Card reserves one cell past its last item for a ghost cell (D37), when the program has Index bindings.
  const ghostCells = trace.hints.indexBindings.length > 0 ? 1 : 0
  // Every array row reserves room under its cells for the most Index Labels one cell can stack (ticket 60, D83).
  const labelLines = labelLinesOf(trace.hints)
  // A grid reserves a row and a column past its end when a dimension is indexed (ticket 53, D75): an Index Label can sit there.
  const gridGhost = indexBindingsOf(trace.hints).some((b) => b.dim !== undefined) ? 1 : 0
  const usage = usageByVariable(trace)
  // The variables indexed with two subscripts, in any function (a grid's evidence, ticket 21).
  const twoD = new Set(indexBindingsOf(trace.hints).filter((b) => b.dim !== undefined).map((b) => labelKey(b.func, b.array)))
  const work: Working[] = members.map(() => ({
    appearsAt: -1,
    labels: new Set<string>(),
    labelIn: new Set<string>(),
    funcs: new Set<string>(),
    refs: new Map<string, LabelRef>(),
    kinds: new Set<string>(),
    nodes: false,
    alive: DETECTORS.map(() => true),
    viewEvery: VIEWS.map(() => true),
    viewSome: VIEWS.map(() => false),
    size: NO_SIZES,
    rowsMax: 0,
    tuples: false,
    pairs: true,
    pairsFrom: -1,
    pairsMiss: new Set<number>(),
    graphy: false,
  }))
  const active: number[] = []
  const heap = new Map<number, HeapObj>()
  const frames = new Map<number, Frame>()
  const trees = treeFactsOf(trace.steps)
  const linkClasses = linkNodeClasses(trace.steps)
  const listHandleClasses = listHandleClassesOf(trace.steps, linkClasses, trees.handleClasses)
  const ctx = { heap, nodeClasses: linkClasses, listHandleClasses, ...trees }
  const rooms = roomsOf(trace.steps, structureOf, members.length, { ...trees, nodeClasses: linkClasses, listHandleClasses })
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
      w.labelIn.add(labelKey(owner.func, owner.name))
      w.funcs.add(owner.func)
    }

    // The Structures that changed: their roots, which Candidates still hold, and their sizes at this Step.
    for (const s of changed) {
      const w = work[s]
      const { present, roots } = presentRoots(members[s], heap)
      rootsOf.set(s, new Set(roots))
      const objs = present.map((id) => heap.get(id)!)
      const rootObjs = roots.map((id) => heap.get(id)!)
      const shape = { ids: present, members: objs, roots: rootObjs, ctx }
      // A detector is checked while its Candidate still holds at every Step, and while its View might still hold at some Step
      // (ticket 43): a View that has held at some Step and failed at another is no longer checked, so it costs nothing more.
      const fitsNow: (boolean | undefined)[] = VIEWS.map(() => undefined)
      DETECTORS.forEach((detector, d) => {
        const v = VIEW_OF[d]
        if (!w.alive[d] && !(w.viewEvery[v] || !w.viewSome[v])) return
        const fits = detector.fits(shape)
        w.alive[d] = w.alive[d] && fits
        fitsNow[v] = (fitsNow[v] ?? false) || fits
      })
      VIEWS.forEach((_, v) => {
        const fits = fitsNow[v]
        if (fits === undefined) return
        w.viewEvery[v] = w.viewEvery[v] && fits
        w.viewSome[v] = w.viewSome[v] || fits
      })
      for (const obj of objs) w.kinds.add(obj.t)
      if (!w.nodes) w.nodes = objs.some((obj) => nodeSlotsOf(obj, ctx) !== null)
      if (!w.graphy) w.graphy = objs.some((obj) => obj.t === 'instance') || rootObjs.some(holdsReference)
      const lists = rootObjs.filter((obj) => obj.t === 'list')
      const sequences = rootObjs.filter(isSequence)
      // Grid evidence (tickets 21 and 22): the grid of the roots, its rows, and the pairs of the members.
      const grid = gridMatrixAt(roots, heap)
      if (grid !== null) {
        w.rowsMax = Math.max(w.rowsMax, grid.cells.length)
        if (grid.kind === 'tuple') w.tuples = true
      }
      const pairSets = objs.map((obj) => pairItemsOf(obj))
      if (pairSets.some((pairs) => pairs === null)) w.pairs = false
      // A dict with int keys is drawn as an array of its values (D59).
      const intKeyed = rootObjs.flatMap((obj) => {
        const cells = intKeyCells(obj)
        return cells === null ? [] : [cells + ghostCells]
      })
      w.size = {
        array: maxSize(w.size.array, arraySize([...lists.map((obj) => arrayCellCount(obj) + ghostCells), ...intKeyed], ghostCells > 0, labelLines)),
        grid: maxSize(w.size.grid, grid === null ? NO_SIZE : gridSizeOf(grid, gridGhost)),
        stack: maxSize(w.size.stack, stackSize(sequences.map((obj) => itemCount(obj)))),
        queue: maxSize(w.size.queue, rowsSize(sequences.map((obj) => itemCount(obj)))),
        heap: maxSize(
          w.size.heap,
          heapSize(
            rootObjs.flatMap((obj) => (obj.t === 'list' ? [{ cells: arrayCellCount(obj) + ghostCells, items: obj.items.length }] : [])),
            labelLines,
          ),
        ),
        hashMap: maxSize(w.size.hashMap, hashSize(rootObjs.filter((obj) => obj.t === 'dict').map((obj) => itemCount(obj)))),
        set: maxSize(w.size.set, setSize(rootObjs.filter((obj) => obj.t === 'set').map((obj) => itemCount(obj)))),
        raw: maxSize(w.size.raw, rawSize(objs.map(rawLineCount))),
        linked: maxSize(w.size.linked, layoutLinked(listNodeIdsOf(present, ctx), heap, rooms[s].linked).size),
        binary: maxSize(w.size.binary, treeSize(present, ctx, 'binary', rooms[s].tree)),
        nary: maxSize(w.size.nary, treeSize(present, ctx, 'nary', rooms[s].tree)),
        trie: maxSize(w.size.trie, treeSize(present, ctx, 'trie', rooms[s].tree)),
        graph: NO_SIZE, // worked out once the sweep is over (below)
        record: maxSize(w.size.record, recordSize(objs.filter((obj) => obj.t === 'instance').map((obj) => Object.keys(obj.attrs).length))),
        overlay: NO_SIZE,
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
        w.labelIn.add(labelKey(frame.func, name))
        w.funcs.add(frame.func)
        w.refs.set(labelKey(frame.func, name), { func: frame.func, name })
        if (!w.rootLabel && !KEY_SKIPPED.has(name) && rootsOf.get(s)!.has(value.id)) w.rootLabel = { func: frame.func, name }
      }
    }

    // A set, queue or stack of int pairs can be the visited overlay of a grid (ticket 22). Its pairs must be cells of
    // that grid at every Step of its life. A grid that is not there when the pairs first appear, or lacks a pair at some
    // Step, is a miss for good (D25: the overlay never switches on or off partway).
    for (const s of active) {
      const w = work[s]
      if (!w.pairs) continue
      const pairs = presentRoots(members[s], heap).present.flatMap((id) => pairItemsOf(heap.get(id)!) ?? [])
      if (pairs.length === 0) continue
      if (w.pairsFrom < 0) {
        w.pairsFrom = k
        members.forEach((_, g) => {
          if (g !== s && (work[g].appearsAt < 0 || work[g].appearsAt > k)) w.pairsMiss.add(g)
        })
      }
      for (const g of active) {
        if (g === s || w.pairsMiss.has(g)) continue
        const grid = gridMatrixAt([...(rootsOf.get(g) ?? [])], heap)
        if (grid === null || !pairsInside(pairs, grid)) w.pairsMiss.add(g)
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

  // `# viz:` comments (ticket 23, magic.ts). A comment applies to every Structure with a Label named by its variable, in
  // its enclosing function (ticket 37; a module-level comment in the whole run). Its View is forced when it holds at every Step of the lifetime (the shape check); `overlay` is forced when a grid holds
  // the pairs (below). Accepted forced Views rank first, in the order of the comments.
  const ordered = [...active].sort((a, b) => a - b)
  const namedBy = new Map<number, { fact: MagicFact; view: ViewId }[]>()
  for (const s of ordered) {
    const named: { fact: MagicFact; view: ViewId }[] = []
    for (const fact of trace.hints.magic) {
      const view = viewNamed(fact.view)
      if (view !== null && appliesTo(fact, work[s].labels, work[s].labelIn)) named.push({ fact, view })
    }
    namedBy.set(s, named)
  }
  // Graphs (ticket 52, D73): a Structure that could be one is checked over its whole lifetime (graph.ts). Its kind, tier and
  // layout are worked out here once; the graph Candidate's liveness is the shape holding (a comment can force it without
  // link evidence, so it does not need a tier).
  const facts = { nodeClasses: linkClasses, listHandleClasses, classes: trees.classes, handleClasses: trees.handleClasses }
  // An adjacency graph's vertex is labelled by index names (ticket 52), which the rooms do not count: reserve as many tags as
  // an array cell can stack (labelLinesOf), as wide as the widest index name of the program (ticket 60).
  const indexNames = indexBindingsOf(trace.hints).filter((b) => b.dim === undefined).map((b) => b.index)
  const indexRoom = indexNames.length > 0 ? { count: labelLines, width: Math.max(...indexNames.map(tagWidth)) } : NO_ROOM
  const graphOf = new Map<number, { rule: GraphRule; plan: GraphPlan }>()
  const graphClasses = new Set<string>()
  for (const s of ordered) {
    if (!work[s].graphy) continue
    const life = lifetimeFrom(trace.steps, members[s], facts, work[s].labels)
    const rule = graphRuleOf(life)
    if (rule === null) continue
    graphOf.set(s, { rule, plan: { kind: rule.kind, layout: graphLayoutOf(rule.kind, life.shapes, maxRoom(rooms[s].graph, indexRoom)) } })
    if (rule.kind === 'node') for (const shape of life.shapes) for (const obj of shape.members) if (obj.t === 'instance') graphClasses.add(obj.cls)
  }
  for (const s of ordered) work[s].alive[GRAPH_AT] = graphOf.has(s)
  // "+ Add view" (ticket 43; D74): the Views that are not Candidates and hold at some Step, and the ones that do not hold at
  // every Step. A graph is offered only when its rule holds at every Step (a plan exists, ticket 52), so it is never partial.
  const addable = new Map<number, { added: ViewId[]; partial: ViewId[] }>()
  const forcedOf = new Map<number, ViewId[]>()
  for (const s of ordered) {
    const w = work[s]
    const shapeHolds = (view: ViewId) => DETECTORS.some((detector, d) => detector.view === view && w.alive[d])
    const accepted = namedBy.get(s)!
      .filter(({ view }) => view !== 'overlay' && shapeHolds(view))
      .map(({ view }) => view)
    forcedOf.set(s, [...new Set(accepted)])
  }
  const candidatesOf = new Map<number, Candidate[]>()
  for (const s of ordered) {
    candidatesOf.set(s, rankCandidates(work[s].alive, evidenceOf(work[s], usage, twoD, graphOf.get(s)?.rule.tier ?? null), forcedOf.get(s)!))
  }
  for (const s of ordered) {
    const w = work[s]
    const candidateViews = new Set(candidatesOf.get(s)!.map((candidate) => candidate.view))
    const added: ViewId[] = []
    const partial: ViewId[] = []
    VIEWS.forEach((view, v) => {
      if (candidateViews.has(view)) return
      if (view === 'graph') {
        if (graphOf.has(s)) added.push(view)
        return
      }
      if (!w.viewSome[v]) return
      added.push(view)
      if (!w.viewEvery[v]) partial.push(view)
    })
    addable.set(s, { added, partial })
  }
  // The overlay target (ticket 22): the first grid Structure that holds every pair of this one, when this one is a set,
  // queue or stack of pairs and it has pairs at all. A forced `overlay` asks for it outright; otherwise a forced View
  // other than the overlay keeps the Structure as its own Card.
  const overlayTarget = (s: number): string | undefined => {
    const w = work[s]
    if (!w.pairs || w.pairsFrom < 0) return undefined
    const wantsOverlay = namedBy.get(s)!.some(({ view }) => view === 'overlay')
    const forced = forcedOf.get(s)!
    const overlayable = candidatesOf.get(s)!.some((c) => c.view === 'set' || c.view === 'queue' || c.view === 'stack')
    if (!wantsOverlay && (forced.length > 0 || !overlayable)) return undefined
    for (const g of ordered) {
      if (g === s || w.pairsMiss.has(g) || !candidatesOf.get(g)!.some((c) => c.view === 'grid')) continue
      return keys.get(g)!.key
    }
    return undefined
  }

  const overlayOns = new Map<number, string | undefined>(ordered.map((s) => [s, overlayTarget(s)]))
  // The graph overlays (ticket 64): a set, dict or queue whose members are a graph's vertices. A graph in the same function as
  // the Structure, or in the module Frame (visible from every Frame), is a candidate; one in the same function is tried first,
  // then the first to appear, as the grid overlay does (ticket 50). Graphs themselves and grid overlays are never graph overlays.
  const graphOns = new Map<number, string>()
  if (graphOf.size > 0) {
    const sameFrame = (a: number, b: number) => [...work[a].funcs].some((func) => work[b].funcs.has(func))
    for (const s of ordered) {
      const top = candidatesOf.get(s)![0]?.view
      if (graphOf.has(s) || overlayOns.get(s) !== undefined) continue
      if (top !== 'set' && top !== 'hashMap' && top !== 'queue') continue
      const targets = ordered.filter(
        (g) => g !== s && graphOf.has(g) && (sameFrame(s, g) || work[s].funcs.has(MODULE_FUNC) || work[g].funcs.has(MODULE_FUNC)),
      )
      if (targets.length === 0) continue
      targets.sort((a, b) => Number(!sameFrame(s, a)) - Number(!sameFrame(s, b)))
      const life = lifetimeFrom(trace.steps, members[s], facts, work[s].labels)
      const g = targets.find((t) => overlaysGraph(life, graphOf.get(t)!.plan, work[t].appearsAt, trace.steps.length))
      if (g !== undefined) graphOns.set(s, keys.get(g)!.key)
    }
  }
  const structures: StructureInfo[] = ordered.map((s) => {
    const w = work[s]
    const { key, keyVar } = keys.get(s)!
    const overlayOn = overlayOns.get(s)
    // Forced Views that cannot take effect (ticket 23): a warning on this Card.
    const warnings = namedBy.get(s)!.flatMap(({ fact, view }) => {
      if (view === 'overlay') return overlayOn === undefined ? [rejectedWarning(fact, 'overlay')] : []
      return forcedOf.get(s)!.includes(view) ? [] : [rejectedWarning(fact, 'lifetime')]
    })
    return {
      index: s,
      members: members[s],
      appearsAt: w.appearsAt,
      key,
      keyVar,
      candidates: candidatesOf.get(s)!,
      added: addable.get(s)!.added,
      partial: addable.get(s)!.partial,
      size: { ...w.size, graph: graphOf.get(s)?.plan.layout.size ?? NO_SIZE },
      warnings: [...new Set(warnings)],
      ...(overlayOn !== undefined ? { overlayOn } : {}),
      ...(graphOns.has(s) ? { graphOn: graphOns.get(s)! } : {}),
      ...(graphOf.has(s) ? { graph: graphOf.get(s)!.plan } : {}),
      room: rooms[s],
    }
  })
  // Comments that name no View or no variable of this run (ticket 23): one warning each, for the whole Trace.
  const holds = (fact: MagicFact) => ordered.some((s) => appliesTo(fact, work[s].labels, work[s].labelIn))
  return { structures, structureOf, trees, linkClasses, listHandleClasses, graphClasses, magicNotes: magicWarnings(trace.hints.magic, holds) }
}

// Whether a set, dict or queue overlays a graph (ticket 64): at every Step where the graph exists (from `graphAppears`), each
// member the Structure holds is one of the graph's vertices over its lifetime (its layout's places), and some Step holds one.
// `life` is the Structure's own lifetime; each Shape holds from its Step to the Step before the next one.
function overlaysGraph(life: Lifetime, plan: GraphPlan, graphAppears: number, steps: number): boolean {
  const vertices = new Set(plan.layout.places.map((place) => place.id))
  let linked = false
  for (let i = 0; i < life.shapes.length; i++) {
    const last = i + 1 < life.shapes.length ? life.at[i + 1] - 1 : steps - 1
    if (last < graphAppears) continue
    const shape = life.shapes[i]
    for (const root of shape.roots) {
      const ids = memberIdsOf(root, plan.kind, shape.ctx.heap)
      if (ids === null) return false
      for (const id of ids) {
        if (id === null || !vertices.has(id)) return false
        linked = true
      }
    }
  }
  return linked
}

const cache = new WeakMap<TraceStore, Analysis>()

// The analysis of a Trace, worked out on first use and kept for that Trace.
export function analysisOf(store: TraceStore): Analysis {
  let analysis = cache.get(store)
  if (!analysis) cache.set(store, (analysis = analyse(store.trace)))
  return analysis
}

// One Structure over its whole lifetime (D25), for rules that are checked Step by Step outside the detectors (graph.ts):
// the Shape at every Step where a member is present, and the names of the variables that point into it. Each Shape's
// Heap holds only the Structure's own members, which is all its rules read (a member refers only to members of its
// Structure). Nothing here is cached: it is a test and rule helper, not a per-Step path.
export interface Lifetime {
  readonly shapes: readonly Shape[]
  readonly labels: ReadonlySet<string>
  // The Step of each Shape (ticket 64): a Shape holds from its Step until the next one.
  readonly at: readonly number[]
}

// The Trace-wide facts a Shape carries besides its Heap (the same for every Step of the Trace).
type ShapeFacts = Omit<LinkedContext & TreeFacts, 'heap'>

// The lifetime of the Structure with these members: its Shape at every Step where a member is present, and the names of the
// variables that point into it. `labels`, when the caller already has them (the analysis's sweep), are not worked out again:
// that is the costly part of a lifetime, since it walks the Heap reachable from every Frame at every Step.
function lifetimeFrom(steps: readonly Step[], members: readonly number[], facts: ShapeFacts, labels?: ReadonlySet<string>): Lifetime {
  const memberIds = new Set(members)
  const heap = new Map<number, HeapObj>()
  const frames = new Map<number, Frame>()
  const names = new Set<string>()
  const shapes: Shape[] = []
  const at: number[] = []
  for (let k = 0; k < steps.length; k++) {
    const step = steps[k]
    let changed = false
    for (const [key, obj] of Object.entries(step.heapDelta)) {
      heap.set(Number(key), obj)
      changed ||= memberIds.has(Number(key))
    }
    for (const [key, frame] of Object.entries(step.frameDelta)) frames.set(Number(key), frame)
    if (labels === undefined) {
      const stack = step.stack.map((id) => frames.get(id)).filter((f): f is Frame => f !== undefined)
      for (const frame of stack) {
        for (const [name, value] of Object.entries(frame.locals)) if (value.k === 'ref' && memberIds.has(value.id)) names.add(name)
      }
      for (const [id, owner] of reachableOwners(heap, stack)) if (memberIds.has(id)) names.add(owner.name)
    }
    // A member's Shape changes only when a member's Heap object does (presence only grows through the Heap delta), so a Step
    // without one repeats the Shape before it. Repeats change no rule's answer, so they are not built again (ticket 52's cost).
    if (!changed) continue
    const present = members.filter((id) => heap.has(id))
    if (present.length === 0) continue
    const own = new Map(present.map((id) => [id, heap.get(id)!] as const))
    const { roots } = presentRoots(members, own)
    shapes.push({
      ids: present,
      members: present.map((id) => own.get(id)!),
      roots: roots.map((id) => own.get(id)!),
      ctx: { heap: own, ...facts },
    })
    at.push(k)
  }
  return { shapes, labels: labels ?? names, at }
}

export function lifetimeOf(store: TraceStore, index: number): Lifetime {
  const analysis = analysisOf(store)
  const info = analysis.structures.find((s) => s.index === index)
  if (info === undefined) return { shapes: [], labels: new Set<string>(), at: [] }
  const facts = {
    nodeClasses: analysis.linkClasses,
    listHandleClasses: analysis.listHandleClasses,
    classes: analysis.trees.classes,
    handleClasses: analysis.trees.handleClasses,
  }
  return lifetimeFrom(store.trace.steps, info.members, facts)
}

// Whether a Heap object refers to anything (a root holding a reference may be a graph's adjacency structure, ticket 52).
function holdsReference(obj: HeapObj): boolean {
  if (obj.t === 'dict') return obj.entries.some(([, value]) => value.k === 'ref')
  if (obj.t === 'instance') return false
  return obj.items.some((value) => value.k === 'ref')
}
