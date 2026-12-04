import { describe, expect, it } from 'vitest'
import type { Value } from '../trace/types'
import { formatValue, pyString } from './format'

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

describe('formatValue', () => {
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
