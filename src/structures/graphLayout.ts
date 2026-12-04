// The graph View's layout and per-Step drawing (DESIGN.md sections 6 and 7; ticket 52; D16, D73). Pure.
//
// A graph is laid out once over its whole lifetime (D16, the same positions at every Step): its vertices, in order of first
// appearance, sit on one circle, the first at the top and the rest clockwise (circleLayout), or, for an acyclic directed graph,
// in layers from the top down (layeredLayout, ticket 69). At one Step, graphStepOf reads
// the vertices present and their arrows from the Heap, and graphEdgesOf merges a pair of opposite arrows into one mutual edge.
// Vertices are keyed by their text for an adjacency dict or list (`3`, `'a'`, `0`), and by Heap id for a node graph.
import type { HeapObj, Value } from '../trace/types'
import type { Shape } from './detect'
import { instanceRefsOf, type GraphKind } from './graph'
import { inlineText } from './inline'
import { NO_SIZE, type Size } from './layout'
import { NO_ROOM, stackHeight, TAG_GAP, TAG_HEIGHT, tagWidth, type Box, type LabelRoom } from './tags'

// A vertex is a circle of this diameter; the arrows run from its edge to the next vertex's edge.
export const GRAPH_VERTEX_SIZE = 40
// Room round the outermost vertices. A self-loop points toward the centre, inside the circle, so it needs no room (ticket 68).
export const GRAPH_PAD = 32
// The circle is at least this big, and its neighbours on it are at least GRAPH_SPACING apart.
const GRAPH_MIN_RADIUS = 80
const GRAPH_SPACING = 64
// A layered graph's rows are this far apart, top to bottom (ticket 69).
const LAYER_GAP = 72
// An arrow whose straight line comes within BEND_CLEAR px of another vertex's centre is bent (ticket 69). A bent arrow's
// control point is BEND_OFFSET px to one side of the midpoint, and its curve is sampled BEND_SAMPLES times to check it.
const BEND_CLEAR = 22
const BEND_OFFSET = 48
const BEND_SAMPLES = 32

export interface GraphPlace {
  readonly id: string
  // The centre of the vertex, in the pixel space of the Card.
  readonly x: number
  readonly y: number
  // The side of the vertex its tags sit on: away from the circle's centre (ticket 60).
  readonly side: TagSide
}

export type TagSide = 'above' | 'below' | 'left' | 'right'

export interface GraphLayout {
  readonly places: readonly GraphPlace[]
  // The bounding box of the vertices, with their circles and the padding.
  readonly size: Size
  // The room the tags take at every vertex over the Trace (ticket 60).
  readonly tags: LabelRoom
  // The pairs of vertices joined by a weighted edge at some Step, in order of first appearance (ticket 67).
  readonly pairs: readonly WeightedPair[]
  // How far each vertex's self-loop reaches out from its circle, in px, for every vertex that has one at some Step (ticket 68).
  readonly loops: ReadonlyMap<string, number>
  // The edges drawn as a curve instead of a straight line, keyed by edge id (`from->to`): the curve's control point (ticket 69).
  readonly bends: ReadonlyMap<string, Bend>
}

// The control point of a quadratic curve that replaces a straight edge, in the Card's pixels (ticket 69).
export interface Bend {
  readonly cx: number
  readonly cy: number
}

const NO_BENDS: ReadonlyMap<string, Bend> = new Map()

// A pair of vertices with a weight at some Step. `from` is the end lower in the layout; `width` is the widest weight pill the
// pair takes at any Step.
export interface WeightedPair {
  readonly from: string
  readonly to: string
  readonly width: number
}

const NO_LOOPS: ReadonlyMap<string, number> = new Map()

// The kind of graph a Structure is, and its layout over the lifetime (the analysis keeps it per Structure).
export interface GraphPlan {
  readonly kind: GraphKind
  readonly layout: GraphLayout
}

// Two decimal places: the layout is the same on every platform, and it does not carry float noise such as cos(pi/2).
function round(value: number): number {
  return Math.round(value * 100) / 100 || 0 // `|| 0` turns -0 into 0
}

