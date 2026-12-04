// Graph candidates on the golden Traces (DESIGN.md section 6; ticket 44; graph.ts). Every Structure of the four graph
// fixtures has its expected tier (or null), keyed by identity key (D38). A sweep over every other fixture asserts that
// no Structure gets a `name` or `runtime` graph tier unless it is named here with a reason.
import { describe, expect, it } from 'vitest'
import { analysisOf, lifetimeOf } from './analysis'
import { graphCandidateOf } from './graph'
import { fixtureNames, loadFixture } from '../testing/fixtures'
import { TraceStore } from '../trace/traceStore'
import type { Tier } from './detect'

// The graph candidate of every Structure of one fixture, by identity key. A null means no graph is offered.
function graphsOf(name: string): Record<string, Tier | null> {
  const store = new TraceStore(loadFixture(name))
  const out: Record<string, Tier | null> = {}
  for (const info of analysisOf(store).structures) {
    out[info.key] = graphCandidateOf(lifetimeOf(store, info.index))?.tier ?? null
  }
  return out
}

// Adjacency dict (`fallback` unless named `graph`), adjacency list (same), and node graphs (`runtime`).
const GRAPH_FIXTURES: Record<string, Record<string, Tier | null>> = {
  // BFS over `graph = defaultdict(list)`; the weighted `dist_to` dict; the anagram grouping dict, which has no link.
  graphs_adjacency_dict: {
    '<module>::dist_to': 'fallback',
    'bfs::graph': 'name',
    'bfs::edges': null,
    'bfs::seen': null,
    'bfs::queue': null,
    'bfs::order': null,
    'group_anagrams::words': null,
    'group_anagrams::groups': null,
  },
  // `adj = [[] for _ in range(n)]` is named `adj`; the indegree, ready and order lists are plain ints.
  graphs_adjacency_list: {
    'topo_order::adj': 'name',
    'topo_order::prereqs': null,
    'topo_order::indeg': null,
    'topo_order::ready': null,
    'topo_order::order': null,
  },
  // LeetCode 133: the original 4-cycle and its clone, each a node graph by the `neighbors` attribute. The `copies` dict
  // and the `stack` list are free-standing containers, not graphs.
  graphs_clone_node: {
    '<module>::a': 'runtime',
    '<module>::clone': 'runtime',
    'clone_graph::copies': null,
    'clone_graph::stack': null,
  },
  // Two parents share a child: the tree shape fails by sharing, and the nodes link to their own class (rule 3b).
  graphs_shared_child: {
    'build::shared': 'runtime',
  },
}

// Existing fixtures whose Structures get a graph tier, each with its reason. Any other `name` or `runtime` graph tier fails
// the sweep. The fallback grids are a known limit: a list of lists of in-range ints is an adjacency list at fallback
// (D59 keeps the grid View first at runtime), so they are pinned here too.
const EXISTING: Record<string, Record<string, Tier>> = {
  // A binary-named node class whose nodes form a cycle (root.left.left = root): the tree shape fails by a cycle, rule 3b.
  structures_tree_cycle: { '<module>::root': 'runtime' },
  // Lists of lists of ints in range (a DP table, flood-fill grids of 0 and 1): adjacency lists at fallback, not graphs.
  gallery_longest_common_subsequence: { 'lcs::dp': 'fallback' },
  grids_overlay_bfs: { 'flood::grid': 'fallback' },
  grids_overlay_outside: { '<module>::grid': 'fallback' },
  magic_overlay: { 'flood::grid': 'fallback' },
  grids_overlay_two_grids: { '<module>::grid': 'fallback' },
}

describe('graph candidates on the graph fixtures (ticket 44)', () => {
  for (const [name, expected] of Object.entries(GRAPH_FIXTURES)) {
    it(`${name}: every Structure has its expected graph tier`, () => {
      expect(graphsOf(name)).toEqual(expected)
    })
  }
})

describe('graph candidates across every fixture (ticket 44)', () => {
  it('no Structure gets a name or runtime graph tier except those named in EXISTING', () => {
    const found: string[] = []
    for (const name of fixtureNames()) {
      if (name in GRAPH_FIXTURES) continue
      for (const [key, tier] of Object.entries(graphsOf(name))) {
        if (tier === 'name' || tier === 'runtime') found.push(`${name} ${key} ${tier}`)
      }
    }
    const named: string[] = []
    for (const [name, structures] of Object.entries(EXISTING)) {
      for (const [key, tier] of Object.entries(structures)) {
        if (tier === 'name' || tier === 'runtime') named.push(`${name} ${key} ${tier}`)
      }
    }
    expect(found.sort()).toEqual(named.sort())
  })

  it('the existing fixtures get exactly the graph candidates listed in EXISTING', () => {
    for (const name of fixtureNames()) {
      if (name in GRAPH_FIXTURES) continue
      const found = Object.fromEntries(Object.entries(graphsOf(name)).filter(([, tier]) => tier !== null))
      expect(found, name).toEqual(EXISTING[name] ?? {})
    }
  })
})
