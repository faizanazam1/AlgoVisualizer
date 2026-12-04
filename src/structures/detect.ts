// Detection: ranked Candidates per Structure (DESIGN.md sections 6 and 7; D9, D34; tickets 11, 14 and 15).
//
// A detector has two checks. Its shape check (`fits`) says whether the View fits the Structure's members at one Step;
// a Candidate is offered only if that holds at every Step of the Structure's lifetime (D25), so the View never changes
// while the user scrubs. Its evidence check (`tierOf`) says whether what the code does with the Structure points at
// this View, and at which tier: static usage, a runtime shape, or a name hint. Candidates are ranked by tier, then by
// the order of DETECTORS. The D34 priority is `# viz:` comment > static usage > runtime shape > name hints > default >
// fallback; a `# viz:` comment that names one of the Structure's variables ranks its View first.
//
// The linked list (ticket 15) is a runtime shape: its shape check is the node rule of D36, and the one class-level
// fact it needs (which classes are list nodes) is worked out once per Trace and handed in as `Shape.ctx`.
import type { HeapObj } from '../trace/types'
import { holdsAsLinkedList, type LinkedContext } from './linkedList'
import { holdsAsRecord } from './record'
import { HEAP_NAMES, isHeapUsage } from './heap'
import { treeShape, type TreeFacts } from './tree'
import { gridFits, intKeysFit } from './grid'

// `grid` and `overlay` (tickets 21 and 22) are not detected from the Structure's own shape alone: `overlay` is a View a
// set, queue or stack takes when it is drawn on a grid's Card (cards.ts), so it is never a detector's Candidate.
export type ViewId =
  | 'array'
  | 'stack'
  | 'queue'
  | 'heap'
  | 'hashMap'
  | 'set'
  | 'linked'
  | 'binary'
  | 'nary'
  | 'trie'
  | 'graph'
  | 'grid'
  | 'record'
  | 'raw'
  | 'overlay'

export type Tier = 'magic' | 'static' | 'runtime' | 'name' | 'default' | 'fallback'

const TIER_ORDER: readonly Tier[] = ['magic', 'static', 'runtime', 'name', 'default', 'fallback']

export const VIEW_LABEL: Readonly<Record<ViewId, string>> = {
  array: 'Array',
  stack: 'Stack',
  queue: 'Queue',
  heap: 'Heap',
  hashMap: 'Hash map',
  set: 'Set',
  linked: 'Linked list',
  binary: 'Binary tree',
  nary: 'N-ary tree',
  trie: 'Trie',
  graph: 'Graph',
  grid: 'Grid',
  record: 'Record',
  raw: 'Raw value',
  overlay: 'Overlay on grid',
}

export interface Candidate {
  readonly view: ViewId
  readonly tier: Tier
}

// What the code does with a Structure, over its whole lifetime (not per Step). `ops` are the static usage ops
// (tracer section 4) of every (function, variable) pair that a Label of the Structure names; `names` are the variables
// that point into it; `deque` says whether a deque is one of its members (a runtime shape).
export interface Evidence {
  readonly ops: ReadonlySet<string>
  readonly names: ReadonlySet<string>
  readonly deque: boolean
  // Whether the Structure holds a tree node at some Step (ticket 16): a tree needs a node to be drawn as one.
  readonly nodes: boolean
  // The graph rule's tier over the lifetime (graph.ts, ticket 52; D73), or null when no link evidence or no graph shape.
  readonly graph?: Tier | null
  // Grid evidence (tickets 21 and 22): a name of the Structure is indexed with two subscripts (`twoD`); a dict is a
  // member at some Step (`dict`); a root is a list of tuples at some Step (`tuples`); the most rows a grid root had at
  // one Step (`rowsMax`).
  readonly twoD: boolean
  readonly dict: boolean
  readonly tuples: boolean
  readonly rowsMax: number
}