// The vertices `ids` on one circle, in the order given: the first at the top, the rest clockwise. One vertex sits at the
// centre. The radius is max(80, n * 64 / 2π), so neighbours are at least 64 px apart (D16). The padding grows to hold a
// stack of `tags` tags outside the circle (ticket 60, D83): a vertex's tags sit on the side away from the circle's centre,
// so they stay off its edges, which are chords inside it.
export function circleLayout(ids: readonly string[], tags: LabelRoom = NO_ROOM): GraphLayout {
  const padY = Math.max(GRAPH_PAD, stackHeight(tags.count) + 8)
  const padX = Math.max(GRAPH_PAD, tags.width + 8)
  const n = ids.length
  if (n === 0) return { places: [], size: NO_SIZE, tags, pairs: [], loops: NO_LOOPS, bends: NO_BENDS }
  const radius = n === 1 ? 0 : Math.max(GRAPH_MIN_RADIUS, (n * GRAPH_SPACING) / (2 * Math.PI))
  const raw = ids.map((id, i) => {
    if (n === 1) return { id, x: 0, y: 0, side: 'above' as TagSide }
    const angle = -Math.PI / 2 + (2 * Math.PI * i) / n
    const x = round(radius * Math.cos(angle))
    const y = round(radius * Math.sin(angle))
    const side: TagSide = Math.abs(x) > Math.abs(y) + 1 ? (x > 0 ? 'right' : 'left') : y > 0 ? 'below' : 'above'
    return { id, x, y, side }
  })
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  for (const p of raw) {
    minX = Math.min(minX, p.x)
    maxX = Math.max(maxX, p.x)
    minY = Math.min(minY, p.y)
    maxY = Math.max(maxY, p.y)
  }
  const places = raw.map((p) => ({
    id: p.id,
    x: round(p.x - minX + padX + GRAPH_VERTEX_SIZE / 2),
    y: round(p.y - minY + padY + GRAPH_VERTEX_SIZE / 2),
    side: p.side,
  }))
  const size = {
    width: round(maxX - minX + GRAPH_VERTEX_SIZE + 2 * padX),
    height: round(maxY - minY + GRAPH_VERTEX_SIZE + 2 * padY),
  }
  return { places, size, tags, pairs: [], loops: NO_LOOPS, bends: NO_BENDS }
}

// The layered layout of a graph with arrows and no cycle (ticket 69). A vertex's layer is its longest path from a source (a
// vertex with no incoming arrow; an isolated vertex is in layer 0). Each layer is a row, top to bottom, 72 px apart. A row starts
// in the order of `ids` (first appearance), then one barycentre pass down (by the mean index of the parents in the row above)
// and one up (by the children in the row below). Every row is centred on the widest one. An arrow whose straight line comes
// within 22 px of another vertex's centre is bent into a curve (layoutBends). Returns null when `arrows` hold a cycle; a mutual
// pair is a cycle of two, so it is null too. `arrows` run between vertices of `ids`.
export function layeredLayout(
  ids: readonly string[],
  arrows: readonly (readonly [string, string])[],
  tags: LabelRoom = NO_ROOM,
): GraphLayout | null {
  if (ids.length === 0) return null
  const parents = new Map(ids.map((id) => [id, [] as string[]] as const))
  const children = new Map(ids.map((id) => [id, [] as string[]] as const))
  for (const [from, to] of arrows) {
    children.get(from)!.push(to)
    parents.get(to)!.push(from)
  }
  // Kahn's order: a vertex is reached after all its parents, so its layer is one more than its highest parent's.
  const layer = new Map<string, number>(ids.map((id) => [id, 0] as const))
  const waiting = new Map(ids.map((id) => [id, parents.get(id)!.length] as const))
  const reached = ids.filter((id) => waiting.get(id) === 0)
  for (let i = 0; i < reached.length; i++) {
    const v = reached[i]
    for (const c of children.get(v)!) {
      layer.set(c, Math.max(layer.get(c)!, layer.get(v)! + 1))
      waiting.set(c, waiting.get(c)! - 1)
      if (waiting.get(c) === 0) reached.push(c)
    }
  }
  if (reached.length < ids.length) return null
  const count = Math.max(...layer.values()) + 1
  const rows: string[][] = Array.from({ length: count }, () => [])
  for (const id of ids) rows[layer.get(id)!].push(id)
  for (let k = 1; k < count; k++) rows[k] = barycentreOrder(rows[k], parents, rows[k - 1])
  for (let k = count - 2; k >= 0; k--) rows[k] = barycentreOrder(rows[k], children, rows[k + 1])
  // Neighbours sit 64 px apart, or further when a vertex's tags (on its right) need room to reach no further than the next one.
  const r = GRAPH_VERTEX_SIZE / 2
  const spacing = Math.max(GRAPH_SPACING, GRAPH_VERTEX_SIZE + 4 + tags.width + 16)
  const span = (Math.max(...rows.map((row) => row.length)) - 1) * spacing
  // A tag stack centred on a vertex must fit above and below the top and bottom rows.
  const padY = Math.max(GRAPH_PAD, stackHeight(tags.count) / 2 + 8 - r)
  const at = new Map<string, { x: number; y: number }>()
  rows.forEach((row, k) => {
    const left = GRAPH_PAD + r + (span - (row.length - 1) * spacing) / 2
    row.forEach((id, j) => at.set(id, { x: round(left + j * spacing), y: round(padY + r + k * LAYER_GAP) }))
  })
  const places: GraphPlace[] = ids.map((id) => ({ id, ...at.get(id)!, side: 'right' as const }))
  // The last vertex's tags need room on the right of the widest row (ticket 60).
  const rightRoom = tags.count > 0 ? tags.width + 8 : 0
  const size = {
    width: round(2 * GRAPH_PAD + 2 * r + span + rightRoom),
    height: round(2 * padY + 2 * r + (count - 1) * LAYER_GAP),
  }
  const bends = layoutBends(places, arrows)
  return { places, size, tags, pairs: [], loops: NO_LOOPS, bends }
}

