// Change highlights on graphs (ticket 65; DESIGN.md sections 7 and 10; D18, D37, D57): a vertex or edge new at a Step gets the
// write mark, a weight that changed too, and the vertex that the current line reads through `graph[node]` gets the read mark.
// Checked on the gallery graph programs at Steps found by their Frames, not by fixed Step numbers.
import { describe, expect, it } from 'vitest'
import { loadFixture } from '../testing/fixtures'
import { TraceStore } from '../trace/traceStore'
import { canvasAt, type GraphBody } from '../structures/cards'
import { structureChanges } from '../structures/changes'
import { graphEdgesOf, graphWritesOf, type GraphStep } from '../structures/graphLayout'
import { legendMarksOf } from '../structures/legend'
import type { Frame } from '../trace/types'

// The innermost Frame at Step k (the Selected Frame by default).
function innermost(store: TraceStore, k: number): Frame | undefined {
  const stack = store.stackAt(k)
  return stack[stack.length - 1]
}

// The first Step (ascending) where `pred` holds.
function firstStep(store: TraceStore, pred: (k: number) => boolean): number {
  for (let k = 0; k < store.length; k++) if (pred(k)) return k
  throw new Error('no Step matches')
}

// The body of the graph Card titled `title` at Step k, or undefined when no such graph Card is drawn.
// The graph Card titled `title`, or with that key (a Card's title can change with the Selected Frame, ticket 71).
function graphAt(store: TraceStore, k: number, title: string): GraphBody | undefined {
  const card = canvasAt(store, k, {}).cards.find((c) => c.title === title || c.key === title)
  return card?.body.kind === 'graph' ? card.body : undefined
}

// The ids of the vertices or edges that carry a mark, sorted.
function writtenVertices(body: GraphBody): string[] {
  return body.vertices.filter((v) => v.written).map((v) => v.id).sort()
}
function writtenEdges(body: GraphBody): string[] {
  return body.edges.filter((e) => e.written).map((e) => e.id).sort()
}
function readVertices(body: GraphBody): string[] {
  return body.vertices.filter((v) => v.read).map((v) => v.id).sort()
}

describe('graph writes and reads on gallery_course_schedule', () => {
  const store = new TraceStore(loadFixture('gallery_course_schedule'))
  // `graph[prereq].append(course)` on line 10 of find_order adds the edge prereq -> course on the next Step.
  const firstWrite = firstStep(store, (k) => {
    const body = graphAt(store, k, 'graph')
    return body !== undefined && writtenEdges(body).length > 0
  })

  it('writes nothing at the Step the graph first appears, when it already has a vertex', () => {
    // The first Step where a graph is drawn is the one where `graph` is created empty.
    const first = firstStep(store, (k) => graphAt(store, k, 'graph') !== undefined)
    const body = graphAt(store, first, 'graph')!
    expect(body.vertices).toHaveLength(0)
    expect(writtenVertices(body)).toEqual([])
    expect(writtenEdges(body)).toEqual([])
  })

  it('writes the new vertices and the new edge of the first append', () => {
    const body = graphAt(store, firstWrite, 'graph')!
    expect(innermost(store, firstWrite)?.func).toBe('find_order')
    expect(writtenVertices(body)).toEqual(['0', '1'])
    expect(writtenEdges(body)).toEqual(['0->1'])
  })

  it('writes nothing at the Step after that one, which only moves to the loop header', () => {
    const body = graphAt(store, firstWrite + 1, 'graph')!
    expect(writtenVertices(body)).toEqual([])
    expect(writtenEdges(body)).toEqual([])
  })

  it('reads the vertex prereq names on the line that subscripts the graph', () => {
    const k = firstStep(store, (step) => {
      const f = innermost(store, step)
      const prereq = f?.locals.prereq
      return f?.func === 'find_order' && f.line === 10 && prereq?.k === 'prim' && prereq.v === 1
    })
    expect(readVertices(graphAt(store, k, 'graph')!)).toEqual(['1'])
  })

  it('counts the graph as changed at the Steps its edges are written, so the Card header can name them', () => {
    const card = canvasAt(store, firstWrite, {}).cards.find((c) => c.title === 'graph')!
    expect(structureChanges(store).get(card.key)).toContain(firstWrite)
  })
})