// The members present at one Step, their Heap ids (the same order), and the roots among them (the entry points of the
// Structure, DESIGN.md section 5). `ctx` is the Heap at this Step and the Trace-wide classes (ShapeContext), for the
// shape rules that need them.
export interface Shape {
  readonly ids: readonly number[]
  readonly members: readonly HeapObj[]
  readonly roots: readonly HeapObj[]
  readonly ctx: ShapeContext
}

// The Heap at one Step, and the Trace-wide facts the shape rules use: the linked-list node classes (ticket 15) and the
// tree classes and handles (ticket 16).
export type ShapeContext = LinkedContext & TreeFacts

export interface Detector {
  readonly view: ViewId
  // Whether this View fits the Structure's members at one Step.
  fits(shape: Shape): boolean
  // The tier of this View's evidence, or null when nothing in the code points at it.
  tierOf(evidence: Evidence): Tier | null
}

const STACK_NAMES: readonly string[] = ['stack', 'stk', 'st']
const QUEUE_NAMES: readonly string[] = ['queue', 'q']
// Operations a stack allows (DESIGN.md section 6): append, pop(), len(), and a constant negative read such as stack[-1].
const STACK_OPS: ReadonlySet<string> = new Set(['append', 'pop', 'len'])
const NEGATIVE_READ = /^read\[-\d+\]$/
const QUEUE_OPS: readonly string[] = ['pop(0)', 'popleft', 'insert(0)']

// A list used only as a stack. It needs a pop, so a list that is only appended to (a result list) stays an array.
export function isStackUsage(ops: ReadonlySet<string>): boolean {
  return ops.has('pop') && [...ops].every((op) => STACK_OPS.has(op) || NEGATIVE_READ.test(op))
}

export function isQueueUsage(ops: ReadonlySet<string>): boolean {
  return QUEUE_OPS.some((op) => ops.has(op))
}

function namedAny(names: ReadonlySet<string>, hints: readonly string[]): boolean {
  return hints.some((hint) => names.has(hint))
}

const isSequenceLike = (m: HeapObj) => m.t === 'list' || m.t === 'deque'

