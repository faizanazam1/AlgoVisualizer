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

export type ViewId = 'array' | 'stack' | 'queue' | 'heap' | 'hashMap' | 'set' | 'linked' | 'binary' | 'nary' | 'trie' | 'record' | 'raw'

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
  record: 'Record',
  raw: 'Raw value',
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
    // A list used with heapq is a heap (ticket 19; D34). A heapq call is static evidence; the name hints heap and pq are the
    // fallback. Any list fits, as it does an array, and the rank puts the heap ahead of the array.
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
    // Any other instance (D36): a table of its attributes.
    view: 'record',
    fits: ({ roots }) => holdsAsRecord(roots),
    tierOf: () => 'default',
  },
  { view: 'raw', fits: () => true, tierOf: () => 'fallback' },
]

// The View a `# viz: <var> as <view>` comment names, if it is one this app has (the author's words, DESIGN.md section 4).
export function viewNamed(text: string): ViewId | null {
  const words = text.trim().toLowerCase().replace(/\s+/g, ' ')
  if (words === 'array') return 'array'
  if (words === 'stack') return 'stack'
  if (words === 'queue') return 'queue'
  if (words === 'heap') return 'heap'
  if (words === 'hash map') return 'hashMap'
  if (words === 'set') return 'set'
  if (words === 'raw' || words === 'raw value') return 'raw'
  if (words === 'linked list') return 'linked'
  if (words === 'binary tree') return 'binary'
  if (words === 'n-ary tree') return 'nary'
  if (words === 'trie') return 'trie'
  if (words === 'record') return 'record'
  return null
}

// Ranks the Candidates. `fits[i]` says whether DETECTORS[i]'s shape held at every Step of the lifetime. A View a
// `# viz:` comment names (`magicViews`) ranks first, whatever its evidence, if its shape fits.
export function rankCandidates(
  fits: readonly boolean[],
  evidence: Evidence,
  magicViews: ReadonlySet<ViewId>,
): Candidate[] {
  const ranked: { candidate: Candidate; order: number }[] = []
  DETECTORS.forEach((detector, order) => {
    if (!fits[order]) return
    const tier = magicViews.has(detector.view) ? 'magic' : detector.tierOf(evidence)
    if (tier === null) return
    ranked.push({ candidate: { view: detector.view, tier }, order })
  })
  ranked.sort((a, b) => TIER_ORDER.indexOf(a.candidate.tier) - TIER_ORDER.indexOf(b.candidate.tier) || a.order - b.order)
  return ranked.map((r) => r.candidate)
}