// A row in barycentre order: each vertex is keyed by the mean index of its neighbours in `reference` (the row above, or below),
// and a vertex with none there keeps its index in its own row. The sort is stable, so ties keep the row's order.
function barycentreOrder(
  row: readonly string[],
  neighbours: ReadonlyMap<string, readonly string[]>,
  reference: readonly string[],
): string[] {
  const at = new Map(reference.map((id, i) => [id, i] as const))
  const keyed = row.map((id, i) => {
    const seats = neighbours.get(id)!.flatMap((n) => (at.has(n) ? [at.get(n)!] : []))
    const key = seats.length === 0 ? i : seats.reduce((sum, seat) => sum + seat, 0) / seats.length
    return { id, key, i }
  })
  return keyed.sort((a, b) => a.key - b.key || a.i - b.i).map((k) => k.id)
}

// The arrows of a layered graph that bend (ticket 69), keyed by `from->to`: an arrow whose straight line passes within 22 px of
// another vertex's centre. Its control point is 48 px to one side of the midpoint, on the side where the curve keeps further
// from the other vertices (the sides are tried right first, and a tie keeps the right side).
function layoutBends(places: readonly GraphPlace[], arrows: readonly (readonly [string, string])[]): ReadonlyMap<string, Bend> {
  const at = new Map(places.map((p) => [p.id, p] as const))
  const bends = new Map<string, Bend>()
  for (const [from, to] of arrows) {
    const a = at.get(from)!
    const b = at.get(to)!
    const chord: Chord = [a.x, a.y, b.x, b.y]
    const others = places.filter((p) => p.id !== from && p.id !== to)
    if (!others.some((p) => distanceToChord([p.x, p.y], chord) < BEND_CLEAR)) continue
    const mid = { cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 }
    const options = [BEND_OFFSET, -BEND_OFFSET].map((dx) => {
      const control = { cx: round(mid.cx + dx), cy: round(mid.cy) }
      return { control, room: clearanceOf(a, control, b, others) }
    })
    bends.set(`${from}->${to}`, options[0].room >= options[1].room ? options[0].control : options[1].control)
  }
  return bends
}

// The least distance from any of `others` to the curve from `a` through `control` to `b`, sampled along its length.
function clearanceOf(a: Pick<GraphPlace, 'x' | 'y'>, control: Bend, b: Pick<GraphPlace, 'x' | 'y'>, others: readonly GraphPlace[]): number {
  let least = Infinity
  for (let i = 0; i <= BEND_SAMPLES; i++) {
    const [px, py] = curveAt([a.x, a.y], control, [b.x, b.y], i / BEND_SAMPLES)
    for (const p of others) least = Math.min(least, Math.hypot(px - p.x, py - p.y))
  }
  return least
}

type Point = readonly [number, number]

// The point at fraction `t` of the quadratic curve from `a` through `control` to `b` (t = 0 at a, 1 at b).
function curveAt(a: Point, control: Bend, b: Point, t: number): [number, number] {
  const m = 1 - t
  return [
    m * m * a[0] + 2 * m * t * control.cx + t * t * b[0],
    m * m * a[1] + 2 * m * t * control.cy + t * t * b[1],
  ]
}

// The point `r` px from a vertex's centre, on the line toward `toward`: where a bent edge leaves or reaches the vertex's circle.
function towardOnCircle(p: Pick<GraphPlace, 'x' | 'y'>, toward: Bend, r: number): Point {
  const dx = toward.cx - p.x
  const dy = toward.cy - p.y
  const length = Math.hypot(dx, dy)
  return [p.x + (dx / length) * r, p.y + (dy / length) * r]
}

// The two ends of a bent edge drawn from `from` to `to`: where its curve leaves `from`'s circle and reaches `to`'s.
function bentEnds(from: Pick<GraphPlace, 'x' | 'y'>, to: Pick<GraphPlace, 'x' | 'y'>, bend: Bend): [Point, Point] {
  const r = GRAPH_VERTEX_SIZE / 2
  return [towardOnCircle(from, bend, r), towardOnCircle(to, bend, r)]
}

