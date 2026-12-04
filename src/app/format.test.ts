import { describe, expect, it } from 'vitest'
import type { Value } from '../trace/types'
import { formatValue, pyFloat, pyString } from './format'

const prim = (v: string | number | boolean | null, truncated?: number): Value =>
  truncated === undefined ? { k: 'prim', v } : { k: 'prim', v, truncated }

describe('pyString', () => {
  it('uses single quotes, or double quotes when the text has a single quote and no double quote', () => {
    expect(pyString('algo')).toBe("'algo'")
    expect(pyString("it's")).toBe(`"it's"`)
    expect(pyString(`a"b'c`)).toBe(`'a"b\\'c'`)
  })
  it('escapes backslashes and line breaks', () => {
    expect(pyString('a\\b\nc\td')).toBe("'a\\\\b\\nc\\td'")
  })
})

describe('pyFloat', () => {
  it('keeps the point zero on whole numbers, as Python does', () => {
    expect(pyFloat(2)).toBe('2.0')
    expect(pyFloat(-3)).toBe('-3.0')
    expect(pyFloat(1e15)).toBe('1000000000000000.0')
    expect(pyFloat(0)).toBe('0.0')
    expect(pyFloat(-0)).toBe('-0.0')
  })
  it('uses the shortest round-trip digits', () => {
    expect(pyFloat(2.5)).toBe('2.5')
    expect(pyFloat(0.1)).toBe('0.1')
    expect(pyFloat(1 / 3)).toBe('0.3333333333333333')
  })
  it('switches to exponent form outside 1e-4 <= |x| < 1e16, with a signed two-digit exponent', () => {
    expect(pyFloat(1e16)).toBe('1e+16')
    expect(pyFloat(1.5e16)).toBe('1.5e+16')
    expect(pyFloat(1e300)).toBe('1e+300')
    expect(pyFloat(0.0001)).toBe('0.0001')
    expect(pyFloat(0.00001)).toBe('1e-05')
    expect(pyFloat(1.5e-7)).toBe('1.5e-07')
  })
  it('nan and infinities by name', () => {
    expect(pyFloat(NaN)).toBe('nan')
    expect(pyFloat(Infinity)).toBe('inf')
    expect(pyFloat(-Infinity)).toBe('-inf')
  })
})

describe('formatValue', () => {
  it('shows a float with its point zero, even though the JSON number is 2', () => {
    expect(formatValue({ k: 'float', v: 2 })).toBe('2.0')
    expect(formatValue({ k: 'float', v: 2.5 })).toBe('2.5')
  })

  it('shows primitives the way Python does', () => {
    expect(formatValue(prim(2.5))).toBe('2.5')
    expect(formatValue(prim(3))).toBe('3')
    expect(formatValue(prim(true))).toBe('True')
    expect(formatValue(prim(null))).toBe('None')
    expect(formatValue(prim('algo'))).toBe("'algo'")
    expect(formatValue(prim(''))).toBe("''")
  })

  it('shows big ints as their decimal text, and NaN and infinities by name', () => {
    expect(formatValue({ k: 'big', v: '1152921504606846976' })).toBe('1152921504606846976')
    expect(formatValue({ k: 'float', v: 'nan' })).toBe('nan')
    expect(formatValue({ k: 'float', v: 'inf' })).toBe('inf')
    expect(formatValue({ k: 'float', v: '-inf' })).toBe('-inf')
  })

  it('shows tuples and frozensets, including the one-item and empty forms', () => {
    expect(formatValue({ k: 'tuple', items: [] })).toBe('()')
    expect(formatValue({ k: 'tuple', items: [prim(1)] })).toBe('(1,)')
    expect(formatValue({ k: 'tuple', items: [prim(true), prim(null)] })).toBe('(True, None)')
    expect(formatValue({ k: 'frozenset', items: [] })).toBe('frozenset()')
    expect(formatValue({ k: 'frozenset', items: [prim(1), prim(2)] })).toBe('frozenset({1, 2})')
  })

  it('a ref inside an inline value shows as an ellipsis, since its object is not inline', () => {
    expect(formatValue({ k: 'tuple', items: [{ k: 'ref', id: 4 }, prim(2)] })).toBe('(…, 2)')
  })

  it('truncated values show …+N: after the items of a tuple, and inside the quotes of a string', () => {
    expect(formatValue({ k: 'tuple', items: [prim(1), prim(2)], truncated: 3 })).toBe('(1, 2, …+3)')
    expect(formatValue(prim('abc', 5))).toBe("'abc…+5'")
    expect(formatValue({ k: 'opaque', repr: "<built-in function len>", truncated: 2 })).toBe('<built-in function len>…+2')
  })

  it('opaque values show their repr', () => {
    expect(formatValue({ k: 'opaque', repr: 'b"\\x00"' })).toBe('b"\\x00"')
  })
})
