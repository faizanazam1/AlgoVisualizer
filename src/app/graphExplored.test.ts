// The explored edge over whole Traces (DESIGN.md section 7; ticket 66): on the BFS, topological sort and clone programs, the
// Graph View draws an explored edge at exactly the Steps inside the loop body that walks it, and on no other Step.
import { describe, expect, it } from 'vitest'
import { canvasAt } from '../structures/cards'
import { loadFixture } from '../testing/fixtures'
import { TraceStore } from '../trace/traceStore'
import type { Frame, Value } from '../trace/types'

interface Explored {
  readonly k: number
  readonly title: string
  // The edge's id, `from->to` or `lo->hi` for a mutual edge.
  readonly id: string
  // The innermost Frame at that Step: the Frame the loop runs in.
  readonly frame: Frame
}

// Every explored edge drawn at every Step, on every graph Card.
function exploredEdges(store: TraceStore): Explored[] {
  const out: Explored[] = []
  for (let k = 0; k < store.length; k++) {
    const frame = store.stackAt(k).at(-1)!
    for (const card of canvasAt(store, k, {}).cards) {
      if (card.body.kind !== 'graph') continue
      for (const edge of card.body.edges) {
        if (edge.explored) out.push({ k, title: card.title, id: edge.id, frame })
      }
    }
  }
  return out
}

// The Steps whose innermost Frame runs `func` on a line from `first` to `last`.
function stepsInside(store: TraceStore, func: string, first: number, last: number): number[] {
  const out: number[] = []
  for (let k = 0; k < store.length; k++) {
    const frame = store.stackAt(k).at(-1)!
    if (frame.func === func && frame.line >= first && frame.line <= last) out.push(k)
  }
  return out
}

// A vertex's id for a value: a dict or list key as written, or a node's Heap id (graphLayout keys vertices the same way).
function vertexOf(value: Value | undefined): string {
  if (value?.k === 'prim') return String(value.v)
  if (value?.k === 'ref') return String(value.id)
  throw new Error(`no vertex for ${JSON.stringify(value)}`)
}

function endsOf(id: string): string[] {
  return id.split('->').sort()
}

describe('explored edge on the BFS over an adjacency dict (gallery 17)', () => {
  const name = 'gallery_shortest_path_bfs'

  it('is the edge node -> nxt on every Step of the neighbour loop body, and on no other Step', () => {
    const store = new TraceStore(loadFixture(name))
    const body = stepsInside(store, 'shortest_path', 16, 18)
    expect(body.length).toBeGreaterThan(0)
    const explored = exploredEdges(store).filter((e) => e.title === 'graph')
    expect(explored.map((e) => e.k)).toEqual(body)
    for (const { id, frame } of explored) {
      expect(id.split('->')).toHaveLength(2)
      expect(endsOf(id)).toEqual([vertexOf(frame.locals.node), vertexOf(frame.locals.nxt)].sort())
    }
  })

  it('is not explored on the loop header, where nxt still holds the previous neighbour', () => {
    const store = new TraceStore(loadFixture(name))
    const header = stepsInside(store, 'shortest_path', 15, 15)
    expect(header.length).toBeGreaterThan(0)
    const explored = new Set(exploredEdges(store).map((e) => e.k))
    for (const k of header) expect(explored.has(k)).toBe(false)
  })
})

describe('explored edge on the BFS over an adjacency dict in the graph fixtures (graphs_adjacency_dict)', () => {
  it('is the edge node -> nxt inside the loop body, and nowhere else', () => {
    const store = new TraceStore(loadFixture('graphs_adjacency_dict'))
    const body = stepsInside(store, 'bfs', 16, 18)
    expect(body.length).toBeGreaterThan(0)
    const explored = exploredEdges(store).filter((e) => e.title === 'graph')
    expect(explored.map((e) => e.k)).toEqual(body)
    for (const { id, frame } of explored) {
      expect(endsOf(id)).toEqual([vertexOf(frame.locals.node), vertexOf(frame.locals.nxt)].sort())
    }
  })
})

describe('explored edge on the topological sort (gallery 18)', () => {
  it('is the edge course -> nxt on every Step of the loop body, and on no other Step', () => {
    const store = new TraceStore(loadFixture('gallery_course_schedule'))
    const body = stepsInside(store, 'find_order', 18, 20)
    expect(body.length).toBeGreaterThan(0)
    const explored = exploredEdges(store).filter((e) => e.title === 'graph')
    expect(explored.map((e) => e.k)).toEqual(body)
    for (const { id, frame } of explored) {
      expect(endsOf(id)).toEqual([vertexOf(frame.locals.course), vertexOf(frame.locals.nxt)].sort())
    }
  })
})

describe('explored edge on the clone graph (gallery 19)', () => {
  it('is the edge cur - nb on Card a inside the loop body, and nothing on the clone Card', () => {
    const store = new TraceStore(loadFixture('gallery_clone_graph'))
    const body = stepsInside(store, 'clone_graph', 18, 21)
    expect(body.length).toBeGreaterThan(0)
    const explored = exploredEdges(store)
    expect(explored.filter((e) => e.title === 'clone')).toEqual([])
    const onA = explored.filter((e) => e.title === 'a')
    expect(onA.map((e) => e.k)).toEqual(body)
    for (const { id, frame } of onA) {
      expect(endsOf(id)).toEqual([vertexOf(frame.locals.cur), vertexOf(frame.locals.nb)].sort())
    }
  })
})

describe('explored edge on a node graph cloned by BFS (graphs_clone_node)', () => {
  it('is exactly one edge cur - nb on every Step of the loop body, and on no other Step', () => {
    const store = new TraceStore(loadFixture('graphs_clone_node'))
    const body = stepsInside(store, 'clone_graph', 15, 18)
    expect(body.length).toBeGreaterThan(0)
    const explored = exploredEdges(store)
    // One explored edge per Step: every Card holds at most one, and only one Card is walked here.
    expect(explored.map((e) => e.k)).toEqual(body)
    expect(new Set(explored.map((e) => e.title)).size).toBe(1)
    for (const { id, frame } of explored) {
      expect(endsOf(id)).toEqual([vertexOf(frame.locals.cur), vertexOf(frame.locals.nb)].sort())
    }
  })
})
