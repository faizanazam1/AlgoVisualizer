// The explored edge as a pure function of its inputs (ticket 66): the loop that holds the current line, the names it reads,
// and the edges drawn at the Step. The Trace-level behaviour is in src/app/graphExplored.test.ts.
import { describe, expect, it } from 'vitest'
import type { Frame, ForLoop, HeapObj, Value } from '../trace/types'
import type { GraphEdge } from './graphLayout'
import { exploredEdgeOf, innermostLoopAt, type ExploredInput } from './explored'

const prim = (v: number): Value => ({ k: 'prim', v })
const ref = (id: number): Value => ({ k: 'ref', id })
const NO_HEAP: ReadonlyMap<number, HeapObj> = new Map()

function frame(func: string, line: number, locals: Record<string, Value>, id = 1): Frame {
  return { id, func, params: [], line, locals }
}

function edge(from: string, to: string, mutual = false): GraphEdge {
  return { id: `${from}->${to}`, from, to, mutual, weight: null }
}

// `for nxt in graph[node]` in bfs: header line 15, body lines 16 to 18.
const SUBSCRIPT_LOOP: ForLoop = {
  func: 'bfs', line: 15, endLine: 18, target: 'nxt', iter: { kind: 'subscript', base: 'graph', index: 'node' },
}
// `for nb in cur.neighbors` in clone_graph: header line 17, body lines 18 to 21.
const NEIGHBOUR_LOOP: ForLoop = {
  func: 'clone_graph', line: 17, endLine: 21, target: 'nb', iter: { kind: 'attr', base: 'cur', attr: 'neighbors' },
}

function input(overrides: Partial<ExploredInput> & Pick<ExploredInput, 'selected'>): ExploredInput {
  return { kind: 'dict', moduleFrame: undefined, loops: [SUBSCRIPT_LOOP], heap: NO_HEAP, roots: [10], edges: [], ...overrides }
}

describe('innermostLoopAt', () => {
  const outer: ForLoop = { func: 'f', line: 2, endLine: 6, target: 'a', iter: { kind: 'name', name: 'xs' } }
  const inner: ForLoop = { func: 'f', line: 3, endLine: 4, target: 'b', iter: { kind: 'name', name: 'ys' } }

  it('picks the innermost loop whose body holds the line, and not its header', () => {
    expect(innermostLoopAt([outer, inner], 'f', 4)).toBe(inner)
    expect(innermostLoopAt([outer, inner], 'f', 5)).toBe(outer)
    // The inner header is part of the outer body but not of the inner loop: at it, the outer loop holds the line.
    expect(innermostLoopAt([outer, inner], 'f', 3)).toBe(outer)
  })

  it('holds no line outside a loop body, or in another function', () => {
    expect(innermostLoopAt([outer, inner], 'f', 2)).toBeNull()
    expect(innermostLoopAt([outer, inner], 'f', 7)).toBeNull()
    expect(innermostLoopAt([outer, inner], 'g', 4)).toBeNull()
    expect(innermostLoopAt([], 'f', 4)).toBeNull()
  })

  it('takes the one that ends first, and of two that end together the one listed last (the inner loop)', () => {
    // `for a in xs: for b in ys:` on one header line, with a body on lines 5 and 6.
    const first: ForLoop = { ...outer, line: 4, endLine: 6, target: 'a' }
    const second: ForLoop = { ...inner, line: 4, endLine: 6, target: 'b' }
    expect(innermostLoopAt([first, second], 'f', 5)).toBe(second)
    const ending: ForLoop = { ...inner, line: 4, endLine: 5, target: 'c' }
    expect(innermostLoopAt([first, ending], 'f', 5)).toBe(ending)
  })
})