// One Step of a graph: the vertices present (in order), and the arrows between them (one per ordered pair).
export interface GraphStep {
  readonly vertices: readonly string[]
  readonly arrows: readonly GraphArrow[]
}

export interface GraphArrow {
  readonly from: string
  readonly to: string
  // The weight of a `(v, w)` neighbour, or of an inner dict's value, as text; null when there is none.
  readonly weight: string | null
}

// The neighbours a container holds, as (text, weight) pairs: a dict's keys (weighted by their values), or a list, set or
// deque's items (a `(v, w)` tuple is weighted by its second item). Anything else holds no neighbours.
function neighboursOf(value: Value, heap: ReadonlyMap<number, HeapObj>): { text: string; weight: string | null }[] {
  if (value.k !== 'ref') return []
  const target = heap.get(value.id)
  if (target === undefined || target.t === 'instance') return []
  if (target.t === 'dict') {
    return target.entries.map(([key, weight]) => ({ text: inlineText(key, heap, 1), weight: inlineText(weight, heap, 1) }))
  }
  return target.items.map((item) => {
    if (item.k === 'tuple') {
      const [first, second] = item.items
      return { text: first === undefined ? '' : inlineText(first, heap, 1), weight: second === undefined ? null : inlineText(second, heap, 1) }
    }
    return { text: inlineText(item, heap, 1), weight: null }
  })
}

// The vertices present at one Step and their arrows. `roots` are the Structure's entry points at this Step (the adjacency
// dict or list), and `present` are the Heap ids of its members present (the nodes of a node graph).
export function graphStepOf(
  kind: GraphKind,
  roots: readonly HeapObj[],
  present: readonly number[],
  heap: ReadonlyMap<number, HeapObj>,
): GraphStep {
  const vertices: string[] = []
  const seen = new Set<string>()
  const vertex = (id: string) => {
    if (!seen.has(id)) {
      seen.add(id)
      vertices.push(id)
    }
  }
  const arrows = new Map<string, GraphArrow>()
  const arrow = (from: string, to: string, weight: string | null) => {
    const key = `${from}\u0000${to}`
    if (!arrows.has(key)) arrows.set(key, { from, to, weight })
  }
  if (kind === 'node') {
    const nodes = present.filter((id) => heap.get(id)?.t === 'instance')
    const ids = new Set(nodes)
    for (const id of nodes) vertex(String(id))
    for (const id of nodes) {
      for (const to of instanceRefsOf(heap.get(id) as Extract<HeapObj, { t: 'instance' }>, heap)) {
        if (ids.has(to)) arrow(String(id), String(to), null)
      }
    }
  } else if (kind === 'dict') {
    // A key comes first, then its neighbours, in the order the Trace holds them.
    for (const root of roots) {
      if (root.t !== 'dict') continue
      for (const [key, value] of root.entries) {
        const from = inlineText(key, heap, 1)
        vertex(from)
        for (const { text, weight } of neighboursOf(value, heap)) {
          vertex(text)
          arrow(from, text, weight)
        }
      }
    }
  } else {
    // The indices of the outer list, in order: each one that is below its length is a vertex.
    for (const root of roots) if (root.t === 'list') root.items.forEach((_, i) => vertex(String(i)))
    for (const root of roots) {
      if (root.t !== 'list') continue
      root.items.forEach((item, i) => {
        for (const { text, weight } of neighboursOf(item, heap)) arrow(String(i), text, weight)
      })
    }
  }
  return { vertices, arrows: [...arrows.values()] }
}

// The layout of a graph over its whole lifetime (D16): its vertices in order of first appearance, on one circle, and the size
// of each self-loop (ticket 68). `shapes` are the Structure's shapes at every Step (analysis, lifetimeOf); `tags` is the room
// its tags need (rooms.ts).
export function graphLayoutOf(kind: GraphKind, shapes: readonly Shape[], tags: LabelRoom = NO_ROOM): GraphLayout {
  const steps = shapes.map((shape) => graphStepOf(kind, shape.roots, shape.ids, shape.ctx.heap))
  const seen = new Set<string>()
  const ids: string[] = []
  const loopIds = new Set<string>()
  const chords = new Map<string, [string, string]>()
  for (const step of steps) {
    for (const id of step.vertices) {
      if (!seen.has(id)) {
        seen.add(id)
        ids.push(id)
      }
    }
    for (const arrow of step.arrows) {
      if (arrow.from === arrow.to) loopIds.add(arrow.from)
      else chords.set(`${arrow.from}\u0000${arrow.to}`, [arrow.from, arrow.to])
    }
  }
  // A graph with arrows, no self-loop and no cycle (a mutual pair is one) is laid out in layers (ticket 69); any other on a circle.
  const arrows = [...chords.values()].filter(([a, b]) => seen.has(a) && seen.has(b))
  const layered = loopIds.size === 0 && arrows.length > 0 ? layeredLayout(ids, arrows, tags) : null
  const layout = layered ?? circleLayout(ids, tags)
  // Every weighted pair over the lifetime (ticket 67), sized for its widest weight text, so its pill never moves.
  const order = new Map(layout.places.map((p, i) => [p.id, i] as const))
  const pairs = new Map<string, WeightedPair>()
  for (const step of steps) {
    for (const edge of graphEdgesOf(step, order)) {
      if (edge.weight === null) continue
      const [from, to] = orderedPair(order, edge.from, edge.to)
      const width = tagWidth(edge.weight)
      const known = pairs.get(pairKey(from, to))
      if (known === undefined || width > known.width) pairs.set(pairKey(from, to), { from, to, width })
    }
  }
  const loops = loopSizesOf(layout.places, [...loopIds], [...chords.values()])
  return { ...layout, pairs: [...pairs.values()], loops }
}

