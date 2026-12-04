// Visited and queued marks on graph vertices (DESIGN.md sections 6 and 7; ticket 64). A set or dict whose members are a
// graph's vertices is the visited set of that graph; a queue (a deque or list used as one) whose members are its vertices
// is the queued set. The overlaid Structure keeps its own Card. analysis.ts works out, once over the whole Trace, which
// graph each one overlays; cards.ts reads the members at each Step with the helpers here. Pure.
import type { HeapObj, Value } from '../trace/types'
import { inlineText } from './inline'
import type { GraphKind } from './graph'

// The vertex marks of one graph at one Step: the ids of its vertices in a visited set or dict, and in a queue.
export interface GraphMarks {
  readonly visited: ReadonlySet<string>
  readonly queued: ReadonlySet<string>
}

export const NO_GRAPH_MARKS: GraphMarks = { visited: new Set<string>(), queued: new Set<string>() }

// The module Frame's function name: a module-level Structure is visible from every Frame (ticket 64).
export const MODULE_FUNC = '<module>'

// The vertex id a member value stands for, or null when no vertex can be that value. A node graph's vertices are the Heap
// ids of its instances; an adjacency graph's are the text its keys and neighbours are drawn with (graphStepOf, graphLayout.ts),
// which is the same text here, so a set of keys and the graph's keys compare equal.
export function memberIdOf(value: Value, kind: GraphKind, heap: ReadonlyMap<number, HeapObj>): string | null {
  if (kind === 'node') return value.k === 'ref' ? String(value.id) : null
  return inlineText(value, heap, 1)
}

// The vertex ids of the members of one container: a set's or a queue's items, a dict's keys. Null for a Heap object that
// holds no members (an instance). An entry is null where its value is no vertex.
export function memberIdsOf(obj: HeapObj, kind: GraphKind, heap: ReadonlyMap<number, HeapObj>): (string | null)[] | null {
  if (obj.t === 'instance') return null
  const values = obj.t === 'dict' ? obj.entries.map(([key]) => key) : obj.items
  return values.map((value) => memberIdOf(value, kind, heap))
}
