// Binary trees, n-ary trees and tries (DESIGN.md sections 6, 7 and 10; D15, D16, D36; ticket 16). Pure: it decides
// whether the members of a Structure are a tree at one Step (the shape check, which runs at every Step) and lays the
// nodes out. Nothing here runs user code.
//
// A node is an instance whose own attributes hold its children (D36):
// - `left` or `right` by name: a binary node, its children in those slots;
// - `children` holding a list: an n-ary node, its children in leaf order; holding a dict: a trie node, whose dict
//   keys are the edge labels;
// - otherwise exactly two attributes of its own class (not `parent`): a binary node, its children in definition order.
// `parent` is never a child, so it does not move anything; it is shown on hover only (cards.ts).
//
// A node whose slots are all empty (None, or an empty list) takes the slots its class has, as worked out once per Trace
// (`treeFactsOf`, the way linked lists take their node classes). A handle is an instance that is not a node but holds
// nodes (a `Trie` or `BST` object with a `root`): it is not drawn as a node, its nodes are drawn as the tree, and it is
// captioned. A tree is a forest in which every node has at most one parent and nothing cycles; anything else (a shared
// child, a cycle, a node of another kind) is not a tree, so the record View is used instead.
import { formatValue } from '../app/format'
import type { HeapObj, Step, Value } from '../trace/types'
import { NO_SIZE, type Size } from './layout'

export type TreeKind = 'binary' | 'nary' | 'trie'

// The attributes that hold a node's children: left and right (binary), or children (n-ary and trie).
export interface NodeSlots {
  readonly kind: TreeKind
  readonly slots: readonly string[]
}

// What the Trace says about its classes, worked out once per Trace.
export interface TreeFacts {
  // The slots of each class that has a node at some Step.
  readonly classes: ReadonlyMap<string, NodeSlots>
  // The classes whose instances hold nodes without being nodes (handles) at some Step.
  readonly handleClasses: ReadonlySet<string>
}

export interface TreeContext extends TreeFacts {
  // The Heap at the Step being looked at, by id.
  readonly heap: ReadonlyMap<number, HeapObj>
}

export type Instance = Extract<HeapObj, { t: 'instance' }>

// The attribute that is never a child (ticket 16).
export const PARENT = 'parent'

// A child of a node: the Heap id of the child, the slot it sits in (its index in NodeSlots.slots), and in a trie the edge
// label, which is the dict key.
export interface Kid {
  readonly to: number
  readonly slot: number
  readonly label: string | null
}

function targetOf(value: Value, heap: ReadonlyMap<number, HeapObj>): HeapObj | null {
  return value.k === 'ref' ? (heap.get(value.id) ?? null) : null
}

function isNone(value: Value): boolean {
  return value.k === 'prim' && value.v === null
}

// The slots an instance's attributes name, before their values are checked (see the header).
function namedSlots(obj: Instance, heap: ReadonlyMap<number, HeapObj>): NodeSlots | null {
  const children = obj.attrs.children as Value | undefined
  const holder = children === undefined ? null : targetOf(children, heap)
  if (holder?.t === 'dict') return { kind: 'trie', slots: ['children'] }
  if (holder?.t === 'list') return { kind: 'nary', slots: ['children'] }
  if ('left' in obj.attrs || 'right' in obj.attrs) return { kind: 'binary', slots: ['left', 'right'] }
  const own = Object.keys(obj.attrs).filter((name) => {
    const target = targetOf(obj.attrs[name], heap)
    return name !== PARENT && target?.t === 'instance' && target.cls === obj.cls
  })
  return own.length === 2 ? { kind: 'binary', slots: own } : null
}

// A child's value: a Kid, empty (None, or a child not delivered at this Step), or invalid (not a node).
type KidValue = Kid | 'empty' | 'invalid'

function kidOf(value: Value, heap: ReadonlyMap<number, HeapObj>, slot: number, label: string | null): KidValue {
  if (isNone(value)) return 'empty'
  if (value.k !== 'ref') return 'invalid'
  const target = heap.get(value.id)
  if (target === undefined) return 'empty'
  return target.t === 'instance' ? { to: value.id, slot, label } : 'invalid'
}

