// Tree and record rules on small hand-built Heaps (DESIGN.md sections 6, 7 and 10; D36; ticket 16). The app-level
// behaviour through the store, on golden Traces, is in src/app/trees.test.ts; these pin the pure rules and the numbers.
import { describe, expect, it } from 'vitest'
import type { HeapObj, Value } from '../trace/types'
import { viewNamed } from './magic'
import { holdsAsRecord, recordSize } from './record'
import { edgeLabelBox, layoutTree, nodeSlotsOf, NO_TREE_ROOM, treeFactsOf, treeShape, treeTagBoxes, TREE_NODE_WIDTH, type TreeContext } from './tree'
import { roomOf, tagWidth } from './tags'

const int = (v: number): Value => ({ k: 'prim', v })
const none: Value = { k: 'prim', v: null }
const ref = (id: number): Value => ({ k: 'ref', id })

function heapOf(objects: Record<number, HeapObj>): Map<number, HeapObj> {
  return new Map(Object.entries(objects).map(([id, obj]) => [Number(id), obj]))
}

// A context over one Heap, with the classes and handles worked out from a single Step holding it.
function ctxFor(heap: Map<number, HeapObj>): TreeContext {
  const facts = treeFactsOf([{ event: 'line', line: 1, stack: [], frameDelta: {}, heapDelta: Object.fromEntries(heap), }])
  return { heap, ...facts }
}

// A binary node with left and right by name.
const bin = (val: Value, left: Value = none, right: Value = none): HeapObj => ({
  t: 'instance',
  cls: 'Node',
  attrs: { val, left, right },
})

describe('node slots (D36; ticket 16)', () => {
  it('left or right by name is a binary node; children holding a list is n-ary; holding a dict is a trie', () => {
    const heap = heapOf({
      1: bin(int(1), ref(2)),
      2: bin(int(2)),
      3: { t: 'instance', cls: 'Rose', attrs: { val: int(3), children: ref(4) } },
      4: { t: 'list', items: [] },
      5: { t: 'instance', cls: 'Trie', attrs: { children: ref(6), is_word: { k: 'prim', v: false } } },
      6: { t: 'dict', entries: [] },
    })
    const ctx = ctxFor(heap)
    expect(nodeSlotsOf(heap.get(1)!, ctx)).toEqual({ kind: 'binary', slots: ['left', 'right'] })
    expect(nodeSlotsOf(heap.get(3)!, ctx)).toEqual({ kind: 'nary', slots: ['children'] })
    expect(nodeSlotsOf(heap.get(5)!, ctx)).toEqual({ kind: 'trie', slots: ['children'] })
  })

  it('exactly two attributes of its own class make a binary node, in definition order; parent does not count', () => {
    const heap = heapOf({
      1: { t: 'instance', cls: 'Pair', attrs: { val: int(1), first: ref(2), second: ref(3) } },
      2: { t: 'instance', cls: 'Pair', attrs: { val: int(2), first: none, second: none, parent: ref(1) } },
      3: { t: 'instance', cls: 'Pair', attrs: { val: int(3), first: none, second: none, parent: ref(1) } },
      4: { t: 'instance', cls: 'Link', attrs: { val: int(4), successor: ref(5) } },
      5: { t: 'instance', cls: 'Link', attrs: { val: int(5), successor: none } },
    })
    const ctx = ctxFor(heap)
    expect(nodeSlotsOf(heap.get(1)!, ctx)).toEqual({ kind: 'binary', slots: ['first', 'second'] })
    // A leaf with no children yet takes the slots of its class.
    expect(nodeSlotsOf(heap.get(2)!, ctx)).toEqual({ kind: 'binary', slots: ['first', 'second'] })
    // A single own-class attribute is a linked list node (ticket 15), not a tree node.
    expect(nodeSlotsOf(heap.get(4)!, ctx)).toBeNull()
  })

  it('the two own-class attributes are in definition order (the order the instance holds them in)', () => {
    // Object keys keep insertion order, which is the order the attributes were set in (the app reads the Trace as JSON).
    const heap = heapOf({
      1: { t: 'instance', cls: 'Pair', attrs: { val: int(1), second: ref(2), first: ref(3) } },
      2: { t: 'instance', cls: 'Pair', attrs: { val: int(2), second: none, first: none } },
      3: { t: 'instance', cls: 'Pair', attrs: { val: int(3), second: none, first: none } },
    })
    expect(nodeSlotsOf(heap.get(1)!, ctxFor(heap))).toEqual({ kind: 'binary', slots: ['second', 'first'] })
  })

  it('a node with next is never a tree node, and a slot holding a non-node makes the node invalid', () => {
    const heap = heapOf({
      1: { t: 'instance', cls: 'Node', attrs: { val: int(1), left: none, right: none, next: none } },
      2: { t: 'instance', cls: 'Node', attrs: { val: int(2), left: { k: 'prim', v: 'text' }, right: none } },
    })
    const ctx = ctxFor(heap)
    expect(nodeSlotsOf(heap.get(1)!, ctx)).toBeNull()
    expect(nodeSlotsOf(heap.get(2)!, ctx)).toBeNull()
  })

  it('a node with empty slots takes the slots its class has (a partly built node)', () => {
    const heap = heapOf({
      1: bin(int(1), ref(2)),
      2: { t: 'instance', cls: 'Node', attrs: { val: int(2) } },
    })
    const ctx = ctxFor(heap)
    expect(nodeSlotsOf(heap.get(2)!, ctx)).toEqual({ kind: 'binary', slots: ['left', 'right'] })
  })
})

