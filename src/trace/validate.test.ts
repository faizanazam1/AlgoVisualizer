// validateTrace accepts and rejects the optional notice field (ticket 47).
import { describe, expect, it } from 'vitest'
import { loadFixture } from '../testing/fixtures'
import { validateTrace } from './validate'

function withNotice(notice: unknown): unknown {
  return { ...loadFixture('recursion_caught_lambda'), notice }
}

describe('validateTrace: notice', () => {
  it('accepts the TracingStopped notice from the fixture', () => {
    expect(validateTrace(loadFixture('recursion_caught_lambda'))).toEqual([])
  })

  it('accepts a Trace without a notice', () => {
    expect(validateTrace(loadFixture('caught_exception'))).toEqual([])
  })

  it('rejects another notice type', () => {
    expect(validateTrace(withNotice({ type: 'Other', line: 3 }))).toEqual([
      'trace.notice.type: expected "TracingStopped"',
    ])
  })

  it('rejects a line that is not a positive integer', () => {
    expect(validateTrace(withNotice({ type: 'TracingStopped', line: 0 }))).toEqual([
      'trace.notice.line: expected an integer >= 1',
    ])
  })

  it('rejects an unknown key in the notice', () => {
    expect(validateTrace(withNotice({ type: 'TracingStopped', line: 3, msg: 'x' }))).toEqual([
      'trace.notice: unknown key "msg"',
    ])
  })

  it('rejects a notice that is not an object', () => {
    expect(validateTrace(withNotice('TracingStopped'))).toEqual(['trace.notice: expected a notice (an object)'])
  })
})
