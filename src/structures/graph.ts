// Graph candidates (DESIGN.md section 6; D16, D20, D68, D73; tickets 44 and 52). Pure: a rule over one Structure's whole
// lifetime (D25) that says whether a graph View is offered, at which tier, and as which kind of graph (graphLayout.ts
// draws it). The Views, Candidates and tiers are decided in detect.ts and analysis.ts; this file only reads the shapes.
//
// The rule is checked at every Step where a member of the Structure is present (a Step where it is empty passes).
// Three shapes, tried in this order. A shape that holds with no link evidence is still a graph shape: a `# viz:` comment
// can force that View (magic.ts), but it is not offered as a Candidate (tier null).
// 1. Adjacency dict. Every root is a dict, and every member is a container. Every value of a root is a list, set or deque
//    of neighbours, or a dict whose keys are neighbours. A neighbour is an int or str (not bool), or a tuple whose first
//    item is one (a weighted edge (v, w)). Link evidence: at some Step a neighbour equals a key of the dict.
//    Tier: `name` when a Label is one of GRAPH_NAMES, else `fallback`.
// 2. Adjacency list. Every root is a list, and every member is a container. Every item of a root is a list, set or deque
//    whose items are ints (or tuples whose first item is an int), each a valid index of the outer list at that Step.
//    Link evidence: some inner container is non-empty at some Step. Tier: `name` only (D73). Never `fallback`: a DP
//    table or a grid of 0 and 1 is a list of lists of in-range ints too, and it is not a graph.
// 3. Node graph, at tier `runtime`. Every member is an instance, or a container that an instance member refers to (D28).
//    Then either
//    (a) by name: some node holds a non-empty list, set or deque of instances in an attribute named in NEIGHBOUR_ATTRS
//        (LeetCode 133's `neighbors`); every instance member is such a node, or a node still being built (no reference
//        attributes yet) whose class is one of those classes; or
//    (b) by structure: some node refers to an instance of its own class (any attribute, or an item of a container it
//        holds), and the tree shape fails at some Step because of a shared child, a node with two parents, or a cycle
//        (treeShape is null for every tree kind). A linked list is excluded: a Structure that is a linked list at every
//        Step is never a graph, so a cyclic linked list stays a linked list.
// The Trace-wide facts the rules read come from the analysis (linkClasses, trees), handed in through each Shape.
import type { HeapObj, Value } from '../trace/types'
import type { Shape, Tier } from './detect'
import { objectRefs } from './grouping'
import { holdsAsLinkedList } from './linkedList'
import { PARENT, treeShape } from './tree'

// The variable names a graph is conventionally held in: an adjacency structure bound to one of these gets `name` tier.
export const GRAPH_NAMES: readonly string[] = ['graph', 'adj', 'adj_list', 'adjacency', 'g', 'neighbors', 'neighbours', 'edges']
// The attribute names a node uses for its neighbours in (a) above.
const NEIGHBOUR_ATTRS: readonly string[] = ['neighbors', 'neighbours', 'adj', 'adjacent', 'edges']
const TREE_KINDS = ['binary', 'nary', 'trie'] as const

// A Structure over its lifetime: its Shape at every Step where a member is present, and the Label names that point into it.
// The analysis hands this in (lifetimeOf, analysis.ts).
export interface GraphLifetime {
  readonly shapes: readonly Shape[]
  readonly labels: ReadonlySet<string>
}

type Instance = Extract<HeapObj, { t: 'instance' }>

// The items of a list, set or deque, or null for any other kind of Heap object.
function itemsOf(obj: HeapObj | null): Value[] | null {
  return obj !== null && obj.t !== 'dict' && obj.t !== 'instance' ? obj.items : null
}

function targetOf(value: Value, heap: ReadonlyMap<number, HeapObj>): HeapObj | null {
  return value.k === 'ref' ? heap.get(value.id) ?? null : null
}

// A neighbour or key as comparable text: an int or str. Bool, float and everything else are not one.
function primKey(value: Value): string | null {
  if (value.k !== 'prim') return null
  if (typeof value.v === 'number') return `n:${value.v}`
  if (typeof value.v === 'string') return `s:${value.v}`
  return null
}

// The neighbour a value stands for: an int or str, or a tuple whose first item is one.
function neighbourKey(value: Value): string | null {
  if (value.k === 'tuple') return value.items.length > 0 ? primKey(value.items[0]!) : null
  return primKey(value)
}

// The int a neighbour index stands for (an int, or a tuple whose first item is an int), or null.
function neighbourIndex(value: Value): number | null {
  const first = value.k === 'tuple' ? value.items[0] : value
  if (first === undefined || first.k !== 'prim' || typeof first.v !== 'number' || !Number.isInteger(first.v)) return null
  return first.v
}

