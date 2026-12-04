// Visited and queued marks on graph vertices (DESIGN.md sections 6, 7 and 10; ticket 64): which Structure overlays which graph
// over the whole Trace, the vertices each mark at a Step, and that the overlaid Structures keep their own Cards.
import { describe, expect, it } from 'vitest'
import { analysisOf } from '../structures/analysis'
import { canvasAt, type GraphBody } from '../structures/cards'
import type { ViewId } from '../structures/detect'
import { loadFixture } from '../testing/fixtures'
import { TraceStore } from '../trace/traceStore'

function storeOf(name: string): TraceStore {
  return new TraceStore(loadFixture(name))
}

// The graph a Structure overlays (the key of the graph), or undefined.
function overlayOf(store: TraceStore, key: string): string | undefined {
  const info = analysisOf(store).structures.find((s) => s.key === key)
  if (info === undefined) throw new Error(`no Structure ${key}`)
  return info.graphOn
}

// The graph drawn under one key at a Step, with the View choices of `prefs` (none by default).
function graphAt(store: TraceStore, k: number, key: string, prefs: Parameters<typeof canvasAt>[2] = {}): GraphBody {
  const card = canvasAt(store, k, prefs).cards.find((c) => c.key === key)
  if (card === undefined || card.body.kind !== 'graph') throw new Error(`${key} is not drawn as a graph at Step ${k}`)
  return card.body
}

// The vertex ids a graph marks visited and queued at a Step, in drawing order.
function marksAt(store: TraceStore, k: number, key: string, prefs?: Parameters<typeof canvasAt>[2]): { visited: string[]; queued: string[] } {
  const vertices = graphAt(store, k, key, prefs).vertices
  return {
    visited: vertices.filter((v) => v.visited).map((v) => v.id),
    queued: vertices.filter((v) => v.queued).map((v) => v.id),
  }
}

function viewOf(store: TraceStore, k: number, key: string): ViewId | undefined {
  return canvasAt(store, k, {}).cards.find((c) => c.key === key)?.view
}

describe('which Structure overlays which graph (ticket 64)', () => {
  it('in the BFS, the dist dict is visited and the queue is queued, on the graph', () => {
    const store = storeOf('gallery_shortest_path_bfs')
    expect(overlayOf(store, 'shortest_path::dist')).toBe('shortest_path::graph')
    expect(overlayOf(store, 'shortest_path::queue')).toBe('shortest_path::graph')
    expect(overlayOf(store, 'shortest_path::graph')).toBeUndefined()
  })

  it('in the clone graph, clones and the queue overlay the original a, and not the clone', () => {
    const store = storeOf('gallery_clone_graph')
    expect(overlayOf(store, 'clone_graph::clones')).toBe('<module>::a')
    expect(overlayOf(store, 'clone_graph::queue')).toBe('<module>::a')
    expect(overlayOf(store, '<module>::clone')).toBeUndefined()
  })

  it('in the course schedule, only the queue overlays the graph: indegree and order are lists, never an overlay', () => {
    const store = storeOf('gallery_course_schedule')
    expect(overlayOf(store, 'find_order::queue')).toBe('find_order::graph')
    expect(overlayOf(store, 'find_order::indegree')).toBeUndefined()
    expect(overlayOf(store, 'find_order::order')).toBeUndefined()
  })

  it('in the adjacency dict program, the BFS seen set and queue overlay the BFS graph', () => {
    const store = storeOf('graphs_adjacency_dict')
    expect(overlayOf(store, 'bfs::seen')).toBe('bfs::graph')
    expect(overlayOf(store, 'bfs::queue')).toBe('bfs::graph')
  })

  it('the anagram dict overlays nothing, and dist_to, a graph itself, overlays nothing either', () => {
    const store = storeOf('graphs_adjacency_dict')
    expect(overlayOf(store, 'group_anagrams::groups')).toBeUndefined()
    expect(overlayOf(store, '<module>::dist_to')).toBeUndefined()
  })
})

describe('the vertices marked at a Step (ticket 64)', () => {
  // Step indices are 0-based: the Step the page labels "Step 37 of N" is index 36.
  it('at index 36 of the BFS, 0, 1 and 2 are visited and 1 and 2 are queued', () => {
    const store = storeOf('gallery_shortest_path_bfs')
    expect(marksAt(store, 36, 'shortest_path::graph')).toEqual({ visited: ['0', '1', '2'], queued: ['1', '2'] })
  })

  it('at index 32 of the BFS, 0 and 1 are visited and only 1 is queued', () => {
    const store = storeOf('gallery_shortest_path_bfs')
    expect(marksAt(store, 32, 'shortest_path::graph')).toEqual({ visited: ['0', '1'], queued: ['1'] })
  })

  it('before the BFS starts at index 5, no vertex is marked', () => {
    const store = storeOf('gallery_shortest_path_bfs')
    expect(marksAt(store, 5, 'shortest_path::graph')).toEqual({ visited: [], queued: [] })
  })

  it('the overlaid Structures keep their own Cards: dist is a hash map and queue a queue, drawn beside the graph', () => {
    const store = storeOf('gallery_shortest_path_bfs')
    expect(viewOf(store, 36, 'shortest_path::dist')).toBe('hashMap')
    expect(viewOf(store, 36, 'shortest_path::queue')).toBe('queue')
  })

  it('a user-chosen View on the overlaid Structure stops its marks, and the graph keeps the rest', () => {
    const store = storeOf('gallery_shortest_path_bfs')
    const prefs = { 'shortest_path::dist': { view: 'array' as const } }
    expect(marksAt(store, 36, 'shortest_path::graph', prefs)).toEqual({ visited: [], queued: ['1', '2'] })
  })

  it('a clone graph marks its original and never the clone: at index 29 only the original 1 is visited and queued', () => {
    const store = storeOf('gallery_clone_graph')
    expect(marksAt(store, 29, '<module>::a')).toEqual({ visited: ['1'], queued: ['1'] })
    expect(marksAt(store, 29, '<module>::clone')).toEqual({ visited: [], queued: [] })
  })

  it('the course schedule queues the courses whose prerequisites are taken: at index 35, 1 and 3', () => {
    const store = storeOf('gallery_course_schedule')
    expect(marksAt(store, 35, 'find_order::graph')).toEqual({ visited: [], queued: ['1', '3'] })
  })

  it('the BFS seen set of the adjacency dict program marks its graph: at index 28, 0 and 1 are visited', () => {
    const store = storeOf('graphs_adjacency_dict')
    expect(marksAt(store, 28, 'bfs::graph')).toEqual({ visited: ['0', '1'], queued: [] })
  })
})