function labelOf(key: Value): string {
  return key.k === 'prim' && typeof key.v === 'string' ? key.v : formatValue(key)
}

// The children a node holds in its slots, in slot order, or null when a slot holds something that is not a node, None,
// or a container of nodes of the node's kind (a list for n-ary, a dict for a trie).
function kidsOf(obj: Instance, slots: NodeSlots, heap: ReadonlyMap<number, HeapObj>): Kid[] | null {
  const kids: Kid[] = []
  for (let slot = 0; slot < slots.slots.length; slot++) {
    const value = obj.attrs[slots.slots[slot]] as Value | undefined
    if (value === undefined || isNone(value)) continue
    // The (value, label) pairs this slot holds: one for a binary slot; the items of a list or the values of a dict otherwise.
    let pairs: [Value, string | null][] = [[value, null]]
    if (slots.kind === 'trie') {
      const holder = targetOf(value, heap)
      if (holder?.t !== 'dict') return null
      pairs = holder.entries.map(([key, item]): [Value, string] => [item, labelOf(key)])
    } else if (slots.kind === 'nary') {
      const holder = targetOf(value, heap)
      if (holder?.t !== 'list') return null
      pairs = holder.items.map((item): [Value, null] => [item, null])
    }
    for (const [item, label] of pairs) {
      const kid = kidOf(item, heap, slot, label)
      if (kid === 'invalid') return null
      if (kid !== 'empty') kids.push(kid)
    }
  }
  return kids
}

// The slots of a node named by its own attributes, when its children are valid. A `next` attribute makes a linked list
// node instead (ticket 15), so it is never a tree node.
function ownSlots(obj: Instance, heap: ReadonlyMap<number, HeapObj>): NodeSlots | null {
  if ('next' in obj.attrs) return null
  const named = namedSlots(obj, heap)
  return named !== null && kidsOf(obj, named, heap) !== null ? named : null
}

// Worked out once per Trace: the slots each class has, and the handle classes.
export function treeFactsOf(steps: readonly Step[]): TreeFacts {
  const heap = new Map<number, HeapObj>()
  const classes = new Map<string, NodeSlots>()
  for (const step of steps) {
    for (const [key, obj] of Object.entries(step.heapDelta)) heap.set(Number(key), obj)
    for (const obj of Object.values(step.heapDelta)) {
      if (obj.t !== 'instance' || classes.has(obj.cls)) continue
      const slots = ownSlots(obj, heap)
      if (slots !== null) classes.set(obj.cls, slots)
    }
  }
  // Handles need the node classes, so they are worked out in a second pass; a node is never a handle.
  const handleClasses = new Set<string>()
  const second = new Map<number, HeapObj>()
  const ctx: TreeContext = { heap: second, classes, handleClasses }
  for (const step of steps) {
    for (const [key, obj] of Object.entries(step.heapDelta)) second.set(Number(key), obj)
    for (const obj of Object.values(step.heapDelta)) {
      if (obj.t !== 'instance' || handleClasses.has(obj.cls) || nodeSlotsOf(obj, ctx) !== null) continue
      const held = nodesHeld(obj, ctx)
      if (held !== null && held.length > 0) handleClasses.add(obj.cls)
    }
  }
  return { classes, handleClasses }
}

// The slots of an instance at this Step when it is a node, or null (see the header).
export function nodeSlotsOf(obj: HeapObj, ctx: TreeContext): NodeSlots | null {
  if (obj.t !== 'instance' || 'next' in obj.attrs) return null
  const own = ownSlots(obj, ctx.heap)
  if (own !== null) return own
  const learned = ctx.classes.get(obj.cls)
  return learned !== undefined && kidsOf(obj, learned, ctx.heap) !== null ? learned : null
}

