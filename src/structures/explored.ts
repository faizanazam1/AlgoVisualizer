// The edge being explored on a graph (DESIGN.md section 7; ticket 66). Pure: at one Step, the innermost `for` loop of the
// Selected Frame's function whose body holds the current line names the edge the program is walking along, `u -> v`: the
// loop's iterable gives u and its target gives v. The tracer records the loops (StaticHints.forLoops); this is TypeScript.
//
// The header line is not part of the body: at the header the target still holds the previous value. Two kinds of graph are
// read. An adjacency dict or list is walked by `graph[node]`: u is the key the index holds, and v the key the target holds.
// A node graph is walked by `node.neighbors` (or a name in NEIGHBOUR_ITERABLES): u is the node the base names, v the node the
// target names. Index names and targets are read from the Selected Frame; the graph's name resolves as Python does (D77).
import type { Frame, ForLoop, HeapObj, Value } from '../trace/types'
import type { GraphKind } from './graph'
import { inlineText } from './inline'
import type { GraphEdge } from './graphLayout'
import { refIn } from './labels'

// The attributes a node graph's loop walks its neighbours by (ticket 66). A loop over any other attribute explores nothing.
export const NEIGHBOUR_ITERABLES: ReadonlySet<string> = new Set(['neighbors', 'neighbours', 'adj', 'adjacent', 'edges'])

export interface ExploredInput {
  readonly kind: GraphKind
  // The Selected Frame, whose function and current line pick the loop, and whose locals give u and v.
  readonly selected: Frame
  // The `<module>` Frame, whose locals are the globals (D77); undefined when it is not on the stack.
  readonly moduleFrame: Frame | undefined
  readonly loops: readonly ForLoop[]
  readonly heap: ReadonlyMap<number, HeapObj>
  // The Card's root containers: the adjacency dict or list (not used by a node graph).
  readonly roots: readonly number[]
  // The edges drawn at this Step (graphEdgesOf).
  readonly edges: readonly GraphEdge[]
}

// The innermost loop of `func` whose body holds `line`, or null. Loops of one function either nest or are disjoint, so the
// innermost is the containing loop whose header comes last. On one header line (`for a in xs: for b in ys:`), the one that
// ends first; of two that end together, the one listed last, which the tracer lists after its outer loop.
export function innermostLoopAt(loops: readonly ForLoop[], func: string, line: number): ForLoop | null {
  let best: ForLoop | null = null
  for (const loop of loops) {
    if (loop.func !== func || !(loop.line < line && line <= loop.endLine)) continue
    if (best === null || loop.line > best.line || (loop.line === best.line && loop.endLine <= best.endLine)) best = loop
  }
  return best
}

// The vertex ids of u and v for a loop, as the graph View keys them (graphLayout.ts), or null when the loop does not walk a
// graph of this kind or a name does not hold a vertex.
function endsOf(loop: ForLoop, input: ExploredInput): [string, string] | null {
  const { selected, heap, moduleFrame } = input
  const { iter } = loop
  if (input.kind === 'node') {
    if (iter.kind !== 'attr' || !NEIGHBOUR_ITERABLES.has(iter.attr)) return null
    const u = refIn(selected, iter.base, heap, moduleFrame)
    const v = refIn(selected, loop.target, heap)
    return u === null || v === null ? null : [String(u), String(v)]
  }
  if (iter.kind !== 'subscript') return null
  // The subscripted name must be the graph itself (a root of this Card), not some other container.
  const graph = refIn(selected, iter.base, heap, moduleFrame)
  if (graph === null || !input.roots.includes(graph)) return null
  const u = keyOf(selected.locals[iter.index], heap)
  const v = keyOf(selected.locals[loop.target], heap)
  return u === null || v === null ? null : [u, v]
}

// A primitive's vertex key, as graphLayout writes it (inlineText of the key); null for a reference.
function keyOf(value: Value | undefined, heap: ReadonlyMap<number, HeapObj>): string | null {
  return value?.k === 'prim' ? inlineText(value, heap, 1) : null
}

// The id of the edge being explored at this Step, as GraphEdge.id names it, or null. The edge must run u -> v, or be a mutual
// edge between u and v. Only one edge is explored at a time: the innermost loop names one pair.
export function exploredEdgeOf(input: ExploredInput): string | null {
  const loop = innermostLoopAt(input.loops, input.selected.func, input.selected.line)
  if (loop === null) return null
  const ends = endsOf(loop, input)
  if (ends === null) return null
  const [u, v] = ends
  const edge = input.edges.find((e) => (e.from === u && e.to === v) || (e.mutual && e.from === v && e.to === u))
  return edge === undefined ? null : edge.id
}