describe('the tree shape (the shape check at each Step)', () => {
  it('a binary tree is a binary shape, and not an n-ary or trie one', () => {
    const heap = heapOf({ 1: bin(int(1), ref(2)), 2: bin(int(2)) })
    const ctx = ctxFor(heap)
    expect(treeShape([1, 2], ctx, 'binary')?.roots).toEqual([1])
    expect(treeShape([1, 2], ctx, 'nary')).toBeNull()
    expect(treeShape([1, 2], ctx, 'trie')).toBeNull()
  })

  it('a cycle is not a tree (the record View is used instead)', () => {
    const heap = heapOf({ 1: bin(int(1), ref(2)), 2: bin(int(2), ref(1)) })
    expect(treeShape([1, 2], ctxFor(heap), 'binary')).toBeNull()
  })

  it('a child with two parents (a shared node) is not a tree', () => {
    const heap = heapOf({ 1: bin(int(1), ref(3), ref(2)), 2: bin(int(2), ref(3)), 3: bin(int(3)) })
    expect(treeShape([1, 2, 3], ctxFor(heap), 'binary')).toBeNull()
  })

  it('a forest of two roots is a shape: both trees are drawn, one after the other', () => {
    const heap = heapOf({ 1: bin(int(1)), 2: bin(int(2)) })
    expect(treeShape([1, 2], ctxFor(heap), 'binary')?.roots).toEqual([1, 2])
  })

  it('a Step with only a handle and no node is an empty tree; a Structure without any node is not a tree', () => {
    const heap = heapOf({
      1: { t: 'instance', cls: 'BST', attrs: { root: none, size: int(0) } },
      2: { t: 'instance', cls: 'BST', attrs: { root: ref(3) } },
      3: bin(int(3)),
    })
    const ctx = ctxFor(heap)
    expect(treeShape([1], ctx, 'binary')?.handles).toEqual([{ id: 1, nodes: [] }])
    expect(treeShape([2, 3], ctx, 'binary')?.handles).toEqual([{ id: 2, nodes: [3] }])
    // A handle alone, of a class that never holds a node, is not a tree.
    const alone = heapOf({ 1: { t: 'instance', cls: 'Holder', attrs: { size: int(0) } } })
    expect(treeShape([1], ctxFor(alone), 'binary')).toBeNull()
  })
})