// The nodes an instance holds through its attributes, or null when it holds anything else: a reference to something that
// is not a node, or a tuple or frozenset (which may hold references). Values that are not references are allowed.
function nodesHeld(obj: Instance, ctx: TreeContext): number[] | null {
  const held: number[] = []
  for (const value of Object.values(obj.attrs)) {
    if (value.k === 'tuple' || value.k === 'frozenset') return null
    if (value.k !== 'ref') continue
    const target = ctx.heap.get(value.id)
    if (target === undefined) continue
    if (nodeSlotsOf(target, ctx) === null) return null
    held.push(value.id)
  }
  return held
}

// A handle: an instance that holds nodes, or that is of a class known to hold nodes (so an empty Trie is one).
function isHandle(obj: HeapObj, ctx: TreeContext): boolean {
  if (obj.t !== 'instance') return false
  const held = nodesHeld(obj, ctx)
  return held !== null && (held.length > 0 || ctx.handleClasses.has(obj.cls))
}

// The shape of a tree at one Step: its nodes with their children, the roots of its forest (ascending), and the handles
// that hold it, each with the nodes it holds.
export interface TreeShape {
  readonly kind: TreeKind
  readonly nodes: ReadonlyMap<number, { readonly obj: Instance; readonly slots: NodeSlots; readonly kids: readonly Kid[] }>
  readonly roots: readonly number[]
  readonly handles: readonly { readonly id: number; readonly nodes: readonly number[] }[]
}

// The tree of one kind that the Heap ids `ids` make at this Step, or null when they are not one. Containers among them
// (a node's children list) are members of the tree, and are drawn through their node.
export function treeShape(ids: readonly number[], ctx: TreeContext, kind: TreeKind): TreeShape | null {
  const nodes = new Map<number, { obj: Instance; slots: NodeSlots; kids: readonly Kid[] }>()
  const handles: { id: number; nodes: number[] }[] = []
  for (const id of ids) {
    const obj = ctx.heap.get(id)
    if (obj === undefined || obj.t !== 'instance') continue
    const slots = nodeSlotsOf(obj, ctx)
    if (slots !== null) {
      if (slots.kind !== kind) return null
      const kids = kidsOf(obj, slots, ctx.heap)
      if (kids === null) return null
      nodes.set(id, { obj, slots, kids })
    } else if (isHandle(obj, ctx)) {
      handles.push({ id, nodes: nodesHeld(obj, ctx) ?? [] })
    } else {
      return null
    }
  }
  // A handle that holds no node yet is an empty tree, so a Step with only a handle fits (the Structure is judged over its
  // lifetime, and needs a node at some Step to be offered as a tree at all: Evidence.nodes).
  if (nodes.size === 0 && handles.length === 0) return null

  // Each node has at most one parent, and a child is a node of this kind.
  const parentOf = new Map<number, number>()
  for (const [id, node] of nodes) {
    for (const kid of node.kids) {
      if (!nodes.has(kid.to) || parentOf.has(kid.to)) return null
      parentOf.set(kid.to, id)
    }
  }
  const roots = [...nodes.keys()].filter((id) => !parentOf.has(id)).sort((a, b) => a - b)

  // Every node is reached from a root: a cycle that no root leads to is not a tree either.
  const reached = new Set<number>()
  const todo = [...roots]
  while (todo.length > 0) {
    const id = todo.pop()!
    if (reached.has(id)) return null
    reached.add(id)
    for (const kid of nodes.get(id)!.kids) todo.push(kid.to)
  }
  return reached.size === nodes.size ? { kind, nodes, roots, handles } : null
}

// Geometry (ticket 16). A binary node sits at its in-order position; an n-ary or trie node at its leaf order, centred over
// its children. Depth gives the row.
export const TREE_NODE_WIDTH = 56
export const TREE_NODE_HEIGHT = 40
const SLOT_WIDTH = 72 // one position across: a node and the gap after it
const LEVEL_HEIGHT = 88 // one depth down: a node and the room for the edge to its children (trie labels sit there)
const PAD = 12
// Room above the top row: the caption of the handle (at the very top) and the Labels of the top row, between them.
const TOP = 40
const BOTTOM = 12