// Order matters: it is the tie-break within a tier.
export const DETECTORS: readonly Detector[] = [
  {
    view: 'stack',
    fits: ({ members }) => members.length > 0 && members.every(isSequenceLike),
    tierOf: ({ ops, names }) => (isStackUsage(ops) ? 'static' : namedAny(names, STACK_NAMES) ? 'name' : null),
  },
  {
    view: 'queue',
    fits: ({ members }) => members.length > 0 && members.every(isSequenceLike),
    tierOf: ({ ops, names, deque }) =>
      isQueueUsage(ops) ? 'static' : deque ? 'runtime' : namedAny(names, QUEUE_NAMES) ? 'name' : null,
  },
  {
    // A list that heappush, heappop, heapify, heappushpop or heapreplace works on is a heap (ticket 19; D34). Those calls are
    // static evidence; the name hints heap and pq are the fallback. Any list fits, as it does an array, and the rank puts
    // the heap ahead of the array. merge, nlargest and nsmallest do not count (see isHeapUsage).
    view: 'heap',
    fits: ({ members }) => members.length > 0 && members.every((m) => m.t === 'list'),
    tierOf: ({ ops, names }) => (isHeapUsage(ops) ? 'static' : namedAny(names, HEAP_NAMES) ? 'name' : null),
  },
  {
    // A list of lists is an array of lists here; the grid View takes over those once it exists (ticket 21).
    view: 'array',
    fits: ({ members }) => members.length > 0 && members.every((m) => m.t === 'list'),
    tierOf: () => 'default',
  },
  {
    // Containers of containers are drawn inline inside the dict (D28), so the members may be any container.
    view: 'hashMap',
    fits: ({ members, roots }) =>
      roots.length > 0 && roots.every((m) => m.t === 'dict') && members.every((m) => m.t !== 'instance'),
    tierOf: () => 'default',
  },
  {
    view: 'set',
    fits: ({ members, roots }) => roots.length > 0 && roots.every((m) => m.t === 'set') && members.every((m) => m.t === 'set'),
    tierOf: () => 'default',
  },
  {
    // The shape is the evidence here: a Structure of list nodes is a linked list (DESIGN.md section 6, D36).
    view: 'linked',
    fits: ({ members, ctx }) => holdsAsLinkedList(members, ctx),
    tierOf: () => 'runtime',
  },
  // Trees are judged by their shape too (ticket 16): binary by left and right, n-ary by a children list, a trie by a
  // children dict. A tree with a cycle, or a shared child, is none of them and falls back to the record View.
  { view: 'binary', fits: ({ ids, ctx }) => treeShape(ids, ctx, 'binary') !== null, tierOf: ({ nodes }) => (nodes ? 'runtime' : null) },
  { view: 'nary', fits: ({ ids, ctx }) => treeShape(ids, ctx, 'nary') !== null, tierOf: ({ nodes }) => (nodes ? 'runtime' : null) },
  { view: 'trie', fits: ({ ids, ctx }) => treeShape(ids, ctx, 'trie') !== null, tierOf: ({ nodes }) => (nodes ? 'runtime' : null) },
  {
    // Graphs (ticket 52, D68, D73). The shape is worked out over the whole lifetime by the analysis (graph.ts), which also
    // sets this Candidate's liveness: `fits` here is always true, and `tierOf` is the rule's tier from the evidence.
    view: 'graph',
    fits: () => true,
    tierOf: ({ graph }) => graph ?? null,
  },
  {
    // A list of lists of primitives, a list of same-length tuples, or a dict keyed by (row, column) (tickets 21 and 22).
    // Evidence: a 2-D subscript is static (`dp[i][j]`); a list of lists with two or more rows is a runtime shape; tuple
    // rows are an alternative to the array, which keeps the default (D58); a dict is a fallback behind the hash map (D59).
    view: 'grid',
    fits: ({ members, roots, ctx }) => gridFits(members, roots, ctx.heap),
    tierOf: ({ dict, twoD, tuples, rowsMax }) =>
      dict ? 'fallback' : twoD ? 'static' : tuples ? 'default' : rowsMax >= 2 ? 'runtime' : null,
  },
  {
    // A dict whose keys are all non-negative ints is an array of its values, behind the hash map (D59).
    view: 'array',
    fits: ({ members, roots }) => intKeysFit(members, roots),
    tierOf: () => 'fallback',
  },
  {
    // Any other instance (D36): a table of its attributes.
    view: 'record',
    fits: ({ roots }) => holdsAsRecord(roots),
    tierOf: () => 'default',
  },
  { view: 'raw', fits: () => true, tierOf: () => 'fallback' },
]

// Ranks the Candidates. `fits[i]` says whether DETECTORS[i]'s shape held at every Step of the lifetime. The Views a
// `# viz:` comment forces (`magicViews`, accepted by magic.ts, in the order the comments appear) rank first, whatever
// their evidence; the others follow by tier, then by the order of DETECTORS. A View is listed once, at its best rank.
export function rankCandidates(fits: readonly boolean[], evidence: Evidence, magicViews: readonly ViewId[]): Candidate[] {
  const ranked: { candidate: Candidate; order: number; magic: number }[] = []
  DETECTORS.forEach((detector, order) => {
    if (!fits[order]) return
    const magic = magicViews.indexOf(detector.view)
    const tier = magic >= 0 ? 'magic' : detector.tierOf(evidence)
    if (tier === null) return
    ranked.push({ candidate: { view: detector.view, tier }, order, magic: magic >= 0 ? magic : Infinity })
  })
  ranked.sort(
    (a, b) =>
      TIER_ORDER.indexOf(a.candidate.tier) - TIER_ORDER.indexOf(b.candidate.tier) || a.magic - b.magic || a.order - b.order,
  )
  return ranked
    .map((r) => r.candidate)
    .filter((candidate, i, all) => all.findIndex((other) => other.view === candidate.view) === i)
}