describe('graph reads and writes on gallery_shortest_path_bfs', () => {
  const store = new TraceStore(loadFixture('gallery_shortest_path_bfs'))
  const inBfs = (k: number) => innermost(store, k)?.func === 'shortest_path'

  it('reads exactly the vertex node names while the BFS runs `for nxt in graph[node]`', () => {
    let loops = 0
    for (let k = 0; k < store.length; k++) {
      const f = innermost(store, k)
      if (!inBfs(k) || f?.line !== 15) continue
      const node = f.locals.node
      if (node?.k !== 'prim') continue
      loops++
      expect(readVertices(graphAt(store, k, 'graph')!), `Step ${k}`).toEqual([String(node.v)])
    }
    expect(loops).toBeGreaterThan(0)
  })

  it('reads no vertex on the line that subscripts only dist, not the graph', () => {
    const k = firstStep(store, (step) => inBfs(step) && innermost(store, step)?.line === 17)
    expect(readVertices(graphAt(store, k, 'graph')!)).toEqual([])
  })

  it('writes the first new vertices and edge of the BFS build, at the Step after the append', () => {
    const k = firstStep(store, (step) => {
      const body = graphAt(store, step, 'graph')
      return body !== undefined && writtenEdges(body).length > 0
    })
    const body = graphAt(store, k, 'graph')!
    expect(writtenVertices(body)).toEqual(['0', '1'])
    expect(writtenEdges(body)).toEqual(['0->1'])
  })

  it('names write and read in its legend marks', () => {
    expect(legendMarksOf(store)).toEqual(expect.arrayContaining(['read', 'write']))
  })
})

describe('graph writes on gallery_clone_graph', () => {
  const store = new TraceStore(loadFixture('gallery_clone_graph'))
  // `clone` is the copy made by clone_graph. Its neighbour lists are appended on line 21, and the Step after shows the edge.
  const cloneWrites = (k: number) => {
    const body = graphAt(store, k, '<module>::clone')
    return body === undefined ? [] : writtenEdges(body)
  }
  const firstCloneWrite = firstStep(store, (k) => cloneWrites(k).length > 0)

  it('writes the new edge of clone when a neighbour is appended, on the loop header that follows the append', () => {
    expect(cloneWrites(firstCloneWrite)).toEqual(['13->17'])
    const f = innermost(store, firstCloneWrite)
    expect(f?.func).toBe('clone_graph')
    expect(f?.line).toBe(17)
  })

  it('writes clone edges only in clone_graph, where the appends are', () => {
    for (let k = 0; k < store.length; k++) {
      if (cloneWrites(k).length > 0) expect(innermost(store, k)?.func, `Step ${k}`).toBe('clone_graph')
    }
  })

  it('writes nothing at the first Step of the module graph, where its first vertex already is', () => {
    const first = firstStep(store, (k) => graphAt(store, k, 'a') !== undefined)
    const body = graphAt(store, first, 'a')!
    expect(body.vertices.length).toBeGreaterThan(0)
    expect(writtenVertices(body)).toEqual([])
    expect(writtenEdges(body)).toEqual([])
  })
})

describe('graphWritesOf', () => {
  const place = new Map([
    ['0', 0],
    ['1', 1],
    ['2', 2],
  ])
  const step = (vertices: string[], arrows: GraphStep['arrows']): GraphStep => ({ vertices, arrows })

  it('writes an edge whose weight changed, and no vertex', () => {
    const before = step(['0', '1'], [{ from: '0', to: '1', weight: '2' }])
    const now = step(['0', '1'], [{ from: '0', to: '1', weight: '5' }])
    const writes = graphWritesOf(before, now, graphEdgesOf(now, place))
    expect([...writes.edges]).toEqual(['0->1'])
    expect(writes.vertices.size).toBe(0)
  })

  it('writes nothing for an unchanged edge', () => {
    const before = step(['0', '1'], [{ from: '0', to: '1', weight: null }])
    const now = step(['0', '1'], [{ from: '0', to: '1', weight: null }])
    const writes = graphWritesOf(before, now, graphEdgesOf(now, place))
    expect(writes.edges.size).toBe(0)
  })

  it('writes a mutual edge when its second arrow is new, and names it as the pair', () => {
    const before = step(['0', '1'], [{ from: '1', to: '0', weight: null }])
    const now = step(['0', '1'], [
      { from: '1', to: '0', weight: null },
      { from: '0', to: '1', weight: null },
    ])
    const writes = graphWritesOf(before, now, graphEdgesOf(now, place))
    expect([...writes.edges]).toEqual(['0->1'])
  })

  it('writes a new vertex and its new edge, and nothing without a Step before', () => {
    const before = step(['0'], [])
    const now = step(['0', '2'], [{ from: '0', to: '2', weight: null }])
    const writes = graphWritesOf(before, now, graphEdgesOf(now, place))
    expect([...writes.vertices]).toEqual(['2'])
    expect([...writes.edges]).toEqual(['0->2'])
    const none = graphWritesOf(null, now, graphEdgesOf(now, place))
    expect(none.vertices.size).toBe(0)
    expect(none.edges.size).toBe(0)
  })
})
