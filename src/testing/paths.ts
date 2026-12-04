// Test helper: samples SVG paths so tests can check what an edge or arrow passes through (tickets 60 and 61).
export type PathPoint = readonly [number, number]

// Points along an SVG path of absolute M, L, Q and C commands, every pixel or so.
export function pathPoints(d: string): PathPoint[] {
  const tokens = d.trim().split(/\s+/)
  const points: PathPoint[] = []
  let at: PathPoint = [0, 0]
  let i = 0
  const num = () => Number(tokens[i++])
  const sample = (f: (t: number) => PathPoint, length: number) => {
    const n = Math.max(2, Math.ceil(length))
    for (let s = 1; s <= n; s++) points.push(f(s / n))
  }
  while (i < tokens.length) {
    const cmd = tokens[i++]
    if (cmd === 'M') {
      at = [num(), num()]
      points.push(at)
    } else if (cmd === 'L') {
      const from = at
      const to: PathPoint = [num(), num()]
      sample((t) => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t], Math.hypot(to[0] - from[0], to[1] - from[1]))
      at = to
    } else if (cmd === 'Q') {
      const p0 = at
      const p1: PathPoint = [num(), num()]
      const p2: PathPoint = [num(), num()]
      const b = (a: number, c: number, e: number, t: number) => (1 - t) ** 2 * a + 2 * (1 - t) * t * c + t ** 2 * e
      sample((t) => [b(p0[0], p1[0], p2[0], t), b(p0[1], p1[1], p2[1], t)], 400)
      at = p2
    } else if (cmd === 'C') {
      const p0 = at
      const p1: PathPoint = [num(), num()]
      const p2: PathPoint = [num(), num()]
      const p3: PathPoint = [num(), num()]
      const b = (a: number, c: number, e: number, g: number, t: number) =>
        (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * c + 3 * (1 - t) * t ** 2 * e + t ** 3 * g
      sample((t) => [b(p0[0], p1[0], p2[0], p3[0], t), b(p0[1], p1[1], p2[1], p3[1], t)], 400)
      at = p3
    } else {
      throw new Error(`unexpected path command ${cmd} in ${d}`)
    }
  }
  return points
}
