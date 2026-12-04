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
  // Gallery 17 to 19 (ticket 63): the BFS and Kahn programs' `graph = defaultdict(list)` is named `graph`; the clone
  // program's original and clone are node graphs, and its `clones` dict and `queue` are not graphs.
  gallery_shortest_path_bfs: {
    '<module>::edges': null,
    'shortest_path::graph': 'name',
    'shortest_path::dist': null,
    'shortest_path::queue': null,
  },
  gallery_course_schedule: {
    '<module>::prerequisites': null,
    'find_order::graph': 'name',
    'find_order::indegree': null,
    'find_order::queue': null,
    'find_order::order': null,
  },
  gallery_clone_graph: {
    '<module>::a': 'runtime',
    '<module>::clone': 'runtime',
    'clone_graph::clones': null,
    'clone_graph::queue': null,
  },
  // A module-level adjacency dict named `graph` whose vertex 0 has a self-loop (ticket 68); `visit` labels vertices by `node`.
  graphs_self_loop: {
    '<module>::graph': 'name',
  },
  // A global adjacency dict named `graph`, indexed by the BFS (ticket 56): the module's dict is the graph, by name.
  labels_global_graph: {
    '<module>::graph': 'name',
    'bfs::seen': null,
    'bfs::queue': null,
  },
  // A weighted adjacency dict named `graph` (ticket 67): the diagonals of the circle cross at its centre, both weighted.
  graphs_weighted_cross: {
    '<module>::graph': 'name',
  },
}

// Existing fixtures whose Structures get a graph tier, each with its reason. Any other `name` or `runtime` graph tier fails
// the sweep. Lists of lists of in-range ints (a DP table, flood-fill grids of 0 and 1) are not graphs at all since ticket 52
// (D73: an adjacency list is offered only at `name`), so the grid fixtures that were pinned at `fallback` are gone from here.
const EXISTING: Record<string, Record<string, Tier>> = {
  // A binary-named node class whose nodes form a cycle (root.left.left = root): the tree shape fails by a cycle, rule 3b.
  structures_tree_cycle: { '<module>::root': 'runtime' },
  // The user's program (ticket 70): `adj_graph` is passed to a parameter named `graph`, so it is a graph at the name tier.
  user_typing_and_return: { '<module>::adj_graph': 'name' },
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