// One Step of an adjacency dict: null when the Step breaks the shape, else whether some neighbour is a key.
function dictStepLinks(shape: Shape): boolean | null {
  const heap = shape.ctx.heap
  let links = false
  for (const root of shape.roots) {
    if (root.t !== 'dict') return null
    const keys = new Set<string>()
    for (const [key] of root.entries) {
      const text = primKey(key)
      if (text !== null) keys.add(text)
    }
    for (const [, value] of root.entries) {
      const target = targetOf(value, heap)
      if (target === null || target.t === 'instance') return null
      const neighbours: Value[] = target.t === 'dict' ? target.entries.map(([key]) => key) : itemsOf(target)!
      for (const item of neighbours) {
        const text = neighbourKey(item)
        if (text === null) return null
        if (keys.has(text)) links = true
      }
    }
  }
  return links
}

// Whether the adjacency dict shape holds at every Step, and whether it has link evidence.
interface Adjacency {
  readonly holds: boolean
  readonly links: boolean
}

function adjacencyDict(shapes: readonly Shape[]): Adjacency {
  let links = false
  for (const shape of shapes) {
    if (shape.members.some((obj) => obj.t === 'instance')) return { holds: false, links: false }
    const step = dictStepLinks(shape)
    if (step === null) return { holds: false, links: false }
    links ||= step
  }
  return { holds: true, links }
}

// One Step of an adjacency list: null when the Step breaks the shape, else whether some inner container is non-empty.
function listStepLinks(shape: Shape): boolean | null {
  const heap = shape.ctx.heap
  let links = false
  for (const root of shape.roots) {
    const outer = itemsOf(root)
    if (outer === null) return null
    for (const item of outer) {
      const inner = itemsOf(targetOf(item, heap))
      if (inner === null) return null
      if (inner.length > 0) links = true
      for (const value of inner) {
        const index = neighbourIndex(value)
        if (index === null || index < 0 || index >= outer.length) return null
      }
    }
  }
  return links
}

function adjacencyList(shapes: readonly Shape[]): Adjacency {
  let links = false
  for (const shape of shapes) {
    if (shape.members.some((obj) => obj.t === 'instance')) return { holds: false, links: false }
    const step = listStepLinks(shape)
    if (step === null) return { holds: false, links: false }
    links ||= step
  }
  return { holds: true, links }
}

// The id of a node's named neighbour attribute, when it holds a list, set or deque of instances (empty counts), else null.
function namedNeighbours(obj: Instance, heap: ReadonlyMap<number, HeapObj>): number[] | null {
  for (const name of NEIGHBOUR_ATTRS) {
    const value = obj.attrs[name]
    if (value === undefined) continue
    const items = itemsOf(targetOf(value, heap))
    if (items === null) continue
    const ids: number[] = []
    for (const item of items) {
      if (item.k !== 'ref') return null
      if (heap.get(item.id)?.t !== 'instance') return null
      ids.push(item.id)
    }
    return ids
  }
  return null
}

// Whether an instance refers to nothing yet (a node its constructor is still building).
function holdsNoReference(obj: Instance): boolean {
  return Object.values(obj.attrs).every((value) => value.k !== 'ref')
}

// The instance members an instance refers to: through its attributes, or through a container it holds (one level).
// Its PARENT attribute does not count, since a child refers to its parent (ticket 16).
export function instanceRefsOf(obj: Instance, heap: ReadonlyMap<number, HeapObj>): number[] {
  const out: number[] = []
  const visit = (value: Value, depth: number): void => {
    if (value.k === 'tuple' || value.k === 'frozenset') {
      for (const item of value.items) visit(item, depth)
      return
    }
    if (value.k !== 'ref') return
    const target = heap.get(value.id)
    if (target === undefined) return
    if (target.t === 'instance') out.push(value.id)
    else if (depth === 0) {
      if (target.t === 'dict') {
        for (const [key, item] of target.entries) {
          visit(key, 1)
          visit(item, 1)
        }
      } else for (const item of target.items) visit(item, 1)
    }
  }
  for (const [name, value] of Object.entries(obj.attrs)) if (name !== PARENT) visit(value, 0)
  return out
}

// Whether the edges make a cycle, depth first.
function hasCycle(edges: ReadonlyMap<number, readonly number[]>): boolean {
  const state = new Map<number, 'open' | 'done'>()
  const visit = (id: number): boolean => {
    state.set(id, 'open')
    for (const to of edges.get(id) ?? []) {
      if (!edges.has(to)) continue
      const seen = state.get(to)
      if (seen === 'open') return true
      if (seen === undefined && visit(to)) return true
    }
    state.set(id, 'done')
    return false
  }
  for (const id of edges.keys()) if (!state.has(id) && visit(id)) return true
  return false
}

