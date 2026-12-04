// The heap layout and the mirrored tree (DESIGN.md sections 6 and 7; ticket 19): item i's children are at 2i+1 and 2i+2,
// the tree is laid out in order, and its edges join each item to its parent.
import { describe, expect, it } from 'vitest'
import { HEAP_NODE_HEIGHT, HEAP_SLOT_WIDTH, heapLayout, heapParent, heapSize, heapTreeOf, heapTreeSize, isHeapUsage } from './heap'

describe('the heap layout mirrors the array', () => {
  it('item i sits under item (i - 1) / 2, so its children are 2i+1 and 2i+2', () => {
    const nodes = heapLayout(6)
    expect(nodes.map((node) => node.parent)).toEqual([null, 0, 0, 1, 1, 2])
    expect(heapParent(5)).toBe(2)
    expect(heapParent(0)).toBeNull()
  })

  it('the tree is laid out in order: the in-order rank gives x, and the depth gives y', () => {
    const nodes = heapLayout(6)
    // In order (left subtree, node, right subtree): 3, 1, 4, 0, 5, 2.
    const inOrder = [3, 1, 4, 0, 5, 2]
    expect(inOrder.map((index) => nodes[index].x)).toEqual(inOrder.map((_, rank) => rank * HEAP_SLOT_WIDTH + 4))
    expect(nodes.map((node) => node.y)).toEqual([0, 56, 56, 112, 112, 112])
  })

  it('a heap of one item is one node, with no edges', () => {
    const tree = heapTreeOf({ count: 1, cells: ['7'], chipIds: [null] })
    expect(tree.nodes.map((node) => [node.index, node.text])).toEqual([[0, '7']])
    expect(tree.edges).toEqual([])
    expect(tree.height).toBe(HEAP_NODE_HEIGHT)
  })

  it('the tree of an array row carries its cells as text, and an edge from each parent to each child', () => {
    const tree = heapTreeOf({ count: 3, cells: ['4', '9', '1'], chipIds: [null, null, null] })
    expect(tree.nodes.map((node) => node.text)).toEqual(['4', '9', '1'])
    expect(tree.edges.map((edge) => [edge.from, edge.to])).toEqual([
      [0, 1],
      [0, 2],
    ])
    expect(tree.width).toBe(3 * HEAP_SLOT_WIDTH)
  })

  it('a tuple item keeps its text, and a node item keeps its Chip id', () => {
    const tree = heapTreeOf({ count: 2, cells: ["(1, 'read')", '<Node>'], chipIds: [null, 4] })
    expect(tree.nodes[0].text).toBe("(1, 'read')")
    expect(tree.nodes[1].chipId).toBe(4)
  })

  it('an empty heap has no tree', () => {
    expect(heapTreeSize(0)).toEqual({ width: 0, height: 0 })
    expect(heapLayout(0)).toEqual([])
  })
})

describe('sizes and detection', () => {
  it('the height of a tree is its levels: 1 level for 1 item, 3 for 4 to 7', () => {
    expect(heapTreeSize(1).height).toBe(HEAP_NODE_HEIGHT)
    expect(heapTreeSize(4).height).toBe(2 * 56 + HEAP_NODE_HEIGHT)
    expect(heapTreeSize(7).height).toBe(2 * 56 + HEAP_NODE_HEIGHT)
  })

  it('a heap is its array and its tree, one under the other, sized to the wider of the two', () => {
    const size = heapSize([{ cells: 6, items: 6 }])
    expect(size.width).toBe(6 * HEAP_SLOT_WIDTH)
    expect(size.height).toBeGreaterThan(56 * 2)
  })

  it('a list that heappush, heappop, heapify, heappushpop or heapreplace works on is a heap', () => {
    for (const fn of ['heappush', 'heappop', 'heapify', 'heappushpop', 'heapreplace']) {
      expect(isHeapUsage(new Set([`heapq.${fn}`]))).toBe(true)
    }
    expect(isHeapUsage(new Set(['heapq.heappush', 'len']))).toBe(true)
    expect(isHeapUsage(new Set(['append', 'pop']))).toBe(false)
  })

  it('merge, nlargest and nsmallest take any iterable, so a call to one of them is not heap evidence (D34)', () => {
    expect(isHeapUsage(new Set(['heapq.merge']))).toBe(false)
    expect(isHeapUsage(new Set(['heapq.nlargest', 'len']))).toBe(false)
    expect(isHeapUsage(new Set(['heapq.nsmallest']))).toBe(false)
    // A list that is also heappush'ed is still a heap, whichever other heapq call reads it.
    expect(isHeapUsage(new Set(['heapq.nlargest', 'heapq.heappush']))).toBe(true)
  })
})

// Ticket 41 (decided: keep the wide, scrolling tree; no node budget and no "+N more"). A heap of more than 200 items shows
// the 200 the tracer keeps (DESIGN.md section 9), and its tree draws exactly those 200 nodes, as wide as they are.
describe('a heap of more than 200 items draws a tree of its 200 kept items (ticket 41)', () => {
  const kept = 200
  const row = {
    count: kept,
    cells: Array.from({ length: kept }, (_, i) => String(i)),
    chipIds: Array.from({ length: kept }, () => null),
  }
  const tree = heapTreeOf(row)

  it('the tree has exactly as many nodes as the kept items, one per item, and no budget is applied', () => {
    expect(tree.nodes.map((node) => node.index)).toEqual(Array.from({ length: kept }, (_, i) => i))
    expect(tree.nodes.map((node) => node.text)).toEqual(row.cells)
  })

  it('every kept item below the root has an edge from its parent, and nothing else', () => {
    expect(tree.edges.length).toBe(kept - 1)
  })

  it('the tree is as wide as its 200 nodes, and as tall as its 8 levels (not clamped, so the Card scrolls)', () => {
    expect(tree.width).toBe(kept * HEAP_SLOT_WIDTH)
    expect(tree.height).toBe(7 * 56 + HEAP_NODE_HEIGHT)
  })
})