export interface TreeNodePos {
  readonly id: number
  readonly x: number
  readonly y: number
  readonly obj: Instance
  readonly slots: NodeSlots
}

export interface TreeEdgePos {
  readonly from: number
  readonly to: number
  readonly label: string | null
  readonly d: string
  // The middle of the edge, where a trie's label is drawn.
  readonly lx: number
  readonly ly: number
}

export interface TreeLayout {
  readonly kind: TreeKind
  readonly nodes: readonly TreeNodePos[]
  readonly edges: readonly TreeEdgePos[]
  // The content size of the drawing (not clamped: the Card scrolls inside it when it is bigger).
  readonly size: Size
  readonly handles: readonly { readonly id: number; readonly nodes: readonly number[] }[]
}

// The layout of the tree the ids make at this Step, or null when they are not a tree of this kind.
export function layoutTree(ids: readonly number[], ctx: TreeContext, kind: TreeKind): TreeLayout | null {
  const shape = treeShape(ids, ctx, kind)
  if (shape === null) return null
  const col = new Map<number, number>()
  const depth = new Map<number, number>()
  let next = 0

  // Binary: in-order, the left subtree, then the node, then the right subtree.
  const inorder = (id: number, level: number): void => {
    depth.set(id, level)
    const kids = shape.nodes.get(id)!.kids
    const left = kids.find((kid) => kid.slot === 0)
    const right = kids.find((kid) => kid.slot === 1)
    if (left) inorder(left.to, level + 1)
    col.set(id, next++)
    if (right) inorder(right.to, level + 1)
  }
  // N-ary and trie: leaves take consecutive columns, and a node sits centred over its first and last child.
  const leafOrder = (id: number, level: number): void => {
    depth.set(id, level)
    const kids = shape.nodes.get(id)!.kids
    if (kids.length === 0) {
      col.set(id, next++)
      return
    }
    for (const kid of kids) leafOrder(kid.to, level + 1)
    col.set(id, (col.get(kids[0].to)! + col.get(kids[kids.length - 1].to)!) / 2)
  }
  for (const root of shape.roots) {
    if (kind === 'binary') inorder(root, 0)
    else leafOrder(root, 0)
  }

  const sorted = [...shape.nodes.keys()].sort((a, b) => a - b)
  const nodes: TreeNodePos[] = sorted.map((id) => {
    const node = shape.nodes.get(id)!
    return { id, x: PAD + col.get(id)! * SLOT_WIDTH, y: TOP + depth.get(id)! * LEVEL_HEIGHT, obj: node.obj, slots: node.slots }
  })
  const at = new Map(nodes.map((node) => [node.id, node]))
  const edges: TreeEdgePos[] = sorted.flatMap((from) =>
    shape.nodes.get(from)!.kids.map((kid): TreeEdgePos => {
      const a = at.get(from)!
      const b = at.get(kid.to)!
      const ax = a.x + TREE_NODE_WIDTH / 2
      const ay = a.y + TREE_NODE_HEIGHT
      const bx = b.x + TREE_NODE_WIDTH / 2
      const by = b.y
      return { from, to: kid.to, label: kid.label, d: `M ${ax} ${ay} L ${bx} ${by}`, lx: (ax + bx) / 2, ly: (ay + by) / 2 }
    }),
  )
  // An empty tree (only handles) is drawn as one empty node's room, so the Card keeps its caption in view.
  const maxCol = Math.max(0, ...col.values())
  const maxDepth = Math.max(0, ...depth.values())
  return {
    kind,
    nodes,
    edges,
    size: {
      width: 2 * PAD + maxCol * SLOT_WIDTH + TREE_NODE_WIDTH,
      height: TOP + maxDepth * LEVEL_HEIGHT + TREE_NODE_HEIGHT + BOTTOM,
    },
    handles: shape.handles,
  }
}

// The content size of a tree View, or NO_SIZE when the ids are not a tree of this kind at this Step.
export function treeSize(ids: readonly number[], ctx: TreeContext, kind: TreeKind): Size {
  return layoutTree(ids, ctx, kind)?.size ?? NO_SIZE
}