describe('the binary layout (x = in-order position, y = depth; ticket 16)', () => {
  it('nodes sit in in-order positions, and deeper nodes sit lower', () => {
    // 2 is the left child of 1 and 3 the right child: in-order is 2, 1, 3.
    const heap = heapOf({ 1: bin(int(1), ref(2), ref(3)), 2: bin(int(2)), 3: bin(int(3)) })
    const layout = layoutTree([1, 2, 3], ctxFor(heap), 'binary')!
    const at = Object.fromEntries(layout.nodes.map((n) => [n.id, n]))
    expect(at[2].x).toBe(12)
    expect(at[1].x).toBe(84)
    expect(at[3].x).toBe(156)
    expect(at[1].y).toBe(24)
    expect(at[2].y).toBe(112)
    expect(at[3].y).toBe(112)
  })

  it('the size is the room the nodes take, in the content pixel space', () => {
    const heap = heapOf({ 1: bin(int(1), ref(2)), 2: bin(int(2)) })
    // Two rows and two columns: 12 px padding, one slot of 72 px and a node of 56 px across; 24 px above the top row
    // (the caption; tags sit beside nodes, ticket 60) and 12 px below the last row, which is 88 px down with its node 40 px high.
    expect(layoutTree([1, 2], ctxFor(heap), 'binary')!.size).toEqual({ width: 152, height: 164 })
  })

  it('an edge runs from the bottom middle of a node to the top middle of its child', () => {
    const heap = heapOf({ 1: bin(int(1), ref(2)), 2: bin(int(2)) })
    const [edge] = layoutTree([1, 2], ctxFor(heap), 'binary')!.edges
    // Node 1 sits at x 84 (its box is 56 px, so its middle is 112), node 2 at x 12 (middle 40); rows are 24 px and 112 px.
    expect(edge.d).toBe('M 112 64 L 40 112')
    expect(edge.label).toBeNull()
  })
})

describe('the n-ary and trie layouts (leaf order; ticket 16)', () => {
  it('leaves take consecutive columns, and an inner node sits centred over its children', () => {
    const heap = heapOf({
      1: { t: 'instance', cls: 'Rose', attrs: { val: int(1), children: ref(10) } },
      2: { t: 'instance', cls: 'Rose', attrs: { val: int(2), children: ref(11) } },
      3: { t: 'instance', cls: 'Rose', attrs: { val: int(3), children: ref(12) } },
      4: { t: 'instance', cls: 'Rose', attrs: { val: int(4), children: ref(13) } },
      5: { t: 'instance', cls: 'Rose', attrs: { val: int(5), children: ref(14) } },
      10: { t: 'list', items: [ref(2), ref(5)] },
      11: { t: 'list', items: [ref(3), ref(4)] },
      12: { t: 'list', items: [] },
      13: { t: 'list', items: [] },
      14: { t: 'list', items: [] },
    })
    // Root 1 has children 2 and 5; node 2 has leaves 3 and 4; node 5 is a leaf.
    const layout = layoutTree([1, 2, 3, 4, 5, 10, 11, 12, 13, 14], ctxFor(heap), 'nary')!
    const x = (id: number) => layout.nodes.find((n) => n.id === id)!.x
    // Leaves 3, 4 and 5 take columns 0, 1 and 2. Node 2 is centred over 3 and 4 (column 0.5).
    expect(x(3)).toBe(12)
    expect(x(4)).toBe(84)
    expect(x(5)).toBe(156)
    expect(x(2)).toBe(12 + 0.5 * 72)
    // The root is centred over its first child (column 0.5) and its last (column 2): column 1.25.
    expect(x(1)).toBe(12 + 1.25 * 72)
  })

  it('a trie draws each edge with its dict key as the label', () => {
    const heap = heapOf({
      1: { t: 'instance', cls: 'TrieNode', attrs: { children: ref(10), is_word: none } },
      2: { t: 'instance', cls: 'TrieNode', attrs: { children: ref(11), is_word: { k: 'prim', v: true } } },
      10: { t: 'dict', entries: [[{ k: 'prim', v: 'a' }, ref(2)]] },
      11: { t: 'dict', entries: [] },
    })
    const layout = layoutTree([1, 2, 10, 11], ctxFor(heap), 'trie')!
    expect(layout.edges.map((e) => [e.from, e.to, e.label])).toEqual([[1, 2, 'a']])
  })

  it('trie slots widen to fit the widest edge label, so sibling labels never overlap (ticket 60; ticket 51)', () => {
    const str = (v: string): Value => ({ k: 'prim', v })
    const heap = heapOf({
      1: { t: 'instance', cls: 'TrieNode', attrs: { children: ref(10) } },
      2: { t: 'instance', cls: 'TrieNode', attrs: { children: ref(11) } },
      3: { t: 'instance', cls: 'TrieNode', attrs: { children: ref(12) } },
      10: { t: 'dict', entries: [[str('artoon'), ref(2)], [str('arpet'), ref(3)]] },
      11: { t: 'dict', entries: [] },
      12: { t: 'dict', entries: [] },
    })
    const overlap = (layout: ReturnType<typeof layoutTree>) => {
      const [a, b] = layout!.edges.map((e) => edgeLabelBox(e)!)
      return a.x < b.x + b.width && b.x < a.x + a.width
    }
    // At the narrowest slot the two labels (50 and 43 px wide, 36 px apart) overlap; with the room for them they do not.
    expect(overlap(layoutTree([1, 2, 3, 10, 11, 12], ctxFor(heap), 'trie'))).toBe(true)
    const room = { ...NO_TREE_ROOM, edgeLabel: tagWidth('artoon') }
    const layout = layoutTree([1, 2, 3, 10, 11, 12], ctxFor(heap), 'trie', room)!
    expect(overlap(layout)).toBe(false)
    // The slot is twice the widest label with 4 px clear on each side.
    expect(layout.nodes[2].x - layout.nodes[1].x).toBe(2 * (tagWidth('artoon') + 8))
  })
})

