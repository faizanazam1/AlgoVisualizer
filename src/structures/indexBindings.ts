// Index bindings, recorded and derived (DESIGN.md sections 4 and 6; D37, D57; ticket 14).
//
// The tracer records the Index bindings that subscripts show directly: `nums[mid]` binds `mid` to `nums`. D57 adds
// the variables that an index is computed from: when `mid = (lo + hi) // 2` and `mid` indexes `nums` in a function,
// `lo` and `hi` index `nums` in that same function too, and so on until nothing new is found. The facts (who is
// assigned from which names) come from the tracer; this derivation is pure TypeScript (ADR-0003) and never runs code.
import type { StaticHints } from '../trace/types'

export type IndexBinding = StaticHints['indexBindings'][number]

type Facts = Pick<StaticHints, 'indexBindings' | 'assignments'>

function bindingKey(func: string, index: string, array: string, dim: number | undefined): string {
  return JSON.stringify([func, index, array, dim ?? null])
}

// The recorded bindings, then the derived ones in the order they were found. A derived binding has the line of the
// assignment that produced it, and the kind and dimension of the binding it came from. Each (function, variable,
// array, dimension) appears once, so a variable already bound by a subscript is not bound again.
export function deriveIndexBindings(facts: Facts): IndexBinding[] {
  const out: IndexBinding[] = [...facts.indexBindings]
  const bound = new Set(out.map((b) => bindingKey(b.func, b.index, b.array, b.dim)))
  let changed = true
  while (changed) {
    changed = false
    for (const assignment of facts.assignments) {
      for (const source of out.filter((b) => b.func === assignment.func && b.index === assignment.target)) {
        for (const name of assignment.names) {
          if (name === source.array) continue // the array itself is not an index of its own elements
          const key = bindingKey(assignment.func, name, source.array, source.dim)
          if (bound.has(key)) continue
          bound.add(key)
          out.push({
            func: assignment.func,
            index: name,
            array: source.array,
            line: assignment.line,
            kind: source.kind,
            ...(source.dim !== undefined ? { dim: source.dim } : {}),
          })
          changed = true
        }
      }
    }
  }
  return out
}

const cache = new WeakMap<StaticHints, readonly IndexBinding[]>()

// The Index bindings of a Trace's facts, derived once per Trace (the facts never change after the run).
export function indexBindingsOf(hints: StaticHints): readonly IndexBinding[] {
  let bindings = cache.get(hints)
  if (!bindings) cache.set(hints, (bindings = deriveIndexBindings(hints)))
  return bindings
}
