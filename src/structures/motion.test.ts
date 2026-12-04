// Node motion between Steps (DESIGN.md section 10, D44; ticket 61): the tween the Views draw nodes, edges and arrows from.
import { describe, expect, it } from 'vitest'
import { easeInOut, isDone, positionsAt, progress, retarget, samePlaces, type Point, type Tween } from './motion'

const A: ReadonlyMap<number, Point> = new Map([
  [1, { x: 0, y: 0 }],
  [2, { x: 100, y: 40 }],
])
const B: ReadonlyMap<number, Point> = new Map([
  [1, { x: 200, y: 0 }],
  [2, { x: 0, y: 80 }],
])

function moving(ms = 250): Tween<number> {
  return retarget(retarget(null, A, 0, ms), B, 1000, ms)
}

describe('ease-in-out', () => {
  it('is CSS ease-in-out: 0, ½ and 1 exactly, slow at the ends and symmetric', () => {
    expect(easeInOut(0)).toBe(0)
    expect(easeInOut(1)).toBe(1)
    expect(easeInOut(0.5)).toBeCloseTo(0.5, 9)
    expect(easeInOut(0.1)).toBeLessThan(0.1)
    expect(easeInOut(0.9)).toBeGreaterThan(0.9)
    expect(easeInOut(0.25) + easeInOut(0.75)).toBeCloseTo(1, 9)
    // cubic-bezier(0.42, 0, 0.58, 1) at x = 0.25 (worked out by hand from the curve).
    expect(easeInOut(0.25)).toBeCloseTo(0.1291, 3)
  })
})

describe('a tween between two Steps', () => {
  it('starts where the nodes were drawn, is half way at t = 0.5, and ends exactly on the new places', () => {
    const tween = moving()
    expect(positionsAt(tween, 1000)).toEqual(A)
    const half = positionsAt(tween, 1125)
    expect(half.get(1)!.x).toBeCloseTo(100, 6)
    expect(half.get(1)!.y).toBeCloseTo(0, 6)
    expect(half.get(2)!.x).toBeCloseTo(50, 6)
    expect(half.get(2)!.y).toBeCloseTo(60, 6)
    // At the end and after it, the very same places as the layout: no rounding left over.
    expect(positionsAt(tween, 1250)).toBe(B)
    expect(positionsAt(tween, 5000)).toBe(B)
    expect(isDone(tween, 1249)).toBe(false)
    expect(isDone(tween, 1250)).toBe(true)
  })

  it('eases: a quarter of the time is less than a quarter of the way', () => {
    const quarter = positionsAt(moving(), 1062.5)
    expect(quarter.get(1)!.x).toBeGreaterThan(0)
    expect(quarter.get(1)!.x).toBeLessThan(50)
  })

  it('a node that was not drawn before appears on its new place', () => {
    const to = new Map([...B, [3, { x: 300, y: 300 }]])
    const tween = retarget(retarget(null, A, 0, 250), to, 1000, 250)
    expect(positionsAt(tween, 1000).get(3)).toEqual({ x: 300, y: 300 })
    expect(positionsAt(tween, 1125).get(3)).toEqual({ x: 300, y: 300 })
  })

  it('the first drawing and a 0 ms motion (a scrub) jump straight to the end', () => {
    const first = retarget(null, A, 0, 250)
    expect(positionsAt(first, 0)).toBe(A)
    const scrub = retarget(first, B, 1000, 0)
    expect(progress(scrub, 1000)).toBe(1)
    expect(positionsAt(scrub, 1000)).toBe(B)
  })
})

describe('a Step that interrupts a motion', () => {
  it('jumps to its end state when it comes with 0 ms (D44)', () => {
    const tween = moving()
    const C = new Map([
      [1, { x: 50, y: 50 }],
      [2, { x: 60, y: 60 }],
    ])
    const next = retarget(tween, C, 1100, 0)
    expect(positionsAt(next, 1100)).toBe(C)
  })

  it('carries on from the in-between places when it comes with a duration', () => {
    const tween = moving()
    const midway = positionsAt(tween, 1125)
    const next = retarget(tween, A, 1125, 250)
    expect(positionsAt(next, 1125)).toEqual(midway)
    expect(positionsAt(next, 1375)).toBe(A)
  })
})

describe('samePlaces', () => {
  it('compares keys and coordinates', () => {
    expect(samePlaces(A, new Map(A))).toBe(true)
    expect(samePlaces(A, B)).toBe(false)
    expect(samePlaces(A, new Map([[1, { x: 0, y: 0 }]]))).toBe(false)
  })
})
