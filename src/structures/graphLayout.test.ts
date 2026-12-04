// The graph layout and per-Step edges (DESIGN.md section 6; ticket 52; graphLayout.ts). The positions are worked out once over
// the lifetime (D16), in order of first appearance; a mutual pair is one edge; a weight is the text of a `(v, w)` tuple or an
// inner dict's value. Most tests build their Heap by hand; the layered layout (ticket 69) is also checked on the golden Traces.
import { describe, expect, it } from 'vitest'
import type { HeapObj, Value } from '../trace/types'
import type { Shape } from './detect'
import { analysisOf, lifetimeOf, type StructureInfo } from './analysis'
import { fixtureNames, loadFixture, openTrace } from '../testing/fixtures'
import { TraceStore } from '../trace/traceStore'
import { reducer } from '../app/store'
import { selectScene } from '../app/scene'
import {
  circleLayout,
  edgeGeometry,
  graphEdgesOf,
  graphLayoutOf,
  graphStepOf,
  graphTagBoxes,
  GRAPH_PAD,
  GRAPH_VERTEX_SIZE,
  layeredLayout,
  SELF_LOOP_MIN,
  SELF_LOOP_SIZE,
  selfLoopBox,
  selfLoopGeometry,
  weightPillOf,
  type GraphLayout,
  type GraphPlace,
  type TagSide,
} from './graphLayout'
import { tagWidth, TAG_HEIGHT } from './tags'
import { roomOf, type Box } from './tags'
import { pathPoints } from '../testing/paths'

const int = (v: number): Value => ({ k: 'prim', v })
const ref = (id: number): Value => ({ k: 'ref', id })
const pair = (v: number, w: number): Value => ({ k: 'tuple', items: [int(v), int(w)] })

// An adjacency dict `{key: [neighbours]}` as a Heap, the dict is id 1 and each list is its own object.
function dictShape(adj: readonly (readonly [number, readonly number[]])[]): Shape {
  const heap = new Map<number, HeapObj>()
  heap.set(1, { t: 'dict', entries: adj.map(([key], i): [Value, Value] => [int(key), ref(i + 2)]) })
  adj.forEach(([, neighbours], i) => heap.set(i + 2, { t: 'list', items: neighbours.map((v) => int(v)) }))
  return shapeOf(heap, [1])
}

function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
}

// A Shape over the given Heap: its members are every object, and its roots those that no other member refers to.
function shapeOf(heap: Map<number, HeapObj>, roots: number[]): Shape {
  const ids = [...heap.keys()].sort((a, b) => a - b)
  return {
    ids,
    members: ids.map((id) => heap.get(id)!),
    roots: roots.map((id) => heap.get(id)!),
    ctx: { heap, nodeClasses: new Set(), classes: new Map(), handleClasses: new Set() },
  }
}

describe('circleLayout: the vertices on one circle, the first at the top, the rest clockwise (D16)', () => {
  it('one vertex sits at the centre of a 104 px square (its circle and the padding)', () => {
    const layout = circleLayout(['0'])
    const pad = GRAPH_PAD + GRAPH_VERTEX_SIZE / 2
    expect(layout.places).toEqual([{ id: '0', x: pad, y: pad, side: 'above' }])
    expect(layout.size).toEqual({ width: GRAPH_VERTEX_SIZE + 2 * GRAPH_PAD, height: GRAPH_VERTEX_SIZE + 2 * GRAPH_PAD })
  })

  it('two vertices sit one above the other on a circle of radius 80, so the box is one circle wide and 264 px tall', () => {
    const layout = circleLayout(['a', 'b'])
    const [top, bottom] = layout.places
    expect(top.id).toBe('a')
    expect(top.x).toBe(bottom.x)
    expect(top.y).toBeLessThan(bottom.y)
    expect(bottom.y - top.y).toBe(160)
    expect(layout.size).toEqual({ width: GRAPH_VERTEX_SIZE + 2 * GRAPH_PAD, height: 160 + GRAPH_VERTEX_SIZE + 2 * GRAPH_PAD })
  })

  it('twelve vertices: the radius is 12 * 64 / 2π, the first is at the top and the fourth (a quarter turn) is on the right', () => {
    const ids = Array.from({ length: 12 }, (_, i) => String(i))
    const layout = circleLayout(ids)
    const radius = (12 * 64) / (2 * Math.PI)
    const box = 2 * radius + GRAPH_VERTEX_SIZE + 2 * GRAPH_PAD
    expect(layout.size.width).toBeCloseTo(box, 1)
    expect(layout.size.height).toBeCloseTo(box, 1)
    const [first, , , fourth] = layout.places
    expect(first.id).toBe('0')
    expect(fourth.x).toBeGreaterThan(first.x)
    expect(fourth.y).toBeCloseTo(first.y + radius, 1)
  })

  it('is deterministic: the same ids give the same places and size', () => {
    const ids = ['3', "'a'", '7', '0', '12']
    expect(circleLayout(ids)).toEqual(circleLayout(ids))
  })
})

