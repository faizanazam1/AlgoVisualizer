// Linked lists (DESIGN.md sections 6, 7 and 10; D36; ticket 15). Pure: it decides whether a Structure is a linked
// list (detection) and lays its nodes out (the View). Nothing here runs user code.
//
// Detection (D36): a node has a `next` attribute, or else exactly one attribute that refers to an instance of its
// own class (the structural fallback, so a user class with other names works). Attributes named left, right or
// children belong to trees (ticket 16), so such an instance is not a list node by the fallback.
//
// Partly built nodes: a constructor sets attributes one at a time, so a node can be seen with no link yet. Such a
// node (no reference attributes at all) is accepted when its class is a list node class, that is, some instance of
// the class is a list node at some Step of the Trace (`linkNodeClasses`). A Point with no links is therefore never
// a linked list, while a Link built one attribute at a time is one from the start.
//
// Layout: `next` links make the chains. Each chain is one row, left to right; a chain starts at a node no other node
// links to (or, in a cycle, at its lowest id). A link that joins a node already placed (a shared tail, a cycle back)
// is drawn as an arrow to that node, so rows link up. A node is keyed by its Heap id, so it animates between Steps.
import type { HeapObj, Step, Value } from '../trace/types'
import { NO_SIZE, type Size } from './layout'

export const NODE_WIDTH = 56
export const NODE_HEIGHT = 40
// Horizontal space between neighbours in a row: the straight `next` arrow is drawn across it.
export const NODE_GAP = 40
// Vertical space between rows, where links from one row to the next are drawn.
export const ROW_GAP = 56
// Room above the first row (labels, arcs) and below the last (prev and random arcs).
const TOP = 60
const BOTTOM = 72
const PAD_X = 12
// How far a curved arrow bows out from the line between its ends.
export const BOW = 16

// Attribute names with a meaning here: `next` (the chain), `prev` (doubly linked), `random` (an extra arrow).
const LINK_NAMES: ReadonlySet<string> = new Set(['next', 'prev', 'random'])
const TREE_NAMES: readonly string[] = ['left', 'right', 'children']

export type LinkKind = 'next' | 'prev' | 'random' | 'other'

type Instance = Extract<HeapObj, { t: 'instance' }>

export interface LinkedNode {
  readonly id: number
  readonly row: number
  readonly col: number
  readonly x: number
  readonly y: number
}

export interface LinkedEdge {
  readonly from: number
  readonly to: number
  readonly kind: LinkKind
  // SVG path data, in the same pixel space as the nodes.
  readonly d: string
}

export interface LinkedLayout {
  readonly nodes: readonly LinkedNode[]
  readonly edges: readonly LinkedEdge[]
  readonly size: Size
  // True when some node has a `prev` link.
  readonly doubly: boolean
}

// The Heap id a value refers to when that object is an instance, or null.
export function instanceRefId(value: Value, heap: ReadonlyMap<number, HeapObj>): number | null {
  if (value.k !== 'ref') return null
  return heap.get(value.id)?.t === 'instance' ? value.id : null
}

// Whether an attribute value refers to an instance of the node's own class (the structural fallback).
function ownClassRef(value: Value, cls: string, heap: ReadonlyMap<number, HeapObj>): boolean {
  const id = instanceRefId(value, heap)
  return id !== null && (heap.get(id) as Instance).cls === cls
}

// The attribute that holds a node's chain link: `next` by name, else its one attribute of its own class.
export function nextAttrOf(obj: Instance, heap: ReadonlyMap<number, HeapObj>): string | null {
  if ('next' in obj.attrs) return 'next'
  const own = Object.entries(obj.attrs).filter(([, value]) => ownClassRef(value, obj.cls, heap))
  return own.length === 1 ? own[0][0] : null
}

// The chain attribute of each node class among `ids`. A node whose link is still None has no own-class reference, so
// it takes the name its class's other nodes use (a Link built with successor=None keeps `successor`).
export function chainNamesOf(ids: readonly number[], heap: ReadonlyMap<number, HeapObj>): ReadonlyMap<string, string> {
  const names = new Map<string, string>()
  for (const id of ids) {
    const obj = heap.get(id)
    if (obj?.t !== 'instance' || names.has(obj.cls)) continue
    const name = nextAttrOf(obj, heap)
    if (name !== null) names.set(obj.cls, name)
  }
  return names
}

// Whether a Heap object is a list node by its attributes (see the header).
export function isLinkNode(obj: HeapObj, heap: ReadonlyMap<number, HeapObj>): boolean {
  if (obj.t !== 'instance') return false
  const next = obj.attrs.next
  if (next !== undefined) return next.k === 'prim' ? next.v === null : instanceRefId(next, heap) !== null
  if (TREE_NAMES.some((name) => name in obj.attrs)) return false
  return Object.values(obj.attrs).filter((value) => ownClassRef(value, obj.cls, heap)).length === 1
}

function hasReference(obj: Instance): boolean {
  return Object.values(obj.attrs).some((value) => value.k === 'ref')
}

// The classes that have a list node at some Step of the Trace. Worked out once per Trace.
export function linkNodeClasses(steps: readonly Step[]): ReadonlySet<string> {
  const heap = new Map<number, HeapObj>()
  const classes = new Set<string>()
  for (const step of steps) {
    for (const [key, obj] of Object.entries(step.heapDelta)) heap.set(Number(key), obj)
    for (const obj of Object.values(step.heapDelta)) {
      if (obj.t === 'instance' && !classes.has(obj.cls) && isLinkNode(obj, heap)) classes.add(obj.cls)
    }
  }
  return classes
}

