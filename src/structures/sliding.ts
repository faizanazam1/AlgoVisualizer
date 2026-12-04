// Value-matched cell sliding for array Cards (DESIGN.md sections 10 and 18; ticket 20; D44). Array cells hold ints and
// other inline Values, which are not Heap objects, so they have no identity to animate by. Between two consecutive
// Steps, when a list's contents are a rearrangement of the same values, each new cell is matched to the old cell with
// the same value (the nearest position, for duplicates) and slides there. Otherwise cells update in place. Pure: it
// reads two lists and never runs user code.
import type { Value } from '../trace/types'

// A canonical text for a Value, so equal Values compare equal. Refs are compared by Heap id.
export function valueKey(value: Value): string {
  return JSON.stringify(value)
}

// Whether two lists of keys hold the same values, counting duplicates (a rearrangement of each other).
function sameMultiset(a: readonly string[], b: readonly string[]): boolean {
  const counts = new Map<string, number>()
  for (const key of a) counts.set(key, (counts.get(key) ?? 0) + 1)
  for (const key of b) {
    const left = counts.get(key)
    if (!left) return false
    counts.set(key, left - 1)
  }
  return true
}

// Whether `next` is a different order of the same values as `prev` (same length, same values, not equal).
export function isRearrangement(prev: readonly Value[], next: readonly Value[]): boolean {
  if (prev.length !== next.length) return false
  const before = prev.map(valueKey)
  const after = next.map(valueKey)
  if (before.every((key, i) => key === after[i])) return false
  return sameMultiset(before, after)
}

// For each cell of `next`, the index of the cell it came from in `prev`, or -1 for a new cell. A rearrangement matches
// every cell to an old cell with the same value, nearest position first (ties go to the lower index), each old cell
// used once. Anything else keeps the cells in place: cell j came from j, and cells past the old end are new.
export function slideSources(prev: readonly Value[], next: readonly Value[]): number[] {
  const inPlace = next.map((_, j) => (j < prev.length ? j : -1))
  if (!isRearrangement(prev, next)) return inPlace
  const before = prev.map(valueKey)
  const after = next.map(valueKey)
  const used = new Array<boolean>(prev.length).fill(false)
  return after.map((key, j) => {
    let best = -1
    for (let i = 0; i < before.length; i++) {
      if (used[i] || before[i] !== key) continue
      if (best < 0 || Math.abs(i - j) < Math.abs(best - j)) best = i
    }
    if (best < 0) return -1
    used[best] = true
    return best
  })
}