describe('graphLayoutOf: the vertices in order of first appearance over the lifetime (D16)', () => {
  it('a dict lists each key, then its neighbours, in the order the Trace holds them', () => {
    // graph = {2: a list [0], 0: a list [2]}: 2 first, then its neighbour 0.
    const heap = new Map<number, HeapObj>([
      [1, { t: 'dict', entries: [[int(2), ref(2)], [int(0), ref(3)]] }],
      [2, { t: 'list', items: [int(0)] }],
      [3, { t: 'list', items: [int(2)] }],
    ])
    const layout = graphLayoutOf('dict', [shapeOf(heap, [1])])
    expect(layout.places.map((p) => p.id)).toEqual(['2', '0'])
  })

  it('a later Step adds its new vertices after the ones already placed', () => {
    const first = new Map<number, HeapObj>([[1, { t: 'list', items: [ref(2)] }], [2, { t: 'list', items: [int(1)] }]])
    const second = new Map<number, HeapObj>([
      [1, { t: 'list', items: [ref(2), ref(3)] }],
      [2, { t: 'list', items: [int(1)] }],
      [3, { t: 'list', items: [int(0)] }],
    ])
    const layout = graphLayoutOf('list', [shapeOf(first, [1]), shapeOf(second, [1])])
    expect(layout.places.map((p) => p.id)).toEqual(['0', '1'])
  })
})

describe('graphStepOf and graphEdgesOf: the arrows of one Step', () => {
  it('a mutual pair is one edge with no direction, its id lower vertex first', () => {
    const heap = new Map<number, HeapObj>([
      [1, { t: 'dict', entries: [[int(0), ref(2)], [int(1), ref(3)]] }],
      [2, { t: 'list', items: [int(1)] }],
      [3, { t: 'list', items: [int(0)] }],
    ])
    const step = graphStepOf('dict', [heap.get(1)!], [1, 2, 3], heap)
    const order = new Map(step.vertices.map((id, i) => [id, i] as const))
    const edges = graphEdgesOf(step, order)
    expect(edges).toEqual([{ id: '0->1', from: '0', to: '1', mutual: true, weight: null }])
  })

  it('a one-way arrow keeps its direction and its id is from->to', () => {
    const heap = new Map<number, HeapObj>([
      [1, { t: 'dict', entries: [[int(0), ref(2)]] }],
      [2, { t: 'list', items: [int(1)] }],
    ])
    const step = graphStepOf('dict', [heap.get(1)!], [1, 2], heap)
    const order = new Map(step.vertices.map((id, i) => [id, i] as const))
    expect(graphEdgesOf(step, order)).toEqual([{ id: '0->1', from: '0', to: '1', mutual: false, weight: null }])
  })

  it('a tuple neighbour (v, w) is weighted by w, and an inner dict value is weighted by its value', () => {
    const heap = new Map<number, HeapObj>([
      [1, { t: 'dict', entries: [[int(0), ref(2)], [int(1), ref(3)]] }],
      [2, { t: 'list', items: [pair(1, 7)] }],
      [3, { t: 'dict', entries: [[int(2), int(4)]] }],
    ])
    const step = graphStepOf('dict', [heap.get(1)!], [1, 2, 3], heap)
    const order = new Map(step.vertices.map((id, i) => [id, i] as const))
    expect(graphEdgesOf(step, order)).toEqual([
      { id: '0->1', from: '0', to: '1', mutual: false, weight: '7' },
      { id: '1->2', from: '1', to: '2', mutual: false, weight: '4' },
    ])
  })

  it('a node graph has one vertex per present instance, and a pair of references each way is one mutual edge', () => {
    const heap = new Map<number, HeapObj>([
      [1, { t: 'instance', cls: 'Node', attrs: { val: int(1), neighbors: ref(2) } }],
      [2, { t: 'list', items: [ref(3)] }],
      [3, { t: 'instance', cls: 'Node', attrs: { val: int(2), neighbors: ref(4) } }],
      [4, { t: 'list', items: [ref(1)] }],
    ])
    const step = graphStepOf('node', [], [1, 2, 3, 4], heap)
    expect(step.vertices).toEqual(['1', '3'])
    const order = new Map(step.vertices.map((id, i) => [id, i] as const))
    expect(graphEdgesOf(step, order)).toEqual([{ id: '1->3', from: '1', to: '3', mutual: true, weight: null }])
  })
})

