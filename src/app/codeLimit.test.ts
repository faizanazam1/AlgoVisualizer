import { describe, expect, it } from 'vitest'
import { MAX_CODE_CHARS, MAX_CODE_LINES, codeLimitMessage } from './codeLimit'

// The same numbers and counting as tracer/algoviz_tracer/entry.py (len(code.splitlines()) and len(code)).
describe('codeLimitMessage', () => {
  it('has the limits from DESIGN.md section 9', () => {
    expect(MAX_CODE_LINES).toBe(300)
    expect(MAX_CODE_CHARS).toBe(15_000)
  })

  it('allows 300 lines and rejects 301 with the message the page shows', () => {
    expect(codeLimitMessage('x = 1\n'.repeat(300))).toBeNull()
    expect(codeLimitMessage('x = 1\n'.repeat(301))).toBe('Code is 301 lines; the limit is 300.')
  })

  it('counts lines as Python splitlines does: a trailing line break does not start a new line', () => {
    expect(codeLimitMessage('')).toBeNull()
    expect(codeLimitMessage('a')).toBeNull()
    expect(codeLimitMessage('a\n')).toBeNull()
    expect(codeLimitMessage('a\n\n')).toBeNull()
    expect(codeLimitMessage('a\r\nb\r\n')).toBeNull()
  })

  it('allows 15,000 characters and rejects more', () => {
    expect(codeLimitMessage('a'.repeat(15_000))).toBeNull()
    expect(codeLimitMessage('a'.repeat(15_001))).toBe('Code is 15001 characters; the limit is 15000.')
  })

  it('counts code points, not UTF-16 units, as Python does', () => {
    expect(codeLimitMessage('😀'.repeat(15_000))).toBeNull()
  })
})