// Every container member is, or was, referred to by an instance member (D28: a container is owned by the node that holds
// it). Ownership is over the lifetime: a node that drops its list (`neighbors = []` replaced by a new list) leaves the
// old list in the Heap, and it still belongs to the node's Structure.
function containersOwned(shapes: readonly Shape[]): boolean {
  const referred = new Set<number>()
  for (const shape of shapes) {
    for (const id of shape.ids) {
      const obj = shape.ctx.heap.get(id)
      if (obj?.t === 'instance') for (const to of objectRefs(obj)) referred.add(to)
    }
  }
  return shapes.every((shape) => shape.ids.every((id) => shape.ctx.heap.get(id)?.t === 'instance' || referred.has(id)))
}

// One Step of (b): whether some node links to an instance of its own class, and whether the tree shape fails because of
// a shared child or a cycle while no tree kind holds it.
function structureAt(shape: Shape): { ownLinks: boolean; broken: boolean } {
  const heap = shape.ctx.heap
  const edges = new Map<number, number[]>()
  let ownLinks = false
  for (const id of shape.ids) {
    const obj = heap.get(id)
    if (obj?.t !== 'instance') continue
    const to = instanceRefsOf(obj, heap)
    edges.set(id, to)
    if (to.some((target) => heap.get(target)?.t === 'instance' && (heap.get(target) as Instance).cls === obj.cls)) ownLinks = true
  }
  const incoming = new Map<number, number>()
  for (const targets of edges.values()) for (const to of targets) incoming.set(to, (incoming.get(to) ?? 0) + 1)
  const shared = [...incoming.values()].some((count) => count >= 2)
  const broken = (shared || hasCycle(edges)) && TREE_KINDS.every((kind) => treeShape(shape.ids, shape.ctx, kind) === null)
  return { ownLinks, broken }
}

function nodeGraph(shapes: readonly Shape[]): boolean {
  if (!containersOwned(shapes)) return false

  // (a) by name: the classes whose instances hold neighbours by a neighbour attribute, at some Step.
  const neighbourClasses = new Set<string>()
  let named = false
  for (const shape of shapes) {
    for (const obj of shape.members) {
      if (obj.t !== 'instance') continue
      const ids = namedNeighbours(obj, shape.ctx.heap)
      if (ids !== null && ids.length > 0) {
        named = true
        neighbourClasses.add(obj.cls)
      }
    }
  }
  const byName =
    named &&
    shapes.every((shape) =>
      shape.members.every((obj) => {
        if (obj.t !== 'instance') return true
        if (namedNeighbours(obj, shape.ctx.heap) !== null) return true
        return holdsNoReference(obj) && neighbourClasses.has(obj.cls)
      }),
    )

  // (b) by structure: a link to an instance of the node's own class, and a broken tree shape, at some Step.
  let ownLinks = false
  let broken = false
  for (const shape of shapes) {
    const step = structureAt(shape)
    ownLinks ||= step.ownLinks
    broken ||= step.broken
  }
  return byName || (ownLinks && broken)
}

// The kind of graph a shape is, which graphLayout.ts draws: the keys and neighbours of an adjacency dict or list, or the
// instances of a node graph.
export type GraphKind = 'dict' | 'list' | 'node'

// A graph shape over a Structure's lifetime: its kind, and the tier it is offered at (null when the shape holds but there is
// no link evidence, so only a `# viz:` comment can force it).
export interface GraphRule {
  readonly kind: GraphKind
  readonly tier: Tier | null
}

// The graph rule of one Structure over its lifetime, or null when no graph shape holds at every Step. A Structure that is a
// linked list at every Step is never a graph (the linked list View keeps it).
export function graphRuleOf(life: GraphLifetime): GraphRule | null {
  const { shapes, labels } = life
  if (shapes.length === 0) return null
  if (shapes.every((shape) => holdsAsLinkedList(shape.members, shape.ctx))) return null
  const named = [...labels].some((label) => GRAPH_NAMES.includes(label))
  const dict = adjacencyDict(shapes)
  if (dict.holds) return { kind: 'dict', tier: dict.links ? (named ? 'name' : 'fallback') : null }
  const list = adjacencyList(shapes)
  if (list.holds) return { kind: 'list', tier: list.links && named ? 'name' : null }
  if (nodeGraph(shapes)) return { kind: 'node', tier: 'runtime' }
  return null
}

// The graph candidate of one Structure over its lifetime: `{ tier }` when a graph would be offered at that tier, else null.
export function graphCandidateOf(life: GraphLifetime): { tier: Tier } | null {
  const tier = graphRuleOf(life)?.tier ?? null
  return tier === null ? null : { tier }
}