describe('edgeGeometry: an arrow runs from one circle edge to the other', () => {
  it('a straight edge starts and ends on the two circles, and its weight sits at the middle', () => {
    const r = GRAPH_VERTEX_SIZE / 2
    const geometry = edgeGeometry({ id: 'a', x: 0, y: 0 }, { id: 'b', x: 100, y: 0 })
    expect(geometry.d).toBe(`M ${r} 0 L ${100 - r} 0`)
    expect(geometry.lx).toBe(50)
    expect(geometry.ly).toBe(0)
  })
})

describe('selfLoopGeometry: a loop on the side opposite its tags, inside the layout (ticket 68)', () => {
  it('a single vertex sits at the centre with its tags above it, so its loop is below and clear of the tags', () => {
    const tags = roomOf(['node'])
    const layout = circleLayout(['0'], tags)
    const place = layout.places[0]
    const [tag] = graphTagBoxes(place, ['node'])
    const box = selfLoopBox(place, SELF_LOOP_SIZE)
    expect(tag.y + tag.height).toBeLessThan(place.y - GRAPH_VERTEX_SIZE / 2)
    expect(box.y).toBeGreaterThan(place.y)
    expect(overlaps(box, tag)).toBe(false)
    expect(box.y + box.height).toBeLessThanOrEqual(layout.size.height)
  })

  it('the far point, where the weight sits, is r + size from the centre, toward the layout centre, for every side', () => {
    const r = GRAPH_VERTEX_SIZE / 2
    const towardCentre: Record<TagSide, [number, number]> = { above: [0, 1], below: [0, -1], left: [1, 0], right: [-1, 0] }
    for (const side of Object.keys(towardCentre) as TagSide[]) {
      const place: Pick<GraphPlace, 'x' | 'y' | 'side'> = { x: 100, y: 100, side }
      const { lx, ly } = selfLoopGeometry(place, SELF_LOOP_SIZE)
      const [ex, ey] = towardCentre[side]
      expect(lx, side).toBeCloseTo(100 + ex * (r + SELF_LOOP_SIZE), 1)
      expect(ly, side).toBeCloseTo(100 + ey * (r + SELF_LOOP_SIZE), 1)
    }
  })

  it('the curve leaves the vertex circle and comes back to it, so its ends are on the circle', () => {
    const r = GRAPH_VERTEX_SIZE / 2
    const place: Pick<GraphPlace, 'x' | 'y' | 'side'> = { x: 100, y: 100, side: 'right' }
    const points = pathPoints(selfLoopGeometry(place, SELF_LOOP_SIZE).d)
    const first = points[0]
    const last = points[points.length - 1]
    expect(Math.hypot(first[0] - 100, first[1] - 100)).toBeCloseTo(r, 1)
    expect(Math.hypot(last[0] - 100, last[1] - 100)).toBeCloseTo(r, 1)
  })

  it('a loop with nothing in its way keeps its full size', () => {
    expect(graphLayoutOf('dict', [dictShape([[0, [0]]])]).loops.get('0')).toBe(SELF_LOOP_SIZE)
  })

  it('a loop whose axis runs into a straight edge shrinks to the minimum size', () => {
    // Vertex 0 is at the top and its loop points down, straight at vertex 1 below it.
    expect(graphLayoutOf('dict', [dictShape([[0, [0, 1]], [1, []]])]).loops.get('0')).toBe(SELF_LOOP_MIN)
  })

  it('a self-loop in a four-cycle keeps its full size: no straight edge runs along its axis', () => {
    const layout = graphLayoutOf('dict', [dictShape([[0, [0, 1]], [1, [2]], [2, [3]], [3, [0]]])])
    expect(layout.loops.get('0')).toBe(SELF_LOOP_SIZE)
    expect(layout.loops.has('1')).toBe(false)
  })

  it('every loop stays inside the layout box', () => {
    const adjacencies: [number, number[]][][] = [
      [[0, [0]]],
      [[0, [0, 1]], [1, []]],
      [[0, [0, 1]], [1, [2]], [2, [3]], [3, [0]]],
    ]
    for (const adj of adjacencies) {
      const layout = graphLayoutOf('dict', [dictShape(adj)])
      for (const place of layout.places) {
        const size = layout.loops.get(place.id)
        if (size === undefined) continue
        const box = selfLoopBox(place, size)
        expect(box.x).toBeGreaterThanOrEqual(0)
        expect(box.y).toBeGreaterThanOrEqual(0)
        expect(box.x + box.width).toBeLessThanOrEqual(layout.size.width)
        expect(box.y + box.height).toBeLessThanOrEqual(layout.size.height)
      }
    }
  })

  it('an edge from a vertex to itself is not a straight edge: edgeGeometry refuses it', () => {
    const place = { id: '0', x: 0, y: 0 }
    expect(() => edgeGeometry(place, place)).toThrow()
  })
})

