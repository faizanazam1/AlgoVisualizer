// Linked-list detection and layout rules on small hand-built Heaps (DESIGN.md sections 6 and 10; ticket 15). The
// app-level behaviour through the store is in src/app/linkedLists.test.ts; these pin the pure rules and the numbers.
import { describe, expect, it } from 'vitest'
import type { HeapObj, Value } from '../trace/types'
import { viewNamed } from './detect'
import { NODE_GAP, NODE_HEIGHT, NODE_WIDTH, holdsAsLinkedList, isLinkNode, layoutLinked, nodeValueAttrs } from './linkedList'

const int = (v: number): Value => ({ k: 'prim', v })
const none: Value = { k: 'prim', v: null }
const ref = (id: number): Value => ({ k: 'ref', id })

function heapOf(objects: Record<number, HeapObj>): Map<number, HeapObj> {
  return new Map(Object.entries(objects).map(([id, obj]) => [Number(id), obj]))
}

// The classes that are list-node classes in these heaps: every class that holds a list node somewhere.
function ctxFor(heap: Map<number, HeapObj>) {
  const nodeClasses = new Set<string>()
  for (const obj of heap.values()) if (obj.t === 'instance' && isLinkNode(obj, heap)) nodeClasses.add(obj.cls)
  return { heap, nodeClasses }
}

describe('detection rules (D36)', () => {
  it('a next attribute that holds a node or None makes a list node; a tree name does not', () => {
    const heap = heapOf({
      1: { t: 'instance', cls: 'Node', attrs: { val: int(1), next: ref(2) } },
      2: { t: 'instance', cls: 'Node', attrs: { val: int(2), next: none } },
      3: { t: 'instance', cls: 'Tree', attrs: { val: int(3), left: ref(4) } },
      4: { t: 'instance', cls: 'Tree', attrs: { val: int(4), left: none } },
    })
    expect(isLinkNode(heap.get(1)!, heap)).toBe(true)
    expect(isLinkNode(heap.get(2)!, heap)).toBe(true)
    expect(isLinkNode(heap.get(3)!, heap)).toBe(false)
  })

  it('the structural fallback needs exactly one attribute of the own class', () => {
    const heap = heapOf({
      1: { t: 'instance', cls: 'Link', attrs: { data: int(1), successor: ref(2) } },
      2: { t: 'instance', cls: 'Link', attrs: { data: int(2), successor: none } },
      3: { t: 'instance', cls: 'Pair', attrs: { a: ref(4), b: ref(5) } },
      4: { t: 'instance', cls: 'Pair', attrs: { a: none, b: none } },
      5: { t: 'instance', cls: 'Pair', attrs: { a: none, b: none } },
    })
    expect(isLinkNode(heap.get(1)!, heap)).toBe(true)
    expect(isLinkNode(heap.get(3)!, heap)).toBe(false)
  })

  it('a Structure holds as a linked list only when every member is a list node or a node still being built', () => {
    const heap = heapOf({
      1: { t: 'instance', cls: 'Node', attrs: { val: int(1), next: ref(2) } },
      2: { t: 'instance', cls: 'Node', attrs: { val: int(2), next: none } },
      // A node whose constructor has not set its link yet: no reference attributes, but its class is a list class.
      3: { t: 'instance', cls: 'Node', attrs: { val: int(3) } },
      4: { t: 'instance', cls: 'Point', attrs: { x: int(0), y: int(0) } },
      5: { t: 'list', items: [int(1)] },
    })
    const ctx = ctxFor(heap)
    const members = (ids: number[]) => ids.map((id) => heap.get(id)!)
    expect(holdsAsLinkedList(members([1, 2]), ctx)).toBe(true)
    expect(holdsAsLinkedList(members([3]), ctx)).toBe(true)
    // A plain Point is never a linked list, so its Structure is raw.
    expect(holdsAsLinkedList(members([4]), ctx)).toBe(false)
    // A container in the Structure is not a linked list.
    expect(holdsAsLinkedList(members([1, 5]), ctx)).toBe(false)
    expect(holdsAsLinkedList([], ctx)).toBe(false)
  })

  it('a magic comment names the linked list View', () => {
    expect(viewNamed('linked list')).toBe('linked')
    expect(viewNamed('  Linked   List ')).toBe('linked')
  })
})

describe('layout (ticket 15)', () => {
  it('a chain is one row, NODE_GAP apart, with straight next arrows between neighbours', () => {
    const heap = heapOf({
      1: { t: 'instance', cls: 'Node', attrs: { val: int(1), next: ref(2) } },
      2: { t: 'instance', cls: 'Node', attrs: { val: int(2), next: none } },
    })
    const layout = layoutLinked([1, 2], heap)
    expect(layout.nodes.map((n) => [n.id, n.row, n.col])).toEqual([
      [1, 0, 0],
      [2, 0, 1],
    ])
    expect(layout.nodes[1].x - layout.nodes[0].x).toBe(NODE_WIDTH + NODE_GAP)
    expect(layout.edges).toHaveLength(1)
    const [edge] = layout.edges
    expect(edge.kind).toBe('next')
    expect(edge.d.startsWith('M ') && edge.d.includes(' L ')).toBe(true)
    // Two nodes: 12 px padding, two boxes and the gap between them; 60 px above the row and 72 below it.
    expect(layout.size).toEqual({ width: 24 + 2 * NODE_WIDTH + NODE_GAP, height: 60 + NODE_HEIGHT + 72 })
    expect(layout.doubly).toBe(false)
  })

  it('a link into a node already placed (a cycle, a shared tail) is a curve, not a straight arrow', () => {
    const heap = heapOf({
      1: { t: 'instance', cls: 'Node', attrs: { next: ref(2) } },
      2: { t: 'instance', cls: 'Node', attrs: { next: ref(1) } },
    })
    const layout = layoutLinked([1, 2], heap)
    expect(layout.nodes.map((n) => n.row)).toEqual([0, 0])
    // 1 to 2 is the straight arrow along the row; 2 back to 1 (already placed) is the curve.
    const byEnds = Object.fromEntries(layout.edges.map((e) => [`${e.from}>${e.to}`, e.d]))
    expect(byEnds['1>2']).toContain(' L ')
    expect(byEnds['2>1']).toContain(' Q ')
  })

  it('a chain is walked from the node no other node links to, even when its id is larger', () => {
    const heap = heapOf({
      1: { t: 'instance', cls: 'Node', attrs: { next: none } },
      2: { t: 'instance', cls: 'Node', attrs: { next: ref(1) } },
    })
    const layout = layoutLinked([1, 2], heap)
    // Node 2 has no predecessor, so it is the first node of the row; node 1 follows it.
    expect(layout.nodes.map((n) => [n.id, n.row, n.col])).toEqual([
      [1, 0, 1],
      [2, 0, 0],
    ])
  })

  it('values are the attributes that are not links, and the chain attribute is not shown', () => {
    const heap = heapOf({
      1: { t: 'instance', cls: 'Link', attrs: { data: int(7), successor: ref(2) } },
      2: { t: 'instance', cls: 'Link', attrs: { data: int(8), successor: none } },
    })
    expect(nodeValueAttrs(heap.get(1) as Extract<HeapObj, { t: 'instance' }>, heap, 'successor')).toEqual([['data', int(7)]])
    // Node 2's successor is None, so it has no link of its own: the class's chain name (from its other nodes) hides it.
    expect(nodeValueAttrs(heap.get(2) as Extract<HeapObj, { t: 'instance' }>, heap, 'successor')).toEqual([['data', int(8)]])
  })
})