describe('exploredEdgeOf over an adjacency dict or list', () => {
  it('names the edge u -> v when the directed edge exists at this Step', () => {
    const selected = frame('bfs', 16, { graph: ref(10), node: prim(1), nxt: prim(2) })
    expect(exploredEdgeOf(input({ selected, edges: [edge('1', '2'), edge('0', '1')] }))).toBe('1->2')
  })

  it('names a mutual edge between u and v, whichever way round it is stored', () => {
    const selected = frame('bfs', 17, { graph: ref(10), node: prim(2), nxt: prim(1) })
    expect(exploredEdgeOf(input({ selected, edges: [edge('1', '2', true)] }))).toBe('1->2')
  })

  it('names nothing when only the reverse arrow v -> u exists', () => {
    const selected = frame('bfs', 16, { graph: ref(10), node: prim(1), nxt: prim(2) })
    expect(exploredEdgeOf(input({ selected, edges: [edge('2', '1')] }))).toBeNull()
  })

  it('names nothing when the edge is not drawn at this Step', () => {
    const selected = frame('bfs', 16, { graph: ref(10), node: prim(1), nxt: prim(2) })
    expect(exploredEdgeOf(input({ selected, edges: [] }))).toBeNull()
  })

  it('names nothing on the loop header or outside the loop', () => {
    const edges = [edge('1', '2')]
    expect(exploredEdgeOf(input({ selected: frame('bfs', 15, { graph: ref(10), node: prim(1), nxt: prim(2) }), edges }))).toBeNull()
    expect(exploredEdgeOf(input({ selected: frame('bfs', 19, { graph: ref(10), node: prim(1), nxt: prim(2) }), edges }))).toBeNull()
  })

  it('names nothing when the subscripted name is not the graph of this Card', () => {
    const selected = frame('bfs', 16, { graph: ref(99), node: prim(1), nxt: prim(2) })
    expect(exploredEdgeOf(input({ selected, edges: [edge('1', '2')] }))).toBeNull()
  })

  it('names nothing when an index or the target is not an int or string key', () => {
    const edges = [edge('1', '2')]
    expect(exploredEdgeOf(input({ selected: frame('bfs', 16, { graph: ref(10), node: ref(3), nxt: prim(2) }), edges }))).toBeNull()
    expect(exploredEdgeOf(input({ selected: frame('bfs', 16, { graph: ref(10), node: prim(1) }), edges }))).toBeNull()
  })

  it('resolves the graph name as a global when the Selected Frame has no such local (D77)', () => {
    const selected = frame('bfs', 16, { node: prim(1), nxt: prim(2) })
    const moduleFrame = frame('<module>', 1, { graph: ref(10) }, 0)
    expect(exploredEdgeOf(input({ selected, moduleFrame, edges: [edge('1', '2')] }))).toBe('1->2')
  })

  it('names nothing for a loop over a bare name or an attribute', () => {
    const selected = frame('bfs', 16, { graph: ref(10), node: prim(1), nxt: prim(2) })
    const edges = [edge('1', '2')]
    const bare = { ...SUBSCRIPT_LOOP, iter: { kind: 'name' as const, name: 'graph' } }
    const attr = { ...SUBSCRIPT_LOOP, iter: { kind: 'attr' as const, base: 'graph', attr: 'keys' } }
    expect(exploredEdgeOf(input({ selected, edges, loops: [bare] }))).toBeNull()
    expect(exploredEdgeOf(input({ selected, edges, loops: [attr] }))).toBeNull()
  })

  it('works for an adjacency list too: the index is the outer list position', () => {
    const selected = frame('dfs', 16, { graph: ref(10), node: prim(0), nxt: prim(3) })
    const loop = { ...SUBSCRIPT_LOOP, func: 'dfs' }
    expect(exploredEdgeOf(input({ kind: 'list', selected, loops: [loop], edges: [edge('0', '3')] }))).toBe('0->3')
  })
})

describe('exploredEdgeOf over a node graph', () => {
  it('names the edge from the node the base holds to the node the target holds', () => {
    const selected = frame('clone_graph', 18, { cur: ref(5), nb: ref(6) })
    const loops = [NEIGHBOUR_LOOP]
    expect(exploredEdgeOf(input({ kind: 'node', selected, loops, edges: [edge('5', '6')] }))).toBe('5->6')
    expect(exploredEdgeOf(input({ kind: 'node', selected, loops, edges: [edge('5', '6', true)] }))).toBe('5->6')
  })

  it('names nothing for a reverse-only arrow, or when the node is not drawn in this Card', () => {
    const selected = frame('clone_graph', 18, { cur: ref(5), nb: ref(6) })
    const loops = [NEIGHBOUR_LOOP]
    expect(exploredEdgeOf(input({ kind: 'node', selected, loops, edges: [edge('6', '5')] }))).toBeNull()
    expect(exploredEdgeOf(input({ kind: 'node', selected, loops, edges: [edge('7', '8')] }))).toBeNull()
  })

  it('only the iterables in NEIGHBOUR_ITERABLES explore an edge', () => {
    const selected = frame('clone_graph', 18, { cur: ref(5), nb: ref(6) })
    const other = { ...NEIGHBOUR_LOOP, iter: { kind: 'attr' as const, base: 'cur', attr: 'val' } }
    const subscript = SUBSCRIPT_LOOP
    expect(exploredEdgeOf(input({ kind: 'node', selected, loops: [other], edges: [edge('5', '6')] }))).toBeNull()
    expect(exploredEdgeOf(input({ kind: 'node', selected, loops: [subscript], edges: [edge('5', '6')] }))).toBeNull()
  })

  it('resolves the base as Python does: a local first, then a global (D77)', () => {
    const selected = frame('clone_graph', 18, { nb: ref(6) })
    const moduleFrame = frame('<module>', 1, { cur: ref(5) }, 0)
    expect(exploredEdgeOf(input({ kind: 'node', selected, moduleFrame, loops: [NEIGHBOUR_LOOP], edges: [edge('5', '6')] }))).toBe('5->6')
  })

  it('names nothing when the target is not a node', () => {
    const selected = frame('clone_graph', 18, { cur: ref(5), nb: prim(6) })
    expect(exploredEdgeOf(input({ kind: 'node', selected, loops: [NEIGHBOUR_LOOP], edges: [edge('5', '6')] }))).toBeNull()
  })
})
