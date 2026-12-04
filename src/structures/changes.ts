// The Steps where each Structure changed (DESIGN.md section 10; ticket 24). A Structure changes at a Step when one of
// its Heap objects is in that Step's heap delta, or when it first appears. Worked out once per Trace from the
// whole-Trace analysis (ADR-0001), so the Card's "◀ change" and "change ▶" buttons never scan the Trace while stepping.
import type { TraceStore } from '../trace/traceStore'
import { analysisOf } from './analysis'
import { stringStructuresOf } from './strings'

// The Steps (ascending) at which each Structure, by identity key (D38), changed. An indexed string (ticket 13) changes
// when a new run of it starts.
const cache = new WeakMap<TraceStore, ReadonlyMap<string, readonly number[]>>()

export function structureChanges(store: TraceStore): ReadonlyMap<string, readonly number[]> {
  let changes = cache.get(store)
  if (changes) return changes
  const analysis = analysisOf(store)
  const byIndex = new Map<number, Set<number>>()
  const mark = (index: number, k: number) => {
    let steps = byIndex.get(index)
    if (!steps) byIndex.set(index, (steps = new Set()))
    steps.add(k)
  }
  for (const info of analysis.structures) mark(info.index, info.appearsAt)
  store.trace.steps.forEach((step, k) => {
    for (const key of Object.keys(step.heapDelta)) {
      const index = analysis.structureOf.get(Number(key))
      if (index !== undefined) mark(index, k)
    }
  })
  const out = new Map<string, readonly number[]>()
  for (const info of analysis.structures) {
    out.set(info.key, [...(byIndex.get(info.index) ?? [])].sort((a, b) => a - b))
  }
  // An indexed string changes when its variable takes a new text: each run starts a change (ticket 13).
  for (const structure of stringStructuresOf(store)) out.set(structure.key, structure.runs.map((run) => run.from))
  cache.set(store, out)
  return out
}

// The nearest change of a Structure after (forward) or before (back) Step `k`, or null when there is none.
export function changeTarget(store: TraceStore, key: string, k: number, direction: 'forward' | 'back'): number | null {
  const steps = structureChanges(store).get(key) ?? []
  if (direction === 'forward') return steps.find((step) => step > k) ?? null
  for (let i = steps.length - 1; i >= 0; i--) if (steps[i] < k) return steps[i]
  return null
}