// The arrows a graph Structure has at some Step, as [from, to] pairs over its whole lifetime.
function arrowsOf(store: TraceStore, info: StructureInfo): [string, string][] {
  const plan = info.graph!
  const arrows = new Map<string, [string, string]>()
  for (const shape of lifetimeOf(store, info.index).shapes) {
    for (const a of graphStepOf(plan.kind, shape.roots, shape.ids, shape.ctx.heap).arrows) {
      arrows.set(`${a.from}\u0000${a.to}`, [a.from, a.to])
    }
  }
  return [...arrows.values()]
}

// The graph Structure `key` of a golden Trace: its layout and its arrows.
function graphOf(name: string, key: string): { store: TraceStore; layout: GraphLayout; arrows: [string, string][] } {
  const store = new TraceStore(loadFixture(name))
  const info = analysisOf(store).structures.find((s) => s.key === key)!
  return { store, layout: info.graph!.layout, arrows: arrowsOf(store, info) }
}

function placeOf(layout: GraphLayout, id: string): GraphPlace {
  return layout.places.find((p) => p.id === id)!
}

// The layer of each vertex, from its height: layers are 72 px apart, and the top one is layer 0 (ticket 69).
function layersOf(layout: GraphLayout): Record<string, number> {
  const top = Math.min(...layout.places.map((p) => p.y))
  return Object.fromEntries(layout.places.map((p) => [p.id, Math.round((p.y - top) / 72)]))
}

// A layered graph has every tag on its vertex's right side (ticket 69); a circle has tags on the side away from its centre.
function isLayered(layout: GraphLayout): boolean {
  return layout.places.every((p) => p.side === 'right')
}

// A circle: every vertex sits where circleLayout puts it, and no edge is bent.
function expectCircle(layout: GraphLayout): void {
  expect(layout.places).toEqual(circleLayout(layout.places.map((p) => p.id), layout.tags).places)
  expect(layout.bends.size).toBe(0)
}

describe('Course Schedule: a dependency graph is laid out in layers, every arrow pointing down (ticket 69)', () => {
  it('a prerequisite sits one layer above the courses that need it, and every arrow points down', () => {
    const { layout, arrows } = graphOf('gallery_course_schedule', 'find_order::graph')
    expect(isLayered(layout)).toBe(true)
    expect(arrows).toHaveLength(5)
    for (const [from, to] of arrows) {
      expect(placeOf(layout, to).y, `${from} -> ${to}`).toBeGreaterThan(placeOf(layout, from).y)
    }
    // 0 is taken first; 1 and 3 need 0; 2 needs 1, 5 needs 3, and 4 needs 5.
    expect(layersOf(layout)).toEqual({ '0': 0, '1': 1, '2': 2, '3': 1, '5': 2, '4': 3 })
  })

  it('the vertices sit at the same places at every Step where they are drawn (D16)', () => {
    const start = openTrace(loadFixture('gallery_course_schedule'))
    const store = start.trace!
    const { layout } = graphOf('gallery_course_schedule', 'find_order::graph')
    const drawn = new Set<string>()
    for (let k = 0; k < store.length; k++) {
      const scene = selectScene(reducer(start, { type: 'jumpToStep', index: k }))
      const card = scene.canvas.cards.find((c) => c.key === 'find_order::graph')
      if (card === undefined || card.body.kind !== 'graph') continue
      for (const vertex of card.body.vertices) {
        drawn.add(vertex.id)
        const place = placeOf(layout, vertex.id)
        expect(vertex.x, `Step ${k} vertex ${vertex.id}`).toBe(place.x)
        expect(vertex.y, `Step ${k} vertex ${vertex.id}`).toBe(place.y)
      }
    }
    expect([...drawn].sort()).toEqual(['0', '1', '2', '3', '4', '5'])
  })
})