// The two ends of a pair, the one lower in the layout first (the order a mutual edge is named in, graphEdgesOf).
function orderedPair(order: ReadonlyMap<string, number>, a: string, b: string): [string, string] {
  return (order.get(a) ?? Infinity) <= (order.get(b) ?? Infinity) ? [a, b] : [b, a]
}

function pairKey(from: string, to: string): string {
  return `${from}\u0000${to}`
}

// An arrow between two vertices of one Step, after mutual pairs are merged. A mutual edge has no arrowheads, one entry, and
// its id is `lo->hi`, with the lower vertex (in layout order) first. Other edges keep their direction, as `from->to`.
export interface GraphEdge {
  readonly id: string
  readonly from: string
  readonly to: string
  readonly mutual: boolean
  readonly weight: string | null
}

function joinWeights(a: string | null, b: string | null): string | null {
  const parts = [...new Set([a, b].filter((w): w is string => w !== null))]
  return parts.length === 0 ? null : parts.join(', ')
}

// The edges of one Step. `order` maps each vertex id to its place in the layout.
export function graphEdgesOf(step: GraphStep, order: ReadonlyMap<string, number>): GraphEdge[] {
  const byPair = new Map(step.arrows.map((a) => [`${a.from}\u0000${a.to}`, a] as const))
  const done = new Set<string>()
  const out: GraphEdge[] = []
  for (const a of step.arrows) {
    const key = `${a.from}\u0000${a.to}`
    if (done.has(key)) continue
    done.add(key)
    const back = a.from === a.to ? undefined : byPair.get(`${a.to}\u0000${a.from}`)
    if (back !== undefined) {
      done.add(`${back.from}\u0000${back.to}`)
      const lower = (order.get(a.from) ?? Infinity) <= (order.get(a.to) ?? Infinity)
      const [lo, hi] = lower ? [a.from, a.to] : [a.to, a.from]
      out.push({ id: `${lo}->${hi}`, from: lo, to: hi, mutual: true, weight: joinWeights(a.weight, back.weight) })
    } else {
      out.push({ id: `${a.from}->${a.to}`, from: a.from, to: a.to, mutual: false, weight: a.weight })
    }
  }
  return out
}

// What a Step wrote in a graph (ticket 65): the vertices and edges new since the Step before, and the edges whose weight
// changed. `before` is the graph at the Step before, or null when no member of it was in the Heap then (its first Step), so
// nothing is written there. Edges are named as graphEdgesOf names them. Pure.
export interface GraphWrites {
  readonly vertices: ReadonlySet<string>
  readonly edges: ReadonlySet<string>
}

export function graphWritesOf(before: GraphStep | null, step: GraphStep, edges: readonly GraphEdge[]): GraphWrites {
  const none: GraphWrites = { vertices: new Set(), edges: new Set() }
  if (before === null) return none
  const was = new Set(before.vertices)
  const vertices = new Set(step.vertices.filter((id) => !was.has(id)))
  const prior = new Map(before.arrows.map((a) => [pairKey(a.from, a.to), a.weight] as const))
  const now = new Map(step.arrows.map((a) => [pairKey(a.from, a.to), a.weight] as const))
  const written = new Set<string>()
  for (const edge of edges) {
    // A mutual edge covers both of its arrows; any one of them new, or re-weighted, writes the edge.
    const covered = edge.mutual ? [pairKey(edge.from, edge.to), pairKey(edge.to, edge.from)] : [pairKey(edge.from, edge.to)]
    const changed = covered.some((key) => now.has(key) && (!prior.has(key) || prior.get(key) !== now.get(key)))
    if (changed) written.add(edge.id)
  }
  return { vertices, edges: written }
}

