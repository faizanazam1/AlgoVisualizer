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
import { NO_ROOM, stackHeight, TAG_GAP, TAG_HEIGHT, tagWidth, type Box, type LabelRoom } from './tags'

export const NODE_WIDTH = 56
export const NODE_HEIGHT = 40
// The least horizontal space between neighbours in a row: the straight `next` arrow is drawn across it. The space grows when
// the widest tag needs it, so neighbouring tag stacks never meet (ticket 60, D83).
export const NODE_GAP = 40
// Clear room kept between two neighbouring tag stacks: the lane where a curved arrow rises or falls between columns.
const LANE = 16
// Room at the top of each row band for the level part of curved `next` arrows, above the tags.
const ARC_ROOM = 24
// Between a node and the lowest tag of its stack.
export const LABEL_GAP = 4
// Room under each row for the `prev` and extra arrows that bow under it: the deepest bow, its arrowhead and a margin, and
// FAN_STEP more for each further extra arrow leaving one node (they fan out).
const BELOW = 44
const FAN_STEP = 12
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

// The extra links (`random` and other links to instances, not the chain link or `prev`) one node holds: they fan out under
// its row, so the analysis reserves room for the most of them (ticket 60).
export function extraLinkCount(obj: HeapObj, heap: ReadonlyMap<number, HeapObj>): number {
  if (obj.t !== 'instance') return 0
  const next = nextAttrOf(obj, heap)
  return Object.entries(obj.attrs).filter(([name, value]) => name !== next && name !== 'prev' && instanceRefId(value, heap) !== null).length
}

// Lays out the instance Heap objects `ids` as chains of nodes, with their arrows, in the room reserved over the Trace.
export function layoutLinked(ids: readonly number[], heap: ReadonlyMap<number, HeapObj>, room: LinkedRoom = NO_LINKED_ROOM): LinkedLayout {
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
  const geo = linkedGeometry(room)
  const nodes: LinkedNode[] = ordered.map((id) => {
    const { row, col } = placed.get(id)!
    return { id, row, col, x: geo.padX + col * geo.pitch, y: row * geo.rowPitch + geo.nodeTop }
  })
  const at = new Map(nodes.map((node) => [node.id, node]))
  // Arrows into one node from above, and extra arrows out of one node, are numbered so that they fan out.
  const into = new Map<number, number>()
  const outOf = new Map<number, number>()
  const extras = new Map<number, number>()
  for (const edge of raw) if (edge.kind === 'random' || edge.kind === 'other') extras.set(edge.from, (extras.get(edge.from) ?? 0) + 1)
  const edges: LinkedEdge[] = raw.map((edge) => {
    const a = at.get(edge.from)!
    const b = at.get(edge.to)!
    let d: string
    if (edge.kind === 'next') {
      const straight = a.row === b.row && b.col === a.col + 1
      const i = straight ? 0 : (into.get(b.id) ?? 0)
      if (!straight) into.set(b.id, i + 1)
      d = nextPath(a, b, i, geo)
    } else {
      const i = edge.kind === 'prev' ? 0 : (outOf.get(a.id) ?? 0)
      if (edge.kind !== 'prev') outOf.set(a.id, i + 1)
      d = underPath(edge.kind, a, b, i, edge.kind === 'prev' ? 1 : extras.get(a.id)!, geo)
    }
    return { ...edge, d }
  })
  return { nodes, edges, size: linkedSize(cols, rows.length, room), doubly: edges.some((edge) => edge.kind === 'prev') }
}

// The room a linked list's drawing reserves over the whole Trace (ticket 60, D83): its tags, and the most extra arrows
// (`random` and other links) that leave one node, which fan out under the row.
export interface LinkedRoom {
  readonly labels: LabelRoom
  readonly fan: number
}

export const NO_LINKED_ROOM: LinkedRoom = { labels: NO_ROOM, fan: 0 }

// The numbers a layout with this room uses. A row band is, from the top: the level room of curved `next` arrows, the tag
// stacks, the nodes, and the room for the arrows that bow under the row.
interface LinkedGeometry {
  // From one column to the next, and the clear gap between two nodes.
  readonly pitch: number
  readonly gap: number
  readonly padX: number
  // The top of a node within its row band, and the height of a band.
  readonly nodeTop: number
  readonly rowPitch: number
}

