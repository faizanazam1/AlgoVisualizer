// Structures: groups of Heap objects drawn as one Card (ADR-0001; DESIGN.md sections 5 and 6; ticket 11).
// Membership is worked out once over the whole Trace from every link ever seen (D25), never per Step.
//
// Rules (union-find over Heap object ids):
// - Every reference from one object to another joins them, so Structures that share any object merge
//   and containers of containers (a grid of lists, a defaultdict of lists) form one Structure.
// - Instances (user objects) join their instance neighbours and the containers they own (an n-ary tree's
//   `children` list belongs to its nodes' Structure; D36).
// - A free-standing container that holds instances is its own Structure (D28): a list `nodes = [a, b]` is
//   drawn as a Card of its own, with the nodes as Chips, and does not merge with the nodes' own chain.
import type { HeapObj, Step, Value } from '../trace/types'

export type HeapKind = 'container' | 'instance'

export function kindOf(obj: HeapObj): HeapKind {
  return obj.t === 'instance' ? 'instance' : 'container'
}

// Adds the Heap object ids a Value refers to. Tuples and frozensets can hold references, so they are searched.
export function addValueRefs(value: Value, out: Set<number>): void {
  if (value.k === 'ref') out.add(value.id)
  else if (value.k === 'tuple' || value.k === 'frozenset') for (const item of value.items) addValueRefs(item, out)
}

// The Heap object ids one Heap object refers to: its items, dict keys and values, or instance attributes.
export function objectRefs(obj: HeapObj): Set<number> {
  const out = new Set<number>()
  if (obj.t === 'instance') {
    for (const value of Object.values(obj.attrs)) addValueRefs(value, out)
  } else if (obj.t === 'dict') {
    for (const [key, value] of obj.entries) {
      addValueRefs(key, out)
      addValueRefs(value, out)
    }
  } else {
    for (const item of obj.items) addValueRefs(item, out)
  }
  return out
}

export interface Membership {
  // The Structure index of every Heap object delivered in the Trace.
  readonly structureOf: ReadonlyMap<number, number>
  // The member object ids of each Structure, ascending. Structures are numbered by their lowest member id.
  readonly members: readonly (readonly number[])[]
}

export function groupHeap(steps: readonly Step[]): Membership {
  // Every link any version of an object ever had, and the kind of each delivered object.
  const kinds = new Map<number, HeapKind>()
  const links = new Map<number, Set<number>>()
  for (const step of steps) {
    for (const [key, obj] of Object.entries(step.heapDelta)) {
      const id = Number(key)
      kinds.set(id, kindOf(obj))
      let targets = links.get(id)
      if (!targets) links.set(id, (targets = new Set()))
      for (const to of objectRefs(obj)) targets.add(to)
    }
  }

  // Containers owned by an instance (its attribute, such as an n-ary tree's children list).
  const owned = new Set<number>()
  for (const [from, targets] of links) {
    if (kinds.get(from) !== 'instance') continue
    for (const to of targets) if (kinds.get(to) === 'container') owned.add(to)
  }

  const parent = new Map<number, number>()
  const find = (id: number): number => {
    let root = id
    while (parent.has(root) && parent.get(root) !== root) root = parent.get(root)!
    // Path compression keeps repeated lookups cheap.
    let cur = id
    while (cur !== root) {
      const next = parent.get(cur)!
      parent.set(cur, root)
      cur = next
    }
    return root
  }
  const union = (a: number, b: number): void => {
    const ra = find(a)
    const rb = find(b)
    if (ra === rb) return
    parent.set(ra, rb)
  }

  for (const id of kinds.keys()) parent.set(id, id)
  for (const [from, targets] of links) {
    if (!kinds.has(from)) continue
    for (const to of targets) {
      // A reference to an object that was never delivered (the per-Step cap) draws nothing, so it links nothing.
      if (!kinds.has(to)) continue
      // A free-standing container holding nodes stays its own Structure (D28).
      if (kinds.get(from) === 'container' && kinds.get(to) === 'instance' && !owned.has(from)) continue
      union(from, to)
    }
  }

  const groups = new Map<number, number[]>()
  for (const id of [...kinds.keys()].sort((a, b) => a - b)) {
    const root = find(id)
    let group = groups.get(root)
    if (!group) groups.set(root, (group = []))
    group.push(id)
  }
  const members = [...groups.values()].sort((a, b) => a[0] - b[0])
  const structureOf = new Map<number, number>()
  members.forEach((group, index) => {
    for (const id of group) structureOf.set(id, index)
  })
  return { structureOf, members }
}
