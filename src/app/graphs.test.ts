// Graphs through the Structure analysis and the Scene (DESIGN.md sections 6, 7 and 10; ticket 52): the Candidates of the graph
// fixtures, the Graph View's vertices and arrows over a whole Trace, the Label of a vertex, Chip text, and `# viz:` comments
// that force or ignore the graph View.
import { describe, expect, it } from 'vitest'
import { analysisOf, type StructureInfo } from '../structures/analysis'
import { canvasAt, type CardScene, type GraphBody } from '../structures/cards'
import { chipTextAt } from '../structures/inline'
import type { Instance } from '../structures/tree'
import { loadFixture } from '../testing/fixtures'
import { TraceStore } from '../trace/traceStore'
import type { Trace } from '../trace/types'

function storeOf(name: string, edit?: (trace: Trace) => void): TraceStore {
  const trace = loadFixture(name)
  edit?.(trace)
  return new TraceStore(trace)
}

// The Candidates of one Structure, as `view:tier`, best first.
function candidatesOf(store: TraceStore, key: string): string[] {
  const info = analysisOf(store).structures.find((s) => s.key === key)
  if (info === undefined) throw new Error(`no Structure ${key}`)
  return info.candidates.map((c) => `${c.view}:${c.tier}`)
}

function infoOf(store: TraceStore, key: string): StructureInfo {
  const info = analysisOf(store).structures.find((s) => s.key === key)
  if (info === undefined) throw new Error(`no Structure ${key}`)
  return info
}

// The Card of one Structure at a Step, or undefined when it is not drawn there.
function cardAt(store: TraceStore, k: number, key: string): CardScene | undefined {
  return canvasAt(store, k, {}).cards.find((card) => card.key === key)
}

function graphOf(card: CardScene): GraphBody {
  if (card.body.kind !== 'graph') throw new Error(`${card.title} is drawn as ${card.body.kind}, not as a graph`)
  return card.body
}

function stepsOf(store: TraceStore): number[] {
  return store.trace.steps.map((_, k) => k)
}

describe('graph Candidates on the graph fixtures (ticket 52)', () => {
  it('a dict named graph is a graph first, and the hash map is the next View (D73: name tier)', () => {
    const store = storeOf('graphs_adjacency_dict')
    expect(candidatesOf(store, 'bfs::graph').slice(0, 2)).toEqual(['graph:name', 'hashMap:default'])
  })

  it('a dict of weighted neighbours is a hash map first, and the graph is offered after it', () => {
    const store = storeOf('graphs_adjacency_dict')
    expect(candidatesOf(store, '<module>::dist_to').slice(0, 2)).toEqual(['hashMap:default', 'graph:fallback'])
  })

  it('an anagram dict links to no key, so no graph is offered for it', () => {
    const store = storeOf('graphs_adjacency_dict')
    expect(candidatesOf(store, 'group_anagrams::groups')).not.toContain('graph:name')
    expect(candidatesOf(store, 'group_anagrams::groups').filter((c) => c.startsWith('graph'))).toEqual([])
  })

  it('an adjacency list named adj: the grid stays first at runtime (D59), the graph second', () => {
    const store = storeOf('graphs_adjacency_list')
    expect(candidatesOf(store, 'topo_order::adj').slice(0, 2)).toEqual(['grid:runtime', 'graph:name'])
  })

  it('the clone graph and the shared-child graph are graphs at runtime, first', () => {
    expect(candidatesOf(storeOf('graphs_clone_node'), '<module>::a')[0]).toBe('graph:runtime')
    expect(candidatesOf(storeOf('graphs_clone_node'), '<module>::clone')[0]).toBe('graph:runtime')
    expect(candidatesOf(storeOf('graphs_shared_child'), 'build::shared')[0]).toBe('graph:runtime')
  })

  it('a cyclic node class, which was a record before ticket 52, is a graph', () => {
    expect(candidatesOf(storeOf('structures_tree_cycle'), '<module>::root')[0]).toBe('graph:runtime')
  })

  it('a DP table (a list of lists of in-range ints) is no graph (D73)', () => {
    const store = storeOf('gallery_longest_common_subsequence')
    expect(candidatesOf(store, 'lcs::dp').some((c) => c.startsWith('graph'))).toBe(false)
  })
})

