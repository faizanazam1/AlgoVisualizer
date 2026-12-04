// Step navigation (DESIGN.md sections 4 and 10, D22; ticket 08). Pure functions over the Steps' stack depths.
// Depth is the length of a Step's `stack`. A return Step still has its returning Frame on the stack.
//
// - step over forward: next Step at the same or a shallower depth; back: the previous one.
// - step out forward: next Step at a shallower depth; back: the previous one.
// When no such Step exists, forward goes to the last Step and back goes to the first.

export type Direction = 'forward' | 'back'

export interface DepthOnly {
  readonly stack: readonly number[]
}

// The index reached from Step k by moving to the nearest Step whose depth satisfies `accept`, or to the end
// of the Trace in that direction when none does. Returns k itself when there is nowhere to go.
function nearest(
  steps: readonly DepthOnly[],
  k: number,
  direction: Direction,
  accept: (depth: number) => boolean,
): number {
  const last = steps.length - 1
  if (last < 0) return 0
  if (direction === 'forward') {
    for (let j = k + 1; j <= last; j++) if (accept(steps[j].stack.length)) return j
    return k < last ? last : k
  }
  for (let j = k - 1; j >= 0; j--) if (accept(steps[j].stack.length)) return j
  return k > 0 ? 0 : k
}

// One Step forward or back, clamped to the Trace.
export function stepBy(steps: readonly DepthOnly[], k: number, direction: Direction): number {
  if (steps.length === 0) return 0
  const next = direction === 'forward' ? k + 1 : k - 1
  return Math.min(steps.length - 1, Math.max(0, next))
}

export function stepOver(steps: readonly DepthOnly[], k: number, direction: Direction): number {
  const depth = steps[k]?.stack.length ?? 0
  return nearest(steps, k, direction, (d) => d <= depth)
}

export function stepOut(steps: readonly DepthOnly[], k: number, direction: Direction): number {
  const depth = steps[k]?.stack.length ?? 0
  return nearest(steps, k, direction, (d) => d < depth)
}
