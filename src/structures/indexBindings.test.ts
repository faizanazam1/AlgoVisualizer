// The derivation of Index bindings from assignments (D57; ticket 14). Pure functions over hand-written facts, so
// each rule is checked on its own; app-level behaviour is in src/app/indexLabels.test.ts.
import { describe, expect, it } from 'vitest'
import type { StaticHints } from '../trace/types'
import { deriveIndexBindings } from './indexBindings'

type Facts = Pick<StaticHints, 'indexBindings' | 'assignments'>

const bind = (func: string, index: string, array: string, line = 2, kind: 'index' | 'slice' = 'index', dim?: number) =>
  ({ func, index, array, line, kind, ...(dim !== undefined ? { dim } : {}) })

const assign = (func: string, target: string, line: number, names: string[]) => ({ func, target, line, names })

// The bindings as "index@array" in order, to keep the expectations short.
function pairs(facts: Facts): string[] {
  return deriveIndexBindings(facts).map((b) => `${b.index}@${b.array}`)
}

describe('derived Index bindings (D57)', () => {
  it('without assignments, the recorded bindings are returned unchanged', () => {
    const facts: Facts = { indexBindings: [bind('f', 'i', 'nums')], assignments: [] }
    expect(deriveIndexBindings(facts)).toEqual(facts.indexBindings)
  })

  it('names an index is computed from become bindings for the same array, at the assignment line', () => {
    const facts: Facts = {
      indexBindings: [bind('search', 'mid', 'nums', 7)],
      assignments: [assign('search', 'mid', 6, ['lo', 'hi'])],
    }
    expect(deriveIndexBindings(facts)).toEqual([
      bind('search', 'mid', 'nums', 7),
      bind('search', 'lo', 'nums', 6),
      bind('search', 'hi', 'nums', 6),
    ])
  })

  it('applies transitively to a fixed point, whatever the order of the assignments', () => {
    const chain = [assign('f', 'lo', 1, ['start']), assign('f', 'k', 2, ['lo']), assign('f', 'i', 3, ['k'])]
    const expected = ['i@nums', 'k@nums', 'lo@nums', 'start@nums']
    expect(pairs({ indexBindings: [bind('f', 'i', 'nums')], assignments: chain }).sort()).toEqual(expected)
    expect(pairs({ indexBindings: [bind('f', 'i', 'nums')], assignments: [...chain].reverse() }).sort()).toEqual(expected)
  })

  it('an assignment to a name that is not an index binds nothing', () => {
    const facts: Facts = {
      indexBindings: [bind('f', 'i', 'nums')],
      assignments: [assign('f', 'total', 3, ['i', 'j'])],
    }
    expect(pairs(facts)).toEqual(['i@nums'])
  })

  it('the array itself is not an index of its own cells', () => {
    const facts: Facts = {
      indexBindings: [bind('f', 'i', 'nums')],
      assignments: [assign('f', 'i', 3, ['nums', 'step'])],
    }
    expect(pairs(facts)).toEqual(['i@nums', 'step@nums'])
  })

  it('a derived binding applies to every array the index already labels, in the same function only', () => {
    const facts: Facts = {
      indexBindings: [bind('both', 'i', 'a'), bind('both', 'i', 'b')],
      assignments: [assign('both', 'i', 4, ['j']), assign('other', 'i', 9, ['k'])],
    }
    expect(pairs(facts)).toEqual(['i@a', 'i@b', 'j@a', 'j@b'])
  })

  it('a name already bound to the same array is not bound twice', () => {
    const facts: Facts = {
      indexBindings: [bind('f', 'mid', 'nums'), bind('f', 'lo', 'nums')],
      assignments: [assign('f', 'mid', 5, ['lo', 'hi']), assign('f', 'lo', 6, ['mid'])],
    }
    expect(pairs(facts)).toEqual(['mid@nums', 'lo@nums', 'hi@nums'])
  })

  it('a for-loop target over range(lo, hi) takes the lower bound only (ticket 42): j gets i, and n gets nothing', () => {
    // The tracer's facts for `for j in range(i, n): arr[j]`: j is linked to i, and n (the length) is not linked to j.
    const facts: Facts = {
      indexBindings: [bind('f', 'j', 'arr', 3)],
      assignments: [assign('f', 'j', 2, ['i'])],
    }
    expect(pairs(facts)).toEqual(['j@arr', 'i@arr'])
    expect(pairs(facts)).not.toContain('n@arr')
  })

  it('a derived binding keeps the dimension and kind of the binding it came from', () => {
    const facts: Facts = {
      indexBindings: [bind('f', 'r', 'grid', 2, 'index', 0), bind('f', 'lo', 'arr', 3, 'slice')],
      assignments: [assign('f', 'r', 4, ['row']), assign('f', 'lo', 5, ['start'])],
    }
    expect(deriveIndexBindings(facts).slice(2)).toEqual([
      { func: 'f', index: 'row', array: 'grid', line: 4, kind: 'index', dim: 0 },
      { func: 'f', index: 'start', array: 'arr', line: 5, kind: 'slice' },
    ])
  })
})