// The drawn path of an edge between two vertex centres: a straight line from one circle's edge to the other's. (lx, ly) is
// where its weight sits. A self-loop is drawn by selfLoopGeometry instead (ticket 68).
// A bent edge (ticket 69) is a quadratic curve from one circle's edge to the other's, through its control point; the arrowhead
// lands on the circle, and the weight sits at the curve's midpoint.
export function edgeGeometry(
  from: Omit<GraphPlace, 'side'>,
  to: Omit<GraphPlace, 'side'>,
  bend?: Bend,
): { d: string; lx: number; ly: number } {
  const r = GRAPH_VERTEX_SIZE / 2
  if (from.id === to.id) throw new Error(`a self-loop is drawn by selfLoopGeometry, not edgeGeometry (vertex ${from.id})`)
  if (bend !== undefined) {
    const [start, end] = bentEnds(from, to, bend)
    const [lx, ly] = curveAt(start, bend, end, 0.5)
    const d = `M ${round(start[0])} ${round(start[1])} Q ${bend.cx} ${bend.cy} ${round(end[0])} ${round(end[1])}`
    return { d, lx: round(lx), ly: round(ly) }
  }
  const dx = to.x - from.x
  const dy = to.y - from.y
  const length = Math.hypot(dx, dy)
  const ux = dx / length
  const uy = dy / length
  const sx = round(from.x + ux * r)
  const sy = round(from.y + uy * r)
  const ex = round(to.x - ux * r)
  const ey = round(to.y - uy * r)
  return { d: `M ${sx} ${sy} L ${ex} ${ey}`, lx: round((sx + ex) / 2), ly: round((sy + ey) / 2) }
}

// Self-loops (ticket 68). A loop leaves its vertex's circle, reaches `size` px out from the circle's edge and comes back to the
// circle, with the arrowhead on the return. It sits on the side of the vertex opposite its tags, which is toward the layout's
// centre, so it stays inside the padded box. A single vertex sits at the centre and its tags are above it, so its loop is below.
// The loop's size is worked out once over the lifetime (loopSizesOf), so it is the same at every Step.
export const SELF_LOOP_SIZE = 18
export const SELF_LOOP_MIN = 10
// The sizes tried in turn, the largest first: the first one that clears the other vertices and lines is used.
const SELF_LOOP_SIZES = [18, 16, 14, 12, 10]
// Where the loop leaves the circle: this far on either side of its axis, in px.
const SELF_LOOP_HALF_CHORD = 9
// How far a loop keeps from another vertex's straight edge, in px.
const SELF_LOOP_CLEAR = 3
const LOOP_SAMPLES = 32

// The unit vector pointing out of a tag's side (the tags' direction), per side.
const OUTWARD: Record<TagSide, readonly [number, number]> = {
  above: [0, -1],
  below: [0, 1],
  left: [-1, 0],
  right: [1, 0],
}

// The point `a` px along the loop's axis (from the vertex centre, away from its tags) and `b` px across it.
function loopPoint(place: Pick<GraphPlace, 'x' | 'y' | 'side'>, a: number, b: number): [number, number] {
  const [ox, oy] = OUTWARD[place.side]
  const ux = -ox
  const uy = -oy
  const vx = -uy
  const vy = ux
  return [place.x + a * ux + b * vx, place.y + a * uy + b * vy]
}

// The four control points of the loop's cubic, from one point where it leaves the circle to the other, in (along, across)
// px. The cubic's midpoint, its far point, is `r + size` px from the centre; the controls reach out so that it is.
function loopControls(size: number): [number, number][] {
  const r = GRAPH_VERTEX_SIZE / 2
  const base = Math.sqrt(r * r - SELF_LOOP_HALF_CHORD * SELF_LOOP_HALF_CHORD)
  const reach = (8 * (r + size) - 2 * base) / 6
  const spread = 2 * size
  return [
    [base, -SELF_LOOP_HALF_CHORD],
    [reach, -spread],
    [reach, spread],
    [base, SELF_LOOP_HALF_CHORD],
  ]
}

// The four control points in the Card's pixels.
function loopCurve(place: Pick<GraphPlace, 'x' | 'y' | 'side'>, size: number): [number, number][] {
  return loopControls(size).map(([a, b]) => loopPoint(place, a, b))
}

// Points along the loop's curve, both ends included.
function loopSamples(place: Pick<GraphPlace, 'x' | 'y' | 'side'>, size: number): [number, number][] {
  const [p0, p1, p2, p3] = loopCurve(place, size)
  return Array.from({ length: LOOP_SAMPLES + 1 }, (_, i) => {
    const t = i / LOOP_SAMPLES
    const m = 1 - t
    const at = (k: 0 | 1) => m * m * m * p0[k] + 3 * m * m * t * p1[k] + 3 * m * t * t * p2[k] + t * t * t * p3[k]
    return [at(0), at(1)]
  })
}

