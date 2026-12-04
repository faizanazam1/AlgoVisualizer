import { describe, expect, it } from 'vitest'
import { fixtureNames, loadFixture } from '../testing/fixtures'
import { stepBy, stepOut, stepOver, type DepthOnly, type Direction } from './navigation'

// Only the depth of each Step matters here: a Step at depth d has a stack of d Frame ids.
const steps = (depths: number[]): DepthOnly[] => depths.map((d) => ({ stack: Array.from({ length: d }, (_, i) => i + 1) }))

// depths: 0 1 2 3 4 5 6 7
const SAMPLE = steps([1, 2, 2, 3, 2, 1, 2, 1])

describe('step over and step out on a hand-made Trace', () => {
  it('step over forward goes to the next Step at the same or a shallower depth', () => {
    expect(stepOver(SAMPLE, 1, 'forward')).toBe(2)
    expect(stepOver(SAMPLE, 2, 'forward')).toBe(4) // the call at index 3 is skipped
    expect(stepOver(SAMPLE, 0, 'forward')).toBe(5) // the depth-2 and depth-3 Steps in between are skipped
    expect(stepOver(SAMPLE, 5, 'forward')).toBe(7) // index 6 is deeper, so the next depth-1 Step is index 7
  })

  it('step over back goes to the previous Step at the same or a shallower depth', () => {
    expect(stepOver(SAMPLE, 4, 'back')).toBe(2) // the deeper Step at index 3 is skipped
    expect(stepOver(SAMPLE, 3, 'back')).toBe(2)
    expect(stepOver(SAMPLE, 0, 'back')).toBe(0)
  })

  it('step out forward goes to the next Step at a shallower depth', () => {
    expect(stepOut(SAMPLE, 3, 'forward')).toBe(4)
    expect(stepOut(SAMPLE, 6, 'forward')).toBe(7)
  })

  it('step out back goes to the previous Step at a shallower depth (the call line)', () => {
    expect(stepOut(SAMPLE, 3, 'back')).toBe(2)
    expect(stepOut(SAMPLE, 6, 'back')).toBe(5)
  })

  it('with no such Step, forward goes to the last Step and back goes to the first', () => {
    const deep = steps([1, 2, 2, 3, 3])
    expect(stepOut(deep, 1, 'forward')).toBe(4)
    expect(stepOver(SAMPLE, 7, 'forward')).toBe(7)
    expect(stepOut(SAMPLE, 7, 'forward')).toBe(7)
    expect(stepOut(SAMPLE, 1, 'back')).toBe(0)
  })

  it('single steps clamp to the Trace', () => {
    expect(stepBy(SAMPLE, 0, 'back')).toBe(0)
    expect(stepBy(SAMPLE, 7, 'forward')).toBe(7)
    expect(stepBy(SAMPLE, 3, 'forward')).toBe(4)
    expect(stepBy([], 0, 'forward')).toBe(0)
  })
})

// Properties every real fixture must satisfy, in both directions (D22).
describe.each(fixtureNames())('navigation on %s', (name) => {
  const depths = loadFixture(name).steps.map((step) => step.stack.length)
  // Built once: rebuilding the stacks for every Step walked took seconds on a 3,000-Step fixture (ticket 18; DESIGN.md section 18).
  const walkable = steps(depths)
  const samples = depths.map((_, k) => k)
  const last = depths.length - 1

  // `target` is the condition the Step we land on must meet (unless there is none, and we go to the end).
  // Every Step passed over must fail it.
  function checkWalk(k: number, t: number, direction: Direction, target: (depth: number) => boolean) {
    const forward = direction === 'forward'
    const passed = forward
      ? Array.from({ length: Math.max(0, t - k - 1) }, (_, i) => k + 1 + i)
      : Array.from({ length: Math.max(0, k - t - 1) }, (_, i) => t + 1 + i)
    // One assertion for the whole walk: a 3,000-Step walk passes over millions of Steps, and an expect per Step alone took
    // longer than Vitest's timeout (ticket 18; DESIGN.md section 18).
    expect(passed.filter((j) => target(depths[j]))).toEqual([])
    const atEnd = t === (forward ? last : 0)
    expect(atEnd || target(depths[t])).toBe(true)
  }

  it('step over lands on the next Step at the same or shallower depth, or the end', () => {
    for (const k of samples) {
      for (const direction of ['forward', 'back'] as const) {
        const t = stepOver(walkable, k, direction)
        checkWalk(k, t, direction, (d) => d <= depths[k])
      }
    }
  })

  it('step out lands on the next Step at a shallower depth, or the end', () => {
    for (const k of samples) {
      for (const direction of ['forward', 'back'] as const) {
        const t = stepOut(walkable, k, direction)
        checkWalk(k, t, direction, (d) => d < depths[k])
      }
    }
  })
})

describe('navigation on nested_calls, the fixture the UI tests use', () => {
  const trace = loadFixture('nested_calls')
  const s = trace.steps
  // Steps: 0 module line 1; 1 line 5; 2 line 10 (call add_doubled); 3 line 6 (depth 2);
  // 4 and 6 double() at depth 3 (its returns at 5 and 7); 8 line 7 (depth 2); 10 line 11; 11 return.
  it('step over from inside add_doubled skips both calls to double', () => {
    expect(stepOver(s, 3, 'forward')).toBe(8)
    expect(stepOver(s, 8, 'back')).toBe(3)
  })
  it('step out from inside double goes to the line after the call in add_doubled', () => {
    expect(stepOut(s, 4, 'forward')).toBe(8)
    expect(stepOut(s, 4, 'back')).toBe(3)
  })
  it('step out from add_doubled goes back to the call line in the module', () => {
    expect(stepOut(s, 8, 'back')).toBe(2)
    expect(stepOut(s, 8, 'forward')).toBe(10)
  })
  it('step over from the module call line runs the whole call', () => {
    expect(stepOver(s, 2, 'forward')).toBe(10)
  })
})
