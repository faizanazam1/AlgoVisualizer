// Label tags and the drawing overlaps (ticket 60, D83; ticket 51), on the layout output of golden Traces. At every Step,
// with every Frame on the stack as the Selected Frame (D27), no tag overlaps a node or crosses an edge or arrow, no two tags
// overlap, tags stay inside the Card's reserved size, and no two trie edge labels overlap. Graph weight pills (ticket 67) never
// overlap each other, a vertex or a tag, and each keeps its place at every Step.
import { describe, expect, it } from 'vitest'
import { loadFixture, openTrace } from '../testing/fixtures'
import type { CardScene } from '../structures/cards'
import { analysisOf } from '../structures/analysis'
import { linkedTagBoxes, NODE_HEIGHT, NODE_WIDTH } from '../structures/linkedList'
import { edgeLabelBox, TREE_NODE_HEIGHT, TREE_NODE_WIDTH, treeTagBoxes } from '../structures/tree'
import { GRAPH_VERTEX_SIZE, graphTagBoxes } from '../structures/graphLayout'
import type { Box } from '../structures/tags'
import { selectScene } from './scene'
import { reducer, type AppState } from './store'
import { pathPoints, type PathPoint as Point } from '../testing/paths'

function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
}

// Whether a line through the points (1.5 px wide) touches a box.
function crosses(points: readonly Point[], box: Box): boolean {
  const m = 1
  return points.some(([x, y]) => x > box.x - m && x < box.x + box.width + m && y > box.y - m && y < box.y + box.height + m)
}

// What one Card draws at one Step: its tags (with the name), node boxes, edge paths and trie edge label boxes.
interface Drawing {
  readonly tags: { readonly name: string; readonly box: Box }[]
  readonly nodes: Box[]
  readonly edges: string[]
  readonly edgeLabels: Box[]
  // The weight pills of a graph (ticket 67).
  readonly weights: Box[]
}

function drawingOf(card: CardScene): Drawing | null {
  const body = card.body
  if (body.kind === 'linked') {
    return {
      tags: body.nodes.flatMap((node) => linkedTagBoxes(node, node.labels).map((box, i) => ({ name: node.labels[i], box }))),
      nodes: body.nodes.map((node) => ({ x: node.x, y: node.y, width: NODE_WIDTH, height: NODE_HEIGHT })),
      edges: body.edges.map((edge) => edge.d),
      edgeLabels: [],
      weights: [],
    }
  }
  if (body.kind === 'tree') {
    return {
      tags: body.nodes.flatMap((node) => treeTagBoxes(node, node.labels).map((box, i) => ({ name: node.labels[i], box }))),
      nodes: body.nodes.map((node) => ({ x: node.x, y: node.y, width: TREE_NODE_WIDTH, height: TREE_NODE_HEIGHT })),
      edges: body.edges.map((edge) => edge.d),
      edgeLabels: body.edges.flatMap((edge) => edgeLabelBox(edge) ?? []),
      weights: [],
    }
  }
  if (body.kind === 'graph') {
    const r = GRAPH_VERTEX_SIZE / 2
    return {
      tags: body.vertices.flatMap((v) => graphTagBoxes(v, v.labels).map((box, i) => ({ name: v.labels[i], box }))),
      nodes: body.vertices.map((v) => ({ x: v.x - r, y: v.y - r, width: 2 * r, height: 2 * r })),
      edges: body.edges.map((edge) => edge.d),
      edgeLabels: [],
      weights: body.edges.flatMap((edge) => (edge.pill === null ? [] : [edge.pill])),
    }
  }
  return null
}

// Every Card drawing of a fixture at every Step, with each Frame on the stack selected in turn.
function* drawings(fixture: string): Generator<{ where: string; card: CardScene; drawing: Drawing; reserved: { width: number; height: number } }> {
  const start = openTrace(loadFixture(fixture))
  const store = start.trace!
  const analysis = analysisOf(store)
  for (let k = 0; k < store.length; k++) {
    const atStep: AppState = reducer(start, { type: 'jumpToStep', index: k })
    for (const frame of store.step(k).stack) {
      const scene = selectScene(reducer(atStep, { type: 'frameSelected', id: frame }))
      for (const card of scene.canvas.cards) {
        const drawing = drawingOf(card)
        if (drawing === null) continue
        const info = analysis.structures.find((s) => s.key === card.key)!
        yield { where: `${fixture} Step ${k} Frame ${frame} ${card.title}`, card, drawing, reserved: info.size[card.view] }
      }
    }
  }
}