function linkedGeometry(room: LinkedRoom): LinkedGeometry {
  const pitch = Math.max(NODE_WIDTH + NODE_GAP, room.labels.width + LANE)
  const gap = pitch - NODE_WIDTH
  const labels = room.labels.count > 0 ? stackHeight(room.labels.count) + LABEL_GAP : 0
  const below = BELOW + FAN_STEP * Math.max(0, room.fan - 1)
  return { pitch, gap, padX: gap / 2 + 8, nodeTop: ARC_ROOM + labels, rowPitch: ARC_ROOM + labels + NODE_HEIGHT + below }
}

// The content size of a linked list with `cols` nodes in its longest row and `rows` rows.
export function linkedSize(cols: number, rows: number, room: LinkedRoom): Size {
  if (cols === 0 || rows === 0) return NO_SIZE
  const geo = linkedGeometry(room)
  return { width: 2 * geo.padX + cols * NODE_WIDTH + (cols - 1) * geo.gap, height: rows * geo.rowPitch }
}

// The boxes of a node's tags, top first (ticket 60): a stack centred over the node, its lowest tag LABEL_GAP above it.
export function linkedTagBoxes(node: Pick<LinkedNode, 'x' | 'y'>, labels: readonly string[]): Box[] {
  const cx = node.x + NODE_WIDTH / 2
  return labels.map((name, i) => {
    const width = tagWidth(name)
    const fromBottom = labels.length - 1 - i
    return { x: cx - width / 2, y: node.y - LABEL_GAP - TAG_HEIGHT - fromBottom * (TAG_HEIGHT + TAG_GAP), width, height: TAG_HEIGHT }
  })
}

// A `next` arrow. To the following node in its row it is straight. Any other (a cycle back, a shared tail joining a row
// above) leaves the node's right side, rises in the lane right of it to the level room over the target's row, runs along
// it, and falls in the lane left of the target into its left side (ticket 60): lanes and level room hold no tags, so the
// arrow never crosses one. The i-th such arrow into one node is drawn a little apart from the others.
function nextPath(a: LinkedNode, b: LinkedNode, i: number, geo: LinkedGeometry): string {
  const w = NODE_WIDTH
  if (a.row === b.row && b.col === a.col + 1) return `M ${a.x + w} ${a.y + NODE_HEIGHT / 2} L ${b.x} ${b.y + NODE_HEIGHT / 2}`
  const k = i % 3
  const xa = a.x + w + geo.gap / 2
  const xb = b.x - geo.gap / 2 - 3 * k
  const level = b.row * geo.rowPitch + 6 + 6 * k
  const ya = a.y + 12
  const yb = b.y + 6 + 4 * k
  return `M ${a.x + w} ${ya} L ${xa} ${ya} L ${xa} ${level} L ${xb} ${level} L ${xb} ${yb} L ${b.x} ${yb}`
}

// A `prev` or extra arrow (`random`, other links), the i-th of `n` extra arrows out of its node. Within a row it bows under
// the row: `prev` a little, the extra ones further, each deeper than the one before and leaving from its own point, so they
// fan out; one back to its own node is a loop under it. Between rows it drops into the room under its row, runs along it,
// and enters the target's left side through the lane left of it, so it never crosses the tags of a row (ticket 60).
function underPath(kind: LinkKind, a: LinkedNode, b: LinkedNode, i: number, n: number, geo: LinkedGeometry): string {
  const h = NODE_HEIGHT
  const shift = kind === 'prev' ? 0 : (i - (n - 1) / 2) * 6
  const ax = a.x + NODE_WIDTH / 2 + shift
  const bx = b.x + NODE_WIDTH / 2 + shift
  if (a.row !== b.row) {
    const below = a.y + h + 12 + 6 * i
    const lane = b.x - geo.gap / 2 + 4
    const yb = b.y + 30
    return `M ${ax} ${a.y + h} L ${ax} ${below} L ${lane} ${below} L ${lane} ${yb} L ${b.x} ${yb}`
  }
  if (a.id === b.id) {
    const reach = 36 + 12 * i
    const cx = a.x + NODE_WIDTH / 2
    const spread = 6 + 4 * i
    return `M ${cx - spread} ${a.y + h} C ${cx - spread - 18} ${a.y + h + reach} ${cx + spread + 18} ${a.y + h + reach} ${cx + spread} ${a.y + h}`
  }
  const reach = kind === 'prev' ? 2 * BOW : 4 * BOW + 24 * i
  return `M ${ax} ${a.y + h} Q ${(ax + bx) / 2} ${a.y + h + reach} ${bx} ${b.y + h}`
}