// The drawn path of a self-loop of `size` px, and where its weight sits: at the far point (ticket 68).
export function selfLoopGeometry(
  place: Pick<GraphPlace, 'x' | 'y' | 'side'>,
  size: number,
): { d: string; lx: number; ly: number } {
  const [p0, p1, p2, p3] = loopCurve(place, size)
  const r = GRAPH_VERTEX_SIZE / 2
  const [lx, ly] = loopPoint(place, r + size, 0)
  const at = ([x, y]: readonly [number, number]) => `${round(x)} ${round(y)}`
  return { d: `M ${at(p0)} C ${at(p1)} ${at(p2)} ${at(p3)}`, lx: round(lx), ly: round(ly) }
}

// The box a self-loop's curve covers, in the Card's pixels.
export function selfLoopBox(place: Pick<GraphPlace, 'x' | 'y' | 'side'>, size: number): Box {
  const points = loopSamples(place, size)
  const xs = points.map((p) => p[0])
  const ys = points.map((p) => p[1])
  const minX = Math.min(...xs)
  const minY = Math.min(...ys)
  return {
    x: round(minX),
    y: round(minY),
    width: round(Math.max(...xs) - minX),
    height: round(Math.max(...ys) - minY),
  }
}

// A straight edge as drawn: [x1, y1, x2, y2], from one circle's edge to the other's.
type Chord = readonly [number, number, number, number]

function chordOf(from: Pick<GraphPlace, 'x' | 'y'>, to: Pick<GraphPlace, 'x' | 'y'>): Chord {
  const r = GRAPH_VERTEX_SIZE / 2
  const dx = to.x - from.x
  const dy = to.y - from.y
  const length = Math.hypot(dx, dy)
  const ux = dx / length
  const uy = dy / length
  return [from.x + ux * r, from.y + uy * r, to.x - ux * r, to.y - uy * r]
}

function distanceToChord([px, py]: readonly [number, number], [x1, y1, x2, y2]: Chord): number {
  const dx = x2 - x1
  const dy = y2 - y1
  const lengthSquared = dx * dx + dy * dy
  const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lengthSquared))
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy))
}

function boxesOverlap(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
}

// Whether a loop of `size` px on `place` stays clear of every other vertex's circle (its box, for a plain test) and of every
// straight edge over the lifetime.
function loopClears(place: GraphPlace, size: number, others: readonly GraphPlace[], chords: readonly Chord[]): boolean {
  const r = GRAPH_VERTEX_SIZE / 2
  const box = selfLoopBox(place, size)
  if (others.some((o) => boxesOverlap(box, { x: o.x - r, y: o.y - r, width: 2 * r, height: 2 * r }))) return false
  const points = loopSamples(place, size)
  return chords.every((chord) => points.every((p) => distanceToChord(p, chord) >= SELF_LOOP_CLEAR))
}

// The size of each self-loop over the whole lifetime: the largest of SELF_LOOP_SIZES that clears the other vertices and every
// chord, or SELF_LOOP_MIN when none does (a straight edge running along the loop's axis cannot be avoided by shrinking).
function loopSizesOf(
  places: readonly GraphPlace[],
  loopIds: readonly string[],
  pairs: readonly (readonly [string, string])[],
): ReadonlyMap<string, number> {
  const at = new Map(places.map((p) => [p.id, p] as const))
  const chords = pairs.flatMap(([a, b]) => {
    const from = at.get(a)
    const to = at.get(b)
    return from === undefined || to === undefined ? [] : [chordOf(from, to)]
  })
  const sizes = new Map<string, number>()
  for (const id of loopIds) {
    const place = at.get(id)
    if (place === undefined) continue
    const others = places.filter((p) => p.id !== id)
    sizes.set(id, SELF_LOOP_SIZES.find((size) => loopClears(place, size, others, chords)) ?? SELF_LOOP_MIN)
  }
  return sizes
}

// The boxes of a vertex's tags, top first (ticket 60): a stack on the vertex's side away from the circle's centre, 4 px off
// its circle; beside it, the stack is centred on it.
export function graphTagBoxes(place: Pick<GraphPlace, 'x' | 'y' | 'side'>, labels: readonly string[]): Box[] {
  return stackBoxes(place, labels.map(tagWidth))
}

// The room a vertex keeps for its tags over the whole Trace (ticket 67): `room.count` tags of `room.width`. Every tag the vertex
// draws at any Step fits in these boxes.
export function reservedTagBoxes(place: Pick<GraphPlace, 'x' | 'y' | 'side'>, room: LabelRoom): Box[] {
  return stackBoxes(place, Array.from({ length: room.count }, () => room.width))
}

