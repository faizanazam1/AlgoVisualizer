// Value-matched cell sliding (DESIGN.md section 10; ticket 20; D44): the pure rules, without a Trace.
import { describe, expect, it } from 'vitest'
import type { Value } from '../trace/types'
import { isRearrangement, slideSources } from './sliding'

const cells = (...values: number[]): Value[] => values.map((v): Value => ({ k: 'prim', v }))

describe('slideSources', () => {
  it('a swap sends each value to the other position', () => {
    expect(slideSources(cells(3, 1, 2), cells(1, 3, 2))).toEqual([1, 0, 2])
  })

  it('a shift moves one value along and the others up one place', () => {
    expect(slideSources(cells(1, 2, 3, 4, 5), cells(1, 5, 2, 3, 4))).toEqual([0, 4, 1, 2, 3])
  })

  it('a duplicate takes the nearest old cell with its value, and a tie goes to the lower index', () => {
    // [3, 1, 3, 2] -> [1, 3, 3, 2]: the new 3 at index 1 is nearest to old 0 and old 2 (a tie), so it takes old 0.
    expect(slideSources(cells(3, 1, 3, 2), cells(1, 3, 3, 2))).toEqual([1, 0, 2, 3])
    // The 3 at index 1 is nearest to old index 1, so it stays; the 3 at index 2 takes the other old 3.
    expect(slideSources(cells(3, 3, 1), cells(1, 3, 3))).toEqual([2, 1, 0])
  })

  it('an unchanged list keeps every cell in place', () => {
    expect(slideSources(cells(1, 2), cells(1, 2))).toEqual([0, 1])
  })

  it('a change that is not a rearrangement updates the cells in place', () => {
    // A copy (items[j + 1] = items[j]) duplicates a value, so the contents are not the same values.
    expect(slideSources(cells(5, 2, 4), cells(5, 5, 4))).toEqual([0, 1, 2])
  })

  it('cells past the end of the old list are new, and a shorter list keeps the cells it still has', () => {
    expect(slideSources(cells(1, 2), cells(1, 2, 9))).toEqual([0, 1, -1])
    expect(slideSources(cells(1, 2, 3), cells(3, 1))).toEqual([0, 1])
  })

  it('a new list has no source cells', () => {
    expect(slideSources([], cells(4, 5))).toEqual([-1, -1])
  })
})

describe('isRearrangement', () => {
  it('is true only for a different order of the same values', () => {
    expect(isRearrangement(cells(1, 2), cells(2, 1))).toBe(true)
    expect(isRearrangement(cells(1, 2), cells(1, 2))).toBe(false)
    expect(isRearrangement(cells(1, 2), cells(1, 2, 2))).toBe(false)
    expect(isRearrangement(cells(1, 2), cells(1, 3))).toBe(false)
  })

  it('compares refs by Heap id and other values by their content', () => {
    const ref = (id: number): Value => ({ k: 'ref', id })
    expect(isRearrangement([ref(1), ref(2)], [ref(2), ref(1)])).toBe(true)
    expect(isRearrangement([ref(1), ref(2)], [ref(1), ref(3)])).toBe(false)
  })
})
