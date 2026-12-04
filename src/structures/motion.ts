// Node motion between two Steps (DESIGN.md section 10, D44; ticket 61). Pure: a Tween moves each node from where it was
// drawn to where the new Step puts it, eased in and out, and the Views draw nodes and their edges and arrows from the
// same in-between positions every frame, so an arrow never leaves its node while the node moves. No animation library.

export interface Point {
  readonly x: number
  readonly y: number
}

export interface Tween<K> {
  // Where each node starts (only nodes that were drawn before; a new node starts at its end).
  readonly from: ReadonlyMap<K, Point>
  readonly to: ReadonlyMap<K, Point>
  // When the motion starts (a clock in milliseconds, e.g. `performance.now()`), and how long it takes.
  readonly start: number
  readonly ms: number
}

// CSS's `ease-in-out`, cubic-bezier(0.42, 0, 0.58, 1): the share of the way at time share `t`. The curve's x is solved for
// `t` by bisection (x rises monotonically), then its y is the answer. Exact at 0, ½ (by symmetry) and 1.
export function easeInOut(t: number): number {
  if (t <= 0) return 0
  if (t >= 1) return 1
  const x1 = 0.42
  const x2 = 0.58
  const bez = (s: number, p1: number, p2: number) => 3 * (1 - s) * (1 - s) * s * p1 + 3 * (1 - s) * s * s * p2 + s * s * s
  let lo = 0
  let hi = 1
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    if (bez(mid, x1, x2) < t) lo = mid
    else hi = mid
  }
  return bez((lo + hi) / 2, 0, 1)
}

// The share of the time gone, from 0 to 1. A motion of 0 ms is over at once (a scrub, or a Step that interrupted one).
export function progress(tween: Tween<unknown>, now: number): number {
  if (tween.ms <= 0) return 1
  return Math.min(1, Math.max(0, (now - tween.start) / tween.ms))
}

export function isDone(tween: Tween<unknown>, now: number): boolean {
  return progress(tween, now) >= 1
}

// Where every node is at `now`: exactly its end once the motion is over.
export function positionsAt<K>(tween: Tween<K>, now: number): ReadonlyMap<K, Point> {
  const p = progress(tween, now)
  if (p >= 1) return tween.to
  const e = easeInOut(p)
  const out = new Map<K, Point>()
  for (const [key, end] of tween.to) {
    const start = tween.from.get(key) ?? end
    out.set(key, { x: start.x + (end.x - start.x) * e, y: start.y + (end.y - start.y) * e })
  }
  return out
}

// A new motion to `to`, taking `ms`, from wherever the nodes are drawn at `now` under `prev` (so a motion that arrives
// mid-way carries on from the in-between positions). With 0 ms, or no earlier motion, the nodes jump to the end (D44).
export function retarget<K>(prev: Tween<K> | null, to: ReadonlyMap<K, Point>, now: number, ms: number): Tween<K> {
  if (prev === null || ms <= 0) return { from: to, to, start: now, ms: 0 }
  return { from: positionsAt(prev, now), to, start: now, ms }
}

// True when two sets of places are the same: then there is nothing to move.
export function samePlaces<K>(a: ReadonlyMap<K, Point>, b: ReadonlyMap<K, Point>): boolean {
  if (a.size !== b.size) return false
  for (const [key, p] of a) {
    const q = b.get(key)
    if (q === undefined || q.x !== p.x || q.y !== p.y) return false
  }
  return true
}