// A stack of tags of the given widths on a vertex's side (graphTagBoxes).
function stackBoxes(place: Pick<GraphPlace, 'x' | 'y' | 'side'>, widths: readonly number[]): Box[] {
  const r = GRAPH_VERTEX_SIZE / 2
  const height = stackHeight(widths.length)
  const top =
    place.side === 'above' ? place.y - r - 4 - height : place.side === 'below' ? place.y + r + 4 : place.y - height / 2
  return widths.map((width, i) => {
    const x = place.side === 'left' ? place.x - r - 4 - width : place.side === 'right' ? place.x + r + 4 : place.x - width / 2
    return { x, y: top + i * (TAG_HEIGHT + TAG_GAP), width, height: TAG_HEIGHT }
  })
}

// The fractions along an edge, from its lower end, where its weight pill is tried: the midpoint first.
const WEIGHT_STEPS = [0.5, 0.4, 0.6, 0.3, 0.7]

const weightBoxesCache = new WeakMap<GraphLayout, ReadonlyMap<string, Box>>()

// The reserved box of every weight pill, keyed by its pair of vertices (ticket 67). Worked out once over the whole Trace from
// the layout, so a weight never moves while scrubbing. A pill is centred on the midpoint of its edge. If that would overlap a
// pill already placed, a vertex circle (its square) or a vertex's reserved tag boxes, the pill tries 40%, 60%, 30% and 70%
// along the edge from its lower end, and keeps the first clear one; if none is clear it keeps the midpoint. A self-loop's pill
// sits at the loop's apex. Pills are placed in the order of `layout.pairs`.
export function graphWeightBoxes(layout: GraphLayout): ReadonlyMap<string, Box> {
  const cached = weightBoxesCache.get(layout)
  if (cached !== undefined) return cached
  const r = GRAPH_VERTEX_SIZE / 2
  const byId = new Map(layout.places.map((p) => [p.id, p] as const))
  const obstacles: Box[] = []
  for (const p of layout.places) {
    obstacles.push({ x: p.x - r, y: p.y - r, width: 2 * r, height: 2 * r }, ...reservedTagBoxes(p, layout.tags))
  }
  const placed: Box[] = []
  const boxes = new Map<string, Box>()
  for (const pair of layout.pairs) {
    const a = byId.get(pair.from)
    const b = byId.get(pair.to)
    if (a === undefined || b === undefined) continue
    const loop = a.id === b.id ? selfLoopGeometry(a, layout.loops.get(a.id) ?? SELF_LOOP_SIZE) : undefined
    // A bent edge's candidates lie along its drawn curve (ticket 69), so its midpoint is tried first, as on a straight edge.
    const forward = layout.bends.get(`${a.id}->${b.id}`)
    const backward = forward === undefined ? layout.bends.get(`${b.id}->${a.id}`) : undefined
    const bend = forward ?? backward
    const ends = bend === undefined ? undefined : backward === undefined ? bentEnds(a, b, bend) : bentEnds(b, a, bend)
    const centres =
      loop !== undefined
        ? [{ x: loop.lx, y: loop.ly }]
        : WEIGHT_STEPS.map((t) => {
            if (bend !== undefined && ends !== undefined) {
              const [x, y] = curveAt(ends[0], bend, ends[1], t)
              return { x, y }
            }
            return { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) }
          })
    const boxAt = (c: { x: number; y: number }): Box => ({
      x: c.x - pair.width / 2,
      y: c.y - TAG_HEIGHT / 2,
      width: pair.width,
      height: TAG_HEIGHT,
    })
    const blocked = (box: Box) => [...placed, ...obstacles].some((other) => boxesOverlap(box, other))
    const chosen = centres.map(boxAt).find((box) => !blocked(box)) ?? boxAt(centres[0])
    placed.push(chosen)
    boxes.set(pairKey(pair.from, pair.to), chosen)
  }
  weightBoxesCache.set(layout, boxes)
  return boxes
}

// The pill of one edge's weight at one Step: the text's width, centred on the pair's reserved box (ticket 67). Null when the
// pair has no pill, that is when it has no weight at any Step.
export function weightPillOf(layout: GraphLayout, from: string, to: string, text: string): Box | null {
  const [lo, hi] = orderedPair(new Map(layout.places.map((p, i) => [p.id, i] as const)), from, to)
  const reserved = graphWeightBoxes(layout).get(pairKey(lo, hi))
  if (reserved === undefined) return null
  const width = tagWidth(text)
  return { x: reserved.x + (reserved.width - width) / 2, y: reserved.y, width, height: TAG_HEIGHT }
}
