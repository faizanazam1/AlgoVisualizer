// The sizes of the container Views and the item count behind them (DESIGN.md section 10; ticket 14). These numbers are
// what the Views draw with (containers.ts), so a Card's size never changes while the user scrubs.
import { describe, expect, it } from 'vitest'
import type { HeapObj } from '../trace/types'
import { hashSize, itemCount, rowsSize, setSize, stackSize } from './containers'

describe('container Views: sizes (containers.ts)', () => {
  it('a stack is one 160 px column, one 40 px item per entry 6 px apart, and an empty stack is one item tall', () => {
    expect(stackSize([0])).toEqual({ width: 160, height: 40 })
    // Two roots: 3 + 1 items (max(1, n) each) with 6 px between items and 8 px between the roots.
    expect(stackSize([3, 1])).toEqual({ width: 160, height: 4 * 40 + 3 * 6 + 8 })
    expect(stackSize([])).toEqual({ width: 0, height: 0 })
  })

  it('a queue or set is a row of 72 px cells, with its front and back labels under them', () => {
    expect(rowsSize([2])).toEqual({ width: 144, height: 40 + 16 })
    expect(rowsSize([2, 0])).toEqual({ width: 144, height: 2 * (40 + 16) + 8 })
  })

  it('a set row is also wide enough for its braces and gaps, so its last cell does not wrap (ticket 53, D75)', () => {
    // Three cells: 3 × 72 px, plus two 12 px braces and two 8 px gaps beside them.
    expect(setSize([3])).toEqual({ width: 216 + 2 * 12 + 2 * 8, height: 40 + 16 })
    expect(setSize([])).toEqual({ width: 0, height: 0 })
  })

  it('a hash map is a 120 px key column and a 200 px value column, one 40 px row per entry', () => {
    // Two rows, 6 px apart.
    expect(hashSize([2])).toEqual({ width: 120 + 8 + 200, height: 2 * 40 + 6 })
  })

  it('an item count is the entries of a dict or the items of a container, plus one for a truncated marker', () => {
    const list: HeapObj = { t: 'list', items: [{ k: 'prim', v: 1 }, { k: 'prim', v: 2 }] }
    const dict: HeapObj = { t: 'dict', entries: [[{ k: 'prim', v: 'a' }, { k: 'prim', v: 1 }]], truncated: 3 }
    const node: HeapObj = { t: 'instance', cls: 'Node', attrs: {} }
    expect(itemCount(list)).toBe(2)
    expect(itemCount(dict)).toBe(2)
    expect(itemCount(node)).toBe(0)
  })
})
