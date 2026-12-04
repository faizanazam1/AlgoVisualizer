// The sorted region (DESIGN.md section 10; ticket 20; D44). A cell is "sorted" at a Step when it already holds its final
// value from the end of the Trace and never changes again: its last change is at or before that Step. A list is shaded
// only if some Step rearranges it (a sort, a shift), so a list nobody reorders is not shaded. Worked out once per Trace
// in one sweep over the heap deltas, and cached, so nothing here runs while the user scrubs.
import type { HeapObj } from '../trace/types'
import type { TraceStore } from '../trace/traceStore'
import { isRearrangement, valueKey } from './sliding'

interface Settled {
  // Per list id, the last Step at which each cell changed (its value or its existence). Creation counts as a change.
  readonly lastChange: ReadonlyMap<number, readonly number[]>
  // The list ids that some Step rearranges.
  readonly sorts: ReadonlySet<number>
}

const cache = new WeakMap<TraceStore, Settled>()

function settledOf(store: TraceStore): Settled {
  let settled = cache.get(store)
  if (settled) return settled
  const lastChange = new Map<number, number[]>()
  const sorts = new Set<number>()
  const heap = new Map<number, HeapObj>()
  store.trace.steps.forEach((step, k) => {
    for (const [key, obj] of Object.entries(step.heapDelta)) {
      const id = Number(key)
      const before = heap.get(id)
      heap.set(id, obj)
      if (obj.t !== 'list') continue
      const previous = before?.t === 'list' ? before.items : null
      const changes = previous === null ? [] : (lastChange.get(id) ?? []).slice(0, obj.items.length)
      obj.items.forEach((value, j) => {
        if (previous === null || j >= previous.length || valueKey(previous[j]) !== valueKey(value)) changes[j] = k
      })
      lastChange.set(id, changes)
      if (previous !== null && isRearrangement(previous, obj.items)) sorts.add(id)
    }
  })
  settled = { lastChange, sorts }
  cache.set(store, settled)
  return settled
}

// The indices of the cells of list `id` (of `count` cells) that are sorted at Step k.
export function sortedCells(store: TraceStore, id: number, k: number, count: number): number[] {
  const { lastChange, sorts } = settledOf(store)
  if (!sorts.has(id)) return []
  const changes = lastChange.get(id) ?? []
  const sorted: number[] = []
  for (let j = 0; j < count; j++) if ((changes[j] ?? Infinity) <= k) sorted.push(j)
  return sorted
}

// Whether some Step rearranges a list: only then can a cell be shaded sorted (the legend, ticket 62).
export function anyRearranged(store: TraceStore): boolean {
  return settledOf(store).sorts.size > 0
}
