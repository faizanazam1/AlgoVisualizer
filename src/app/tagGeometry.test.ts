// Label tags and the drawing overlaps (ticket 60, D83; ticket 51), on the layout output of golden Traces. At every Step,
// with every Frame on the stack as the Selected Frame (D27), no tag overlaps a node or crosses an edge or arrow, no two tags
// overlap, tags stay inside the Card's reserved size, and no two trie edge labels overlap.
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

type Point = readonly [number, number]

// Points along an SVG path of absolute M, L, Q and C commands, every pixel or so.
export function pathPoints(d: string): Point[] {
  const tokens = d.trim().split(/\s+/)
  const points: Point[] = []
  let at: Point = [0, 0]
  let i = 0
  const num = () => Number(tokens[i++])
  const sample = (f: (t: number) => Point, length: number) => {
    const n = Math.max(2, Math.ceil(length))
    for (let s = 1; s <= n; s++) points.push(f(s / n))
  }
  while (i < tokens.length) {
    const cmd = tokens[i++]
    if (cmd === 'M') {
      at = [num(), num()]
      points.push(at)
    } else if (cmd === 'L') {
      const from = at
      const to: Point = [num(), num()]
      sample((t) => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t], Math.hypot(to[0] - from[0], to[1] - from[1]))
      at = to
    } else if (cmd === 'Q') {
      const p0 = at
      const p1: Point = [num(), num()]
      const p2: Point = [num(), num()]
      const b = (a: number, c: number, e: number, t: number) => (1 - t) ** 2 * a + 2 * (1 - t) * t * c + t ** 2 * e
      sample((t) => [b(p0[0], p1[0], p2[0], t), b(p0[1], p1[1], p2[1], t)], 400)
      at = p2
    } else if (cmd === 'C') {
      const p0 = at
      const p1: Point = [num(), num()]
      const p2: Point = [num(), num()]
      const p3: Point = [num(), num()]
      const b = (a: number, c: number, e: number, g: number, t: number) =>
        (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * c + 3 * (1 - t) * t ** 2 * e + t ** 3 * g
      sample((t) => [b(p0[0], p1[0], p2[0], p3[0], t), b(p0[1], p1[1], p2[1], p3[1], t)], 400)
      at = p3
    } else {
      throw new Error(`unexpected path command ${cmd} in ${d}`)
    }
  }
  return points
}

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
}

function drawingOf(card: CardScene): Drawing | null {
  const body = card.body
  if (body.kind === 'linked') {
    return {
      tags: body.nodes.flatMap((node) => linkedTagBoxes(node, node.labels).map((box, i) => ({ name: node.labels[i], box }))),
      nodes: body.nodes.map((node) => ({ x: node.x, y: node.y, width: NODE_WIDTH, height: NODE_HEIGHT })),
      edges: body.edges.map((edge) => edge.d),
      edgeLabels: [],
    }
  }
  if (body.kind === 'tree') {
    return {
      tags: body.nodes.flatMap((node) => treeTagBoxes(node, node.labels).map((box, i) => ({ name: node.labels[i], box }))),
      nodes: body.nodes.map((node) => ({ x: node.x, y: node.y, width: TREE_NODE_WIDTH, height: TREE_NODE_HEIGHT })),
      edges: body.edges.map((edge) => edge.d),
      edgeLabels: body.edges.flatMap((edge) => edgeLabelBox(edge) ?? []),
    }
  }
  if (body.kind === 'graph') {
    const r = GRAPH_VERTEX_SIZE / 2
    return {
      tags: body.vertices.flatMap((v) => graphTagBoxes(v, v.labels).map((box, i) => ({ name: v.labels[i], box }))),
      nodes: body.vertices.map((v) => ({ x: v.x - r, y: v.y - r, width: 2 * r, height: 2 * r })),
      edges: body.edges.map((edge) => edge.d),
      edgeLabels: [],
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

function checkFixture(fixture: string): { tags: number; edgeLabels: number } {
  let tags = 0
  let edgeLabels = 0
  for (const { where, drawing, reserved } of drawings(fixture)) {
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
  return { tags, edgeLabels }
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

describe('graphs: tags sit outside the circle, off its edges (ticket 60)', () => {
  for (const fixture of ['graphs_clone_node', 'graphs_shared_child', 'graphs_adjacency_dict', 'labels_global_graph']) {
    it(fixture, () => {
      checkFixture(fixture)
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