describe('graphs with a mutual pair, a self-loop or a cycle keep the circle (ticket 69)', () => {
  const circles: [string, string][] = [
    ['gallery_shortest_path_bfs', 'shortest_path::graph'],
    ['graphs_adjacency_dict', 'bfs::graph'],
    ['gallery_clone_graph', '<module>::a'],
    ['graphs_self_loop', '<module>::graph'],
    ['structures_tree_cycle', '<module>::root'],
  ]
  for (const [name, key] of circles) {
    it(`${name} ${key}`, () => {
      expectCircle(graphOf(name, key).layout)
    })
  }
})

describe('every layered graph of the golden Traces: no edge passes through a vertex (ticket 69)', () => {
  it('no straight or bent edge comes within 20 px of a vertex it does not join, at any Step', () => {
    let checked = 0
    for (const name of fixtureNames()) {
      const store = new TraceStore(loadFixture(name))
      for (const info of analysisOf(store).structures) {
        if (info.graph === undefined || !isLayered(info.graph.layout)) continue
        const layout = info.graph.layout
        for (const [from, to] of arrowsOf(store, info)) {
          const geometry = edgeGeometry(placeOf(layout, from), placeOf(layout, to), layout.bends.get(`${from}->${to}`))
          for (const [x, y] of pathPoints(geometry.d)) {
            for (const p of layout.places) {
              if (p.id === from || p.id === to) continue
              expect(Math.hypot(x - p.x, y - p.y), `${name} ${info.key}: ${from} -> ${to} near ${p.id}`).toBeGreaterThanOrEqual(20)
            }
          }
          checked++
        }
      }
    }
    expect(checked).toBeGreaterThan(0)
  })
})

describe('layeredLayout: layers are longest paths, rows are ordered by the barycentre (ticket 69)', () => {
  it('a vertex is one layer below its highest parent; sources and isolated vertices are in layer 0', () => {
    // a -> b -> c, and a -> c: c is two layers down, through b. d -> c as well, and g stands alone.
    const layout = layeredLayout(['a', 'b', 'c', 'd', 'g'], [['a', 'b'], ['b', 'c'], ['a', 'c'], ['d', 'c']])!
    expect(layersOf(layout)).toEqual({ a: 0, b: 1, c: 2, d: 0, g: 0 })
  })

  it('a row is ordered by the barycentre of its parents, and a tie keeps first appearance', () => {
    // b -> c and a -> d: the row below starts as c, d, but d's parent a is left of c's parent b, so d goes first.
    const swapped = layeredLayout(['a', 'b', 'c', 'd'], [['b', 'c'], ['a', 'd']])!
    expect(placeOf(swapped, 'd').x).toBeLessThan(placeOf(swapped, 'c').x)
    expect(placeOf(swapped, 'a').x).toBeLessThan(placeOf(swapped, 'b').x)
    // a -> p and a -> q: both have the same parent, so p keeps its place before q.
    const tied = layeredLayout(['a', 'p', 'q'], [['a', 'p'], ['a', 'q']])!
    expect(placeOf(tied, 'p').x).toBeLessThan(placeOf(tied, 'q').x)
  })

  it('a row is centred under the widest row, and neighbours are 64 px apart, or 60 px plus the tag width apart', () => {
    const layout = layeredLayout(['a', 'b', 'c', 'd', 'g'], [['a', 'b'], ['b', 'c'], ['a', 'c'], ['d', 'c']])!
    // Layer 0 is a, d, g: 64 px apart. b, alone in layer 1, is centred under d.
    expect(placeOf(layout, 'd').x - placeOf(layout, 'a').x).toBe(64)
    expect(placeOf(layout, 'b').x).toBe(placeOf(layout, 'd').x)
    const wide = layeredLayout(['a', 'p', 'q'], [['a', 'p'], ['a', 'q']], { count: 1, width: 100 })!
    expect(placeOf(wide, 'q').x - placeOf(wide, 'p').x).toBe(GRAPH_VERTEX_SIZE + 4 + 100 + 16)
  })

  it('layers are 72 px apart, with 32 px above the top circle and below the bottom one', () => {
    const layout = layeredLayout(['a', 'b', 'c'], [['a', 'b'], ['b', 'c']])!
    expect(placeOf(layout, 'a').y).toBe(GRAPH_PAD + GRAPH_VERTEX_SIZE / 2)
    expect(placeOf(layout, 'b').y - placeOf(layout, 'a').y).toBe(72)
    expect(layout.size.height).toBe(2 * GRAPH_PAD + GRAPH_VERTEX_SIZE + 2 * 72)
  })

  it('a graph with a cycle, or a mutual pair, has no layers', () => {
    expect(layeredLayout(['a', 'b', 'c'], [['a', 'b'], ['b', 'c'], ['c', 'a']])).toBeNull()
    expect(layeredLayout(['a', 'b'], [['a', 'b'], ['b', 'a']])).toBeNull()
  })
})