describe('the Graph View over a whole Trace (ticket 52; D16)', () => {
  it('the vertices sit at the same places at every Step where they are drawn', () => {
    const store = storeOf('graphs_adjacency_dict')
    const places = new Map<string, [number, number]>()
    let drawn = 0
    for (const k of stepsOf(store)) {
      const card = cardAt(store, k, 'bfs::graph')
      if (card === undefined || card.view !== 'graph') continue
      for (const vertex of graphOf(card).vertices) {
        drawn++
        const seen = places.get(vertex.id)
        if (seen === undefined) places.set(vertex.id, [vertex.x, vertex.y])
        else expect(seen, `Step ${k} vertex ${vertex.id}`).toEqual([vertex.x, vertex.y])
      }
    }
    expect(drawn).toBeGreaterThan(0)
    expect(places.size).toBe(4)
  })

  it('the Card is sized to the layout over the lifetime, the same at every Step', () => {
    const store = storeOf('graphs_adjacency_dict')
    const info = infoOf(store, 'bfs::graph')
    expect(info.graph?.kind).toBe('dict')
    expect(info.size.graph).toEqual(info.graph!.layout.size)
  })

  it('a mutual pair of the BFS graph is one edge with no arrowheads', () => {
    const store = storeOf('graphs_adjacency_dict')
    let mutual = 0
    for (const k of stepsOf(store)) {
      const card = cardAt(store, k, 'bfs::graph')
      if (card === undefined || card.view !== 'graph') continue
      mutual = Math.max(mutual, graphOf(card).edges.filter((e) => e.mutual).length)
    }
    expect(mutual).toBeGreaterThan(0)
  })

  it('the current node of the BFS labels its vertex, and the name is a Label, not a plain value', () => {
    const store = storeOf('graphs_adjacency_dict')
    let found = false
    for (const k of stepsOf(store)) {
      const scene = canvasAt(store, k, {})
      const card = scene.cards.find((c) => c.key === 'bfs::graph')
      if (card === undefined || card.view !== 'graph') continue
      const labelled = graphOf(card).vertices.find((v) => v.labels.includes('node'))
      if (labelled === undefined) continue
      found = true
      expect(scene.labelled).toContain('node')
      break
    }
    expect(found).toBe(true)
  })

  it('a node graph shows each node as its vertex text (the values, without the neighbours list), and a Chip shows the same text', () => {
    const store = storeOf('graphs_clone_node')
    const k = store.trace.steps.length - 1
    const analysis = analysisOf(store)
    const card = cardAt(store, k, '<module>::a')!
    const body = graphOf(card)
    expect(body.vertices.length).toBeGreaterThan(0)
    const heap = store.heapAt(k)
    const chip = chipTextAt(heap, { ...analysis.trees, linkClasses: analysis.linkClasses, graphClasses: analysis.graphClasses })
    for (const vertex of body.vertices) {
      expect(vertex.node).not.toBeNull()
      expect(vertex.text).toMatch(/^\d+$/)
      const obj = heap.get(vertex.node!)
      expect(obj?.t).toBe('instance')
      expect(chip(vertex.node!, obj as Instance)).toBe(vertex.text)
    }
  })

  it('the graph View is among the Views the Card offers', () => {
    const store = storeOf('graphs_adjacency_dict')
    const card = cardAt(store, stepsOf(store).at(-1)!, '<module>::dist_to')!
    // The int keys also make it an array of its values (D59), behind the graph.
    expect(card.views.map((v) => v.view)).toEqual(['hashMap', 'graph', 'array', 'raw'])
  })
})

describe('`# viz:` comments that force or ignore the graph View (ticket 52; D63)', () => {
  it('a comment forces the graph View where the graph shape holds, even without link evidence', () => {
    // group_anagrams' groups is a dict whose neighbours are words that are no key: the shape holds, the link evidence does not.
    const store = storeOf('graphs_adjacency_dict', (trace) => {
      trace.hints.magic.push({ var: 'groups', view: 'graph', line: 1, func: 'group_anagrams' })
    })
    expect(candidatesOf(store, 'group_anagrams::groups')[0]).toBe('graph:magic')
    const k = stepsOf(store).find((step) => cardAt(store, step, 'group_anagrams::groups') !== undefined)!
    expect(cardAt(store, k, 'group_anagrams::groups')!.view).toBe('graph')
  })

  it('a comment that names a Structure whose shape is no graph is ignored, with a warning on its Card', () => {
    const store = storeOf('graphs_adjacency_dict', (trace) => {
      trace.hints.magic.push({ var: 'words', view: 'graph', line: 2, func: 'group_anagrams' })
    })
    const info = infoOf(store, 'group_anagrams::words')
    expect(info.candidates.map((c) => c.view)).not.toContain('graph')
    expect(info.warnings.some((w) => w.includes('is ignored'))).toBe(true)
  })
})
