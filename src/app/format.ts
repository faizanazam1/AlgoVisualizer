// Python-like text for inline values (ticket 08; DESIGN.md section 5). Refs are not formatted here: the Value
// strip leaves them out and the call stack names their type (see scene.ts).
import type { Prim, Value } from '../trace/types'

// A Python str repr: single quotes unless the text has a single quote and no double quote.
export function pyString(text: string): string {
  const quote = text.includes("'") && !text.includes('"') ? '"' : "'"
  let out = ''
  for (const ch of text) {
    if (ch === '\\') out += '\\\\'
    else if (ch === '\n') out += '\\n'
    else if (ch === '\r') out += '\\r'
    else if (ch === '\t') out += '\\t'
    else if (ch === quote) out += `\\${quote}`
    else out += ch
  }
  return quote + out + quote
}

// A Python float repr: the shortest digits that round-trip, a ".0" on whole numbers, and exponent form
// (1e+16, 1e-05) outside 1e-4 <= |x| < 1e16, as Python's repr does (ticket 08).
export function pyFloat(v: number): string {
  if (Number.isNaN(v)) return 'nan'
  if (v === Infinity) return 'inf'
  if (v === -Infinity) return '-inf'
  if (v === 0) return Object.is(v, -0) ? '-0.0' : '0.0'
  const abs = Math.abs(v)
  if (abs >= 1e16 || abs < 1e-4) {
    const [mantissa, exponent = '0'] = v.toExponential().split('e')
    const e = Number(exponent)
    return `${mantissa}e${e < 0 ? '-' : '+'}${String(Math.abs(e)).padStart(2, '0')}`
  }
  const text = String(v)
  return Number.isInteger(v) ? `${text}.0` : text
}

function primText(v: Prim): string {
  if (v === null) return 'None'
  if (v === true) return 'True'
  if (v === false) return 'False'
  if (typeof v === 'string') return pyString(v)
  return String(v)
}

// `…+N` after the visible part, the way the Value strip shows a truncated value (DESIGN.md section 9).
function more(n: number | undefined): string {
  return n === undefined ? '' : `…+${n}`
}

// The text of an inline value. A ref inside a tuple or frozenset shows as "…" (its object is not inline).
export function formatValue(value: Value): string {
  switch (value.k) {
    case 'prim': {
      if (value.truncated === undefined || typeof value.v !== 'string') return primText(value.v)
      // The marker goes inside the quotes: 'abc…+5'.
      const shown = pyString(value.v)
      return shown.slice(0, -1) + more(value.truncated) + shown.slice(-1)
    }
    case 'big':
      return value.v
    case 'float':
      return typeof value.v === 'number' ? pyFloat(value.v) : value.v
    case 'tuple': {
      const items = value.items.map(formatValue)
      if (value.truncated !== undefined) items.push(more(value.truncated))
      if (items.length === 0) return '()'
      if (items.length === 1 && value.truncated === undefined) return `(${items[0]},)`
      return `(${items.join(', ')})`
    }
    case 'frozenset': {
      const items = value.items.map(formatValue)
      if (value.truncated !== undefined) items.push(more(value.truncated))
      return items.length === 0 ? 'frozenset()' : `frozenset({${items.join(', ')}})`
    }
    case 'opaque':
      return `${value.repr}${more(value.truncated)}`
    case 'ref':
      return '…'
  }
}
