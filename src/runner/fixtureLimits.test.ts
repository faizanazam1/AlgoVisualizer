import { describe, expect, it } from 'vitest'
import { parseFixtureLimits } from './fixtureLimits'

describe('parseFixtureLimits', () => {
  it('returns no overrides when the first line is not the marker', () => {
    expect(parseFixtureLimits('x = 1\n# fixture-limits: max_steps=5\n')).toEqual({})
  })

  it('reads one or more Limits overrides from the first line', () => {
    expect(parseFixtureLimits('# fixture-limits: max_steps=50\nx = 1')).toEqual({ max_steps: 50 })
    expect(parseFixtureLimits('# fixture-limits: max_lines=2, max_steps = 7 \n')).toEqual({ max_lines: 2, max_steps: 7 })
  })

  it('rejects unknown keys and non-integer values the way make_fixtures.py does', () => {
    expect(() => parseFixtureLimits('# fixture-limits: max_widgets=3\n')).toThrow(/bad fixture-limits entry/)
    expect(() => parseFixtureLimits('# fixture-limits: max_steps=fifty\n')).toThrow(/expected an integer/)
    expect(() => parseFixtureLimits('# fixture-limits: max_steps\n')).toThrow(/bad fixture-limits entry/)
  })
})