function checkFixture(fixture: string): { tags: number; edgeLabels: number; weights: number } {
  let tags = 0
  let edgeLabels = 0
  let weights = 0
  for (const { where, drawing, reserved } of drawings(fixture)) {
    drawing.weights.forEach((pill, i) => {
      weights += 1
      for (const node of drawing.nodes) expect(overlaps(pill, node), `${where}: a weight pill on a node`).toBe(false)
      for (const tag of drawing.tags) expect(overlaps(pill, tag.box), `${where}: a weight pill on tag ${tag.name}`).toBe(false)
      drawing.weights.slice(i + 1).forEach((other) => expect(overlaps(pill, other), `${where}: two weight pills`).toBe(false))
      expect(pill.x >= 0 && pill.y >= 0, `${where}: a weight pill starts outside the Card`).toBe(true)
      expect(pill.x + pill.width <= reserved.width && pill.y + pill.height <= reserved.height, `${where}: a weight pill past the Card`).toBe(true)
    })
    const paths = drawing.edges.map(pathPoints)
    drawing.tags.forEach(({ name, box }, i) => {
      tags += 1
      for (const node of drawing.nodes) expect(overlaps(box, node), `${where}: tag ${name} on a node`).toBe(false)
      paths.forEach((points, e) => expect(crosses(points, box), `${where}: tag ${name} on edge ${drawing.edges[e]}`).toBe(false))
      drawing.tags.slice(i + 1).forEach((other) => expect(overlaps(box, other.box), `${where}: tags ${name} and ${other.name}`).toBe(false))
      for (const label of drawing.edgeLabels) expect(overlaps(box, label), `${where}: tag ${name} on an edge label`).toBe(false)
      expect(box.x >= 0 && box.y >= 0, `${where}: tag ${name} starts outside the Card`).toBe(true)
      expect(box.x + box.width <= reserved.width && box.y + box.height <= reserved.height, `${where}: tag ${name} past the Card`).toBe(true)
    })
    drawing.edgeLabels.forEach((label, i) => {
      edgeLabels += 1
      drawing.edgeLabels.slice(i + 1).forEach((other) => expect(overlaps(label, other), `${where}: two trie edge labels`).toBe(false))
      for (const node of drawing.nodes) expect(overlaps(label, node), `${where}: a trie edge label on a node`).toBe(false)
    })
  }
  return { tags, edgeLabels, weights }
}

describe('linked lists: tags stay off nodes and arrows (ticket 60; ticket 51)', () => {
  for (const fixture of [
    'gallery_reverse_linked_list',
    'gallery_merge_sorted_lists',
    'gallery_linked_list_cycle',
    'structures_linked_doubly',
    'structures_linked_random',
    'structures_linked_custom_names',
    'structures_merge',
    'labels_tags',
  ]) {
    it(fixture, () => {
      const { tags } = checkFixture(fixture)
      expect(tags).toBeGreaterThan(0)
    })
  }
})

describe('trees and tries: tags beside nodes, off every edge; trie edge labels apart (ticket 60; ticket 51)', () => {
  for (const fixture of [
    'gallery_implement_trie',
    'gallery_max_depth',
    'gallery_level_order_bfs',
    'structures_tree_binary',
    'structures_tree_nary',
    'structures_tree_handle',
    'structures_tree_fallback',
    'structures_trie_root',
  ]) {
    it(fixture, () => {
      const { tags } = checkFixture(fixture)
      expect(tags).toBeGreaterThan(0)
    })
  }

  it('the trie fixtures draw edge labels', () => {
    expect(checkFixture('gallery_implement_trie').edgeLabels).toBeGreaterThan(0)
    expect(checkFixture('structures_trie_root').edgeLabels).toBeGreaterThan(0)
  })
})

describe('graphs: tags sit beside their vertex, off its edges (tickets 60 and 69)', () => {
  for (const fixture of [
    'graphs_clone_node',
    'graphs_shared_child',
    'graphs_adjacency_dict',
    'labels_global_graph',
    'graphs_self_loop',
    'gallery_course_schedule',
  ]) {
    it(fixture, () => {
      checkFixture(fixture)
    })
  }
})

const GRAPH_FIXTURES = [
  'graphs_adjacency_dict',
  'graphs_adjacency_list',
  'graphs_clone_node',
  'graphs_shared_child',
  'graphs_weighted_cross',
  'labels_global_graph',
  'labels_tags',
  'gallery_course_schedule',
]