describe('tags beside the node (ticket 60, D83)', () => {
  it("a node's tags stack beside it, level with its top, and a taller stack moves its edges down by a straight drop", () => {
    const heap = heapOf({ 1: bin(int(1), ref(2)), 2: bin(int(2)) })
    const room = { labels: roomOf(['root', 'node', 'current_node']), edgeLabel: 0 }
    const layout = layoutTree([1, 2], ctxFor(heap), 'binary', room)!
    const top = layout.nodes.find((n) => n.id === 1)!
    const boxes = treeTagBoxes(top, ['root', 'node', 'current_node'])
    expect(boxes.map((b) => [b.x, b.y])).toEqual([
      [top.x + TREE_NODE_WIDTH + 4, top.y],
      [top.x + TREE_NODE_WIDTH + 4, top.y + 18],
      [top.x + TREE_NODE_WIDTH + 4, top.y + 36],
    ])
    // Three tags are 52 px tall, taller than the 40 px node: the edge drops straight down to the bottom of the stack first.
    const [edge] = layout.edges
    const mid = top.x + TREE_NODE_WIDTH / 2
    expect(edge.d.startsWith(`M ${mid} ${top.y + 40} L ${mid} ${top.y + 52} L `)).toBe(true)
    // The width holds the last node's tags past it.
    const right = Math.max(...layout.nodes.map((n) => n.x))
    expect(layout.size.width).toBe(right + TREE_NODE_WIDTH + 4 + tagWidth('current_node') + 12)
  })
})

describe('the record View (D36; ticket 16)', () => {
  it('fits when every entry point is an instance, and its size is one table of rows per instance', () => {
    expect(holdsAsRecord([{ t: 'instance', cls: 'Config', attrs: { name: int(1) } }])).toBe(true)
    expect(holdsAsRecord([{ t: 'list', items: [] }])).toBe(false)
    expect(holdsAsRecord([])).toBe(false)
    // One table with two attributes: a title row and two rows, 24 px each, and 2 px for the table's border (ticket 53, D75);
    // then a second table with none (one row), with its own border.
    expect(recordSize([2])).toEqual({ width: 360, height: 74 })
    expect(recordSize([2, 0])).toEqual({ width: 360, height: 132 })
  })
})

describe('magic comments name the new Views (D34)', () => {
  it('binary tree, n-ary tree, trie and record are the Views a comment can name', () => {
    expect(viewNamed('binary tree')).toBe('binary')
    expect(viewNamed(' N-ary   Tree ')).toBe('nary')
    expect(viewNamed('trie')).toBe('trie')
    expect(viewNamed('record')).toBe('record')
    expect(viewNamed('tree')).toBeNull()
  })
})
