// The graph layout and per-Step edges (DESIGN.md section 6; ticket 52; graphLayout.ts). The positions are worked out once over
// the lifetime (D16), in order of first appearance; a mutual pair is one edge; a weight is the text of a `(v, w)` tuple or an
// inner dict's value. These tests build their Heap by hand, so they do not depend on a golden Trace.
import { describe, expect, it } from 'vitest'
import type { HeapObj, Value } from '../trace/types'
import type { Shape } from './detect'
import {
  circleLayout,
  edgeGeometry,
  graphEdgesOf,
  graphLayoutOf,
  graphStepOf,
  graphTagBoxes,
  GRAPH_PAD,
  GRAPH_VERTEX_SIZE,
  SELF_LOOP_MIN,
  SELF_LOOP_SIZE,
  selfLoopBox,
  selfLoopGeometry,
  type GraphPlace,
  type TagSide,
} from './graphLayout'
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