describe('an arrow that would pass through a vertex is bent into a curve (ticket 69)', () => {
  it('a -> c runs straight through b, so it curves to one side and clears b; the other arrows stay straight', () => {
    // a -> b -> c, and a -> c: the three sit in one column, so the straight a -> c passes through b.
    const layout = layeredLayout(['a', 'b', 'c'], [['a', 'b'], ['b', 'c'], ['a', 'c']])!
    expect([...layout.bends.keys()]).toEqual(['a->c'])
    const a = placeOf(layout, 'a')
    const b = placeOf(layout, 'b')
    const c = placeOf(layout, 'c')
    const bend = layout.bends.get('a->c')!
    // The two sides clear b equally, and a tie goes to the right.
    expect(bend.cx).toBeGreaterThan(a.x)
    const geometry = edgeGeometry(a, c, bend)
    expect(geometry.d).toContain(' Q ')
    const points = pathPoints(geometry.d)
    // The curve leaves a's circle and reaches c's circle, so the arrowhead lands on the circle.
    const last = points[points.length - 1]
    expect(Math.hypot(points[0][0] - a.x, points[0][1] - a.y)).toBeCloseTo(GRAPH_VERTEX_SIZE / 2, 0)
    expect(Math.hypot(last[0] - c.x, last[1] - c.y)).toBeCloseTo(GRAPH_VERTEX_SIZE / 2, 0)
    expect(Math.min(...points.map(([x, y]) => Math.hypot(x - b.x, y - b.y)))).toBeGreaterThanOrEqual(20)
  })

  it('a weight on a bent edge sits on its curve, clear of the vertices and the other pills', () => {
    // graph = {0: [(1, 5), (2, 7)], 1: [(2, 3)]}: the arrow 0 -> 2 is weighted 7, and it passes through vertex 1.
    const heap = new Map<number, HeapObj>([
      [1, { t: 'dict', entries: [[int(0), ref(2)], [int(1), ref(3)]] }],
      [2, { t: 'list', items: [pair(1, 5), pair(2, 7)] }],
      [3, { t: 'list', items: [pair(2, 3)] }],
    ])
    const layout = graphLayoutOf('dict', [shapeOf(heap, [1])])
    expect([...layout.bends.keys()]).toEqual(['0->2'])
    const pill = weightPillOf(layout, '0', '2', '7')!
    expect(pill).not.toBeNull()
    // The pill's centre is on the curve.
    const centre = { x: pill.x + pill.width / 2, y: pill.y + TAG_HEIGHT / 2 }
    const geometry = edgeGeometry(placeOf(layout, '0'), placeOf(layout, '2'), layout.bends.get('0->2'))
    expect(Math.min(...pathPoints(geometry.d).map(([x, y]) => Math.hypot(x - centre.x, y - centre.y)))).toBeLessThan(1.5)
    // The pill does not cover a vertex.
    for (const p of layout.places) {
      const r = GRAPH_VERTEX_SIZE / 2
      const overlaps =
        pill.x < p.x + r && p.x - r < pill.x + pill.width && pill.y < p.y + r && p.y - r < pill.y + TAG_HEIGHT
      expect(overlaps, `pill over vertex ${p.id}`).toBe(false)
    }
    expect(pill.width).toBe(tagWidth('7'))
  })
})