describe('graph weight pills never overlap a pill, a vertex or a tag, at any Step (ticket 67)', () => {
  for (const fixture of GRAPH_FIXTURES) {
    it(fixture, () => {
      checkFixture(fixture)
    })
  }

  it('the crossing diagonals of graphs_weighted_cross are both weighted, so both pills are checked', () => {
    expect(checkFixture('graphs_weighted_cross').weights).toBeGreaterThan(0)
  })
})

describe('graph weight pills keep their place at every Step (ticket 67; D16)', () => {
  for (const fixture of GRAPH_FIXTURES) {
    it(fixture, () => {
      // Each pair of vertices, by its two ids in either order, has one pill centre over the whole Trace.
      const centres = new Map<string, Set<string>>()
      for (const { card } of drawings(fixture)) {
        if (card.body.kind !== 'graph') continue
        for (const edge of card.body.edges) {
          if (edge.pill === null) continue
          const key = edge.id.split('->').sort().join(' ')
          const set = centres.get(key) ?? new Set<string>()
          set.add(`${edge.pill.x + edge.pill.width / 2},${edge.pill.y + edge.pill.height / 2}`)
          centres.set(key, set)
        }
      }
      for (const [key, set] of centres) expect(set.size, `pill ${key} moves`).toBe(1)
    })
  }
})

// Self-loops (ticket 68): measured on the drawn path (the Card's edge `d`), not on the layout's numbers. Every loop's box is
// inside the graph's box, clear of its vertex's tags and of every other vertex's circle, and the same path at every Step.
function checkSelfLoops(fixture: string): number {
  const r = GRAPH_VERTEX_SIZE / 2
  const paths = new Map<string, Set<string>>()
  let loops = 0
  for (const { where, card } of drawings(fixture)) {
    if (card.body.kind !== 'graph') continue
    const body = card.body
    for (const edge of body.edges) {
      const [from, to] = edge.id.split('->')
      if (from !== to) continue
      loops += 1
      const vertex = body.vertices.find((v) => v.id === from)!
      const points = pathPoints(edge.d)
      const xs = points.map((p) => p[0])
      const ys = points.map((p) => p[1])
      const box: Box = { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) }
      expect(box.x >= 0 && box.y >= 0 && box.x + box.width <= body.width && box.y + box.height <= body.height, `${where}: loop on ${from} outside the graph`).toBe(true)
      for (const tag of graphTagBoxes(vertex, vertex.labels)) {
        expect(overlaps(box, tag), `${where}: loop on ${from} over its tags`).toBe(false)
      }
      for (const other of body.vertices) {
        if (other.id === from) continue
        expect(overlaps(box, { x: other.x - r, y: other.y - r, width: 2 * r, height: 2 * r }), `${where}: loop on ${from} over vertex ${other.id}`).toBe(false)
      }
      const seen = paths.get(from) ?? new Set<string>()
      seen.add(edge.d)
      paths.set(from, seen)
    }
  }
  for (const [id, distinct] of paths) expect(distinct.size, `loop on ${id} is the same at every Step`).toBe(1)
  return loops
}

describe('self-loops: off their vertex\'s tags and other vertices, the same at every Step (ticket 68)', () => {
  it('graphs_self_loop: the loop on vertex 0 is drawn at every Step that has it, and never moves', () => {
    expect(checkSelfLoops('graphs_self_loop')).toBeGreaterThan(0)
  })

  for (const fixture of ['graphs_clone_node', 'graphs_shared_child', 'graphs_adjacency_dict', 'labels_global_graph']) {
    it(`${fixture}: no self-loop, or each one clear`, () => {
      checkSelfLoops(fixture)
    })
  }
})

describe('the room the tags need is reserved over the whole Trace (ticket 60; D26)', () => {
  it('several names on one node stack, and a long name is never cut: the fixture labels_tags draws them all', () => {
    const names = new Set<string>()
    let stacked = 0
    for (const { drawing } of drawings('labels_tags')) {
      for (const { name } of drawing.tags) names.add(name)
      // A linked list stack's tags share their centre (labels_tags stacks four names on first_node).
      const perNode = new Map<string, number>()
      for (const { box } of drawing.tags) {
        const key = `${box.x + box.width / 2}`
        perNode.set(key, (perNode.get(key) ?? 0) + 1)
      }
      stacked = Math.max(stacked, ...perNode.values())
    }
    expect([...names]).toEqual(expect.arrayContaining(['first_node', 'current_position', 'slow', 'fast', 'search_tree', 'walker', 'word_root', 'node_here']))
    expect(stacked).toBeGreaterThanOrEqual(3)
  })
})
