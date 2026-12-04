// The code-size limit, checked in TypeScript before Run so that Run is disabled without a round-trip
// (DESIGN.md section 9; ticket 08). The numbers and the counting match tracer/algoviz_tracer/entry.py.

export const MAX_CODE_LINES = 300
export const MAX_CODE_CHARS = 15_000

// Python's str.splitlines() line breaks (a trailing line break does not start a new line).
const LINE_BREAK = new RegExp('\\r\\n|[\\n\\r\\v\\f\\x1c-\\x1e\\x85\\u2028\\u2029]')

// Why the code is over the size limits, or null when it is within them. Lengths count code points, as Python's len does.
export function codeLimitMessage(code: string): string | null {
  const parts = code === '' ? [] : code.split(LINE_BREAK)
  const lines = parts.length > 0 && parts[parts.length - 1] === '' ? parts.length - 1 : parts.length
  if (lines > MAX_CODE_LINES) return `Code is ${lines} lines; the limit is ${MAX_CODE_LINES}.`
  const chars = Array.from(code).length
  if (chars > MAX_CODE_CHARS) return `Code is ${chars} characters; the limit is ${MAX_CODE_CHARS}.`
  return null
}
