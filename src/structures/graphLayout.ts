// The graph View's layout and per-Step drawing (DESIGN.md sections 6 and 7; ticket 52; D16, D73). Pure.
//
// A graph is laid out once over its whole lifetime (D16, the same positions at every Step): its vertices, in order of first
// appearance, sit on one circle, the first at the top and the rest clockwise (circleLayout). At one Step, graphStepOf reads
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
// Room round the outermost vertices (and for self-loops above a vertex).
export const GRAPH_PAD = 32
// The circle is at least this big, and its neighbours on it are at least GRAPH_SPACING apart.
const GRAPH_MIN_RADIUS = 80
const GRAPH_SPACING = 64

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
}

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
  if (n === 0) return { places: [], size: NO_SIZE }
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
  return { places, size }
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

// The layout of a graph over its whole lifetime (D16): its vertices in order of first appearance, on one circle.
// `shapes` are the Structure's shapes at every Step (analysis, lifetimeOf); `tags` is the room its tags need (rooms.ts).
export function graphLayoutOf(kind: GraphKind, shapes: readonly Shape[], tags: LabelRoom = NO_ROOM): GraphLayout {
  const seen = new Set<string>()
  const ids: string[] = []
  for (const shape of shapes) {
    for (const id of graphStepOf(kind, shape.roots, shape.ids, shape.ctx.heap).vertices) {
      if (!seen.has(id)) {
        seen.add(id)
        ids.push(id)
      }
    }
  }
  return circleLayout(ids, tags)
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

// The drawn path of an edge between two vertex centres: a straight line from one circle's edge to the other's, or a loop
// above the vertex for a self-loop. (lx, ly) is where its weight sits.
export function edgeGeometry(from: Omit<GraphPlace, 'side'>, to: Omit<GraphPlace, 'side'>): { d: string; lx: number; ly: number } {
  const r = GRAPH_VERTEX_SIZE / 2
  if (from.id === to.id) {
    const { x, y } = from
    return { d: `M ${x - 8} ${y - r} C ${x - 36} ${y - r - 56} ${x + 36} ${y - r - 56} ${x + 8} ${y - r}`, lx: x, ly: y - r - 40 }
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

// The boxes of a vertex's tags, top first (ticket 60): a stack on the vertex's side away from the circle's centre, 4 px off
// its circle; beside it, the stack is centred on it.
export function graphTagBoxes(place: Pick<GraphPlace, 'x' | 'y' | 'side'>, labels: readonly string[]): Box[] {
  const r = GRAPH_VERTEX_SIZE / 2
  const height = stackHeight(labels.length)
  const top =
    place.side === 'above' ? place.y - r - 4 - height : place.side === 'below' ? place.y + r + 4 : place.y - height / 2
  return labels.map((name, i) => {
    const width = tagWidth(name)
    const x = place.side === 'left' ? place.x - r - 4 - width : place.side === 'right' ? place.x + r + 4 : place.x - width / 2
    return { x, y: top + i * (TAG_HEIGHT + TAG_GAP), width, height: TAG_HEIGHT }
  })
}
