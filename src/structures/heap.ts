// Heaps (DESIGN.md sections 6, 7 and 10; D12, D34; ticket 19). A list used with heapq is drawn as a heap: its array (the
// array row of cards.ts) and, under it, the same items as a binary tree that mirrors the array: item i's children are at
// 2i+1 and 2i+2. Pure: the layout, the sizes, and the detection rule. The cells and their text come from the array row.
import { arraySize, NO_SIZE, ROW_GAP, type Size } from './layout'
import type { ArrayRow } from './cards'
import type { Point } from './motion'

export const HEAP_NODE_WIDTH = 72
export const HEAP_NODE_HEIGHT = 40
export const HEAP_SLOT_WIDTH = 80 // one node's place across: its box and the gap after it
export const HEAP_LEVEL_HEIGHT = 56 // one level down: a node box and its gap
export const HEAP_GAP = 24 // between a heap's array and its tree

// The name hints that make a list a heap when no heapq call does (DESIGN.md section 6, rule 6).
export const HEAP_NAMES: readonly string[] = ['heap', 'pq']

// The heapq functions whose container argument must be a heap: they keep the list ordered as a heap (heappush, heappop,
// heapify, heappushpop, heapreplace). heapq.merge, nlargest and nsmallest take any iterable, so a list they read is not
// a heap by that call (DESIGN.md section 6, D34). The tracer records all of them; this list is the rule (ADR-0003).
export const HEAP_FUNCTIONS: ReadonlySet<string> = new Set(['heappush', 'heappop', 'heapify', 'heappushpop', 'heapreplace'])

// Whether the static usage of a list has a heapq call on one of HEAP_FUNCTIONS: the strongest evidence a list is a heap
// (tracer section 4).
export function isHeapUsage(ops: ReadonlySet<string>): boolean {
  return [...ops].some((op) => op.startsWith('heapq.') && HEAP_FUNCTIONS.has(op.slice('heapq.'.length)))
}

// Item `index`'s parent in the tree, or null at the root (the array's own layout: children at 2i+1 and 2i+2).
export function heapParent(index: number): number | null {
  return index === 0 ? null : Math.floor((index - 1) / 2)
}

export interface HeapNodePos {
  readonly index: number
  // The place in the tree: x is the in-order rank, so the drawing reads left to right like a binary tree; y is the depth.
  readonly x: number
  readonly y: number
  readonly parent: number | null
}

// Where each of `count` items sits in the tree (heapq's shape, drawn in order: DESIGN.md section 7).
export function heapLayout(count: number): HeapNodePos[] {
  const nodes: HeapNodePos[] = []
  let rank = 0
  const walk = (index: number, depth: number): void => {
    if (index >= count) return
    walk(2 * index + 1, depth + 1)
    nodes[index] = {
      index,
      x: rank * HEAP_SLOT_WIDTH + (HEAP_SLOT_WIDTH - HEAP_NODE_WIDTH) / 2,
      y: depth * HEAP_LEVEL_HEIGHT,
      parent: heapParent(index),
    }
    rank += 1
    walk(2 * index + 2, depth + 1)
  }
  walk(0, 0)
  return nodes
}

// The size of a tree of `count` items: one slot across each, and as many levels as the shape has.
export function heapTreeSize(count: number): Size {
  if (count === 0) return NO_SIZE
  const levels = Math.floor(Math.log2(count)) + 1
  return { width: count * HEAP_SLOT_WIDTH, height: (levels - 1) * HEAP_LEVEL_HEIGHT + HEAP_NODE_HEIGHT }
}

// The content size of a heap View: for each heap, its array row, the gap and its tree, one heap under another.
// `rows` gives each heap's cell count (with any marker or ghost cell, as the array View counts them) and its item count.
export function heapSize(rows: readonly { readonly cells: number; readonly items: number }[], lines = 1): Size {
  if (rows.length === 0) return NO_SIZE
  let width = 0
  let height = 0
  rows.forEach((row, r) => {
    const array = arraySize([row.cells], false, lines)
    const tree = heapTreeSize(row.items)
    width = Math.max(width, array.width, tree.width)
    height += array.height + HEAP_GAP + tree.height + (r > 0 ? ROW_GAP : 0)
  })
  return { width, height }
}

export interface HeapNodeScene extends HeapNodePos {
  // The item's text, as the array row shows it, and the Heap id of the node it is as a Chip (ticket 17), or null.
  readonly text: string
  readonly chipId: number | null
}

export interface HeapEdgeScene {
  readonly from: number
  readonly to: number
  readonly d: string
}

export interface HeapTreeScene {
  readonly width: number
  readonly height: number
  readonly nodes: readonly HeapNodeScene[]
  readonly edges: readonly HeapEdgeScene[]
}

// An edge from a parent's bottom middle to its child's top middle, wherever the two are drawn (the View redraws it from
// their in-between places while they move: ticket 61).
export function heapEdgePath(parent: Point, child: Point): string {
  return `M ${parent.x + HEAP_NODE_WIDTH / 2} ${parent.y + HEAP_NODE_HEIGHT} L ${child.x + HEAP_NODE_WIDTH / 2} ${child.y}`
}

// The tree of a heap's array row: the same items, in the places heapLayout gives them.
export function heapTreeOf(row: Pick<ArrayRow, 'count' | 'cells' | 'chipIds'>): HeapTreeScene {
  const nodes: HeapNodeScene[] = heapLayout(row.count).map((pos) => ({
    ...pos,
    text: row.cells[pos.index],
    chipId: row.chipIds[pos.index] ?? null,
  }))
  const edges: HeapEdgeScene[] = nodes.flatMap((node): HeapEdgeScene[] => {
    if (node.parent === null) return []
    return [{ from: node.parent, to: node.index, d: heapEdgePath(nodes[node.parent], node) }]
  })
  const size = heapTreeSize(row.count)
  return { width: size.width, height: size.height, nodes, edges }
}