export interface LinkedContext {
  // The Heap at the Step being detected, by id.
  readonly heap: ReadonlyMap<number, HeapObj>
  // See linkNodeClasses.
  readonly nodeClasses: ReadonlySet<string>
}

// The linked-list Candidate (DESIGN.md section 6): every member of the Structure is a list node, or a node still
// being built whose class is a list node class. A Structure with a container in it is not a linked list.
export function holdsAsLinkedList(members: readonly HeapObj[], ctx: LinkedContext): boolean {
  return members.every(
    (obj) =>
      isLinkNode(obj, ctx.heap) || (obj.t === 'instance' && !hasReference(obj) && ctx.nodeClasses.has(obj.cls)),
  ) && members.length > 0
}

// The values a node shows as text: its attributes that are not links, the chain attribute `chain` (from
// chainNamesOf) excluded too.
export function nodeValueAttrs(obj: Instance, heap: ReadonlyMap<number, HeapObj>, chain: string | undefined): [string, Value][] {
  return Object.entries(obj.attrs).filter(
    ([name, value]) => !LINK_NAMES.has(name) && name !== chain && instanceRefId(value, heap) === null,
  )
}

// Lays out the instance Heap objects `ids` as chains of nodes, with their arrows.
export function layoutLinked(ids: readonly number[], heap: ReadonlyMap<number, HeapObj>): LinkedLayout {
  const ordered = ids.filter((id) => heap.get(id)?.t === 'instance').sort((a, b) => a - b)
  if (ordered.length === 0) return { nodes: [], edges: [], size: NO_SIZE, doubly: false }
  const members = new Set(ordered)

  const raw: { from: number; to: number; kind: LinkKind }[] = []
  const nextOf = new Map<number, number>()
  const linkedTo = new Set<number>()
  const chainNames = chainNamesOf(ordered, heap)
  for (const id of ordered) {
    const obj = heap.get(id) as Instance
    const next = chainNames.get(obj.cls) ?? null
    for (const [name, value] of Object.entries(obj.attrs)) {
      const to = instanceRefId(value, heap)
      if (to === null || !members.has(to)) continue
      const kind: LinkKind = name === next ? 'next' : name === 'prev' ? 'prev' : name === 'random' ? 'random' : 'other'
      raw.push({ from: id, to, kind })
      if (kind === 'next') {
        nextOf.set(id, to)
        linkedTo.add(to)
      }
    }
  }

  // Chains: one row each. A walk stops at a node already placed, which is where a shared tail or a cycle joins.
  const placed = new Map<number, { row: number; col: number }>()
  const rows: number[][] = []
  const walk = (start: number) => {
    const chain: number[] = []
    let cur: number | undefined = start
    while (cur !== undefined && !placed.has(cur)) {
      placed.set(cur, { row: rows.length, col: chain.length })
      chain.push(cur)
      cur = nextOf.get(cur)
    }
    rows.push(chain)
  }
  for (const id of ordered) if (!linkedTo.has(id) && !placed.has(id)) walk(id)
  for (const id of ordered) if (!placed.has(id)) walk(id)

  const cols = Math.max(...rows.map((row) => row.length))
  const nodes: LinkedNode[] = ordered.map((id) => {
    const { row, col } = placed.get(id)!
    return { id, row, col, x: PAD_X + col * (NODE_WIDTH + NODE_GAP), y: TOP + row * (NODE_HEIGHT + ROW_GAP) }
  })
  const at = new Map(nodes.map((node) => [node.id, node]))
  const size: Size = {
    width: 2 * PAD_X + cols * NODE_WIDTH + (cols - 1) * NODE_GAP,
    height: TOP + rows.length * NODE_HEIGHT + (rows.length - 1) * ROW_GAP + BOTTOM,
  }
  const edges: LinkedEdge[] = raw.map((edge) => ({
    ...edge,
    d: edgePath(edge.kind, at.get(edge.from)!, at.get(edge.to)!),
  }))
  return { nodes, edges, size, doubly: edges.some((edge) => edge.kind === 'prev') }
}

// The path of one arrow. A `next` to the following node in the same row is straight; other `next` links rise over
// the row, or drop into the row below. `prev` and the extra links bow under the row, the random ones further, so
// they stay apart.
function edgePath(kind: LinkKind, a: LinkedNode, b: LinkedNode): string {
  const w = NODE_WIDTH
  const h = NODE_HEIGHT
  const ax = a.x + w / 2
  const bx = b.x + w / 2
  if (kind === 'next') {
    if (a.row === b.row && b.col === a.col + 1) return `M ${a.x + w} ${a.y + h / 2} L ${b.x} ${b.y + h / 2}`
    if (b.row > a.row) return `M ${ax} ${a.y + h} Q ${(ax + bx) / 2} ${(a.y + h + b.y) / 2} ${bx} ${b.y}`
    return `M ${ax} ${a.y} Q ${(ax + bx) / 2} ${Math.min(a.y, b.y) - 2 * BOW} ${bx} ${b.y}`
  }
  const base = Math.max(a.y, b.y) + h
  const reach = kind === 'prev' ? 2 * BOW : 4 * BOW
  return `M ${ax} ${a.y + h} Q ${(ax + bx) / 2} ${base + reach} ${bx} ${b.y + h}`
}
