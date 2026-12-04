// Runtime shape check for a Trace (src/trace/types.ts). Hand-written: no schema library (ticket 05).
//
// validateTrace returns every problem found, each with the path to it, or an empty list when the
// value is a valid Trace. It is strict: a missing required field, an unknown key, or an unknown
// union tag is a problem, so a change in the tracer's output fails the fixtures test.

const EVENTS = ['line', 'return', 'exception']
const STATUSES = ['ok', 'error', 'step_limit', 'timeout', 'size_limit', 'code_too_large']
const VALUE_KINDS = ['prim', 'big', 'float', 'tuple', 'frozenset', 'opaque', 'ref']
const HEAP_TAGS = ['list', 'set', 'deque', 'dict', 'instance']
const INDEX_KINDS = ['index', 'slice']
const FLOAT_TAGS = ['nan', 'inf', '-inf']
const ID_KEY = /^[1-9][0-9]*$/
const BIG_INT = /^-?[0-9]+$/

type Obj = Record<string, unknown>

function isObj(x: unknown): x is Obj {
  return typeof x === 'object' && x !== null && !Array.isArray(x)
}

function isInt(x: unknown, min: number): x is number {
  return Number.isInteger(x) && (x as number) >= min
}

// Checks that `obj` has every required key and no key outside required + optional.
function checkKeys(obj: Obj, path: string, required: string[], optional: string[], out: string[]): void {
  for (const key of required) {
    if (!(key in obj)) out.push(`${path}: missing "${key}"`)
  }
  const allowed = new Set([...required, ...optional])
  for (const key of Object.keys(obj)) {
    if (!allowed.has(key)) out.push(`${path}: unknown key "${key}"`)
  }
}

// The expect* helpers stay silent for undefined: a missing key is reported once, by checkKeys on its parent.
// JSON has no undefined, so that is the only way a value can be undefined here.
// Each returns false (or does nothing) after reporting, so callers can skip the rest of a broken node.
function expectObj(x: unknown, path: string, what: string, out: string[]): x is Obj {
  if (isObj(x)) return true
  if (x !== undefined) out.push(`${path}: expected ${what} (an object)`)
  return false
}

function expectArray(x: unknown, path: string, out: string[]): x is unknown[] {
  if (Array.isArray(x)) return true
  if (x !== undefined) out.push(`${path}: expected an array`)
  return false
}

function expectString(x: unknown, path: string, out: string[]): void {
  if (typeof x !== 'string' && x !== undefined) out.push(`${path}: expected a string`)
}

function expectBool(x: unknown, path: string, out: string[]): void {
  if (typeof x !== 'boolean' && x !== undefined) out.push(`${path}: expected a boolean`)
}

function expectInt(x: unknown, path: string, min: number, out: string[]): void {
  if (x !== undefined && !isInt(x, min)) out.push(`${path}: expected an integer >= ${min}`)
}

function expectOneOf(x: unknown, path: string, allowed: string[], out: string[]): void {
  if (x !== undefined && (typeof x !== 'string' || !allowed.includes(x))) {
    out.push(`${path}: expected one of ${allowed.map((a) => JSON.stringify(a)).join(', ')}, got ${JSON.stringify(x)}`)
  }
}

// A union tag (k, t, event, status): reported as missing when absent, otherwise checked against the allowed tags.
function checkTag(obj: Obj, path: string, key: string, allowed: string[], out: string[]): void {
  if (key in obj) expectOneOf(obj[key], `${path}.${key}`, allowed, out)
  else out.push(`${path}: missing "${key}"`)
}

// Optional `truncated` counts: present only when something was dropped, so always >= 1.
function checkOptionalTruncated(obj: Obj, path: string, out: string[]): void {
  if ('truncated' in obj) expectInt(obj.truncated, `${path}.truncated`, 1, out)
}

export function validateValue(x: unknown, path: string, out: string[] = []): string[] {
  if (!expectObj(x, path, 'a Value', out)) return out
  const kind = x.k
  switch (kind) {
    case 'prim':
      checkKeys(x, path, ['k', 'v'], ['truncated'], out)
      if ('v' in x && !(x.v === null || typeof x.v === 'string' || typeof x.v === 'boolean' || typeof x.v === 'number')) {
        out.push(`${path}.v: expected a number, string, boolean or null`)
      } else if (typeof x.v === 'number' && !Number.isFinite(x.v)) {
        out.push(`${path}.v: a prim number must be finite (nan and infinities are tagged floats)`)
      }
      checkOptionalTruncated(x, path, out)
      break
    case 'big':
      checkKeys(x, path, ['k', 'v'], [], out)
      if ('v' in x && (typeof x.v !== 'string' || !BIG_INT.test(x.v))) out.push(`${path}.v: expected decimal integer text`)
      break
    case 'float':
      checkKeys(x, path, ['k', 'v'], [], out)
      if (typeof x.v === 'number') {
        if (!Number.isFinite(x.v)) out.push(`${path}.v: a finite float is a number; nan and infinities are tags`)
      } else {
        expectOneOf(x.v, `${path}.v`, FLOAT_TAGS, out)
      }
      break
    case 'tuple':
    case 'frozenset':
      checkKeys(x, path, ['k', 'items'], ['truncated'], out)
      if ('items' in x && expectArray(x.items, `${path}.items`, out)) {
        x.items.forEach((item, i) => validateValue(item, `${path}.items[${i}]`, out))
      }
      checkOptionalTruncated(x, path, out)
      break
    case 'opaque':
      checkKeys(x, path, ['k', 'repr'], ['truncated'], out)
      expectString(x.repr, `${path}.repr`, out)
      checkOptionalTruncated(x, path, out)
      break
    case 'ref':
      checkKeys(x, path, ['k', 'id'], [], out)
      expectInt(x.id, `${path}.id`, 1, out)
      break
    default:
      checkTag(x, path, 'k', VALUE_KINDS, out)
  }
  return out
}

function validateHeapObj(x: unknown, path: string, out: string[]): void {
  if (!expectObj(x, path, 'a HeapObj', out)) return
  const tag = x.t
  switch (tag) {
    case 'list':
    case 'set':
    case 'deque':
      checkKeys(x, path, ['t', 'items'], ['truncated'], out)
      if ('items' in x && expectArray(x.items, `${path}.items`, out)) {
        x.items.forEach((item, i) => validateValue(item, `${path}.items[${i}]`, out))
      }
      checkOptionalTruncated(x, path, out)
      break
    case 'dict':
      checkKeys(x, path, ['t', 'entries'], ['cls', 'truncated'], out)
      if ('cls' in x) expectString(x.cls, `${path}.cls`, out)
      if ('entries' in x && expectArray(x.entries, `${path}.entries`, out)) {
        x.entries.forEach((entry, i) => {
          const at = `${path}.entries[${i}]`
          if (!Array.isArray(entry) || entry.length !== 2) {
            out.push(`${at}: expected a [key, value] pair`)
            return
          }
          validateValue(entry[0], `${at}[0]`, out)
          validateValue(entry[1], `${at}[1]`, out)
        })
      }
      checkOptionalTruncated(x, path, out)
      break
    case 'instance':
      checkKeys(x, path, ['t', 'cls', 'attrs'], [], out)
      expectString(x.cls, `${path}.cls`, out)
      if ('attrs' in x) {
        if (!expectObj(x.attrs, `${path}.attrs`, 'an attribute map', out)) break
        for (const [name, value] of Object.entries(x.attrs)) validateValue(value, `${path}.attrs.${name}`, out)
      }
      break
    default:
      checkTag(x, path, 't', HEAP_TAGS, out)
  }
}

function validateFrame(x: unknown, path: string, out: string[]): void {
  if (!expectObj(x, path, 'a Frame', out)) return
  checkKeys(x, path, ['id', 'func', 'params', 'line', 'locals'], [], out)
  expectInt(x.id, `${path}.id`, 1, out)
  expectString(x.func, `${path}.func`, out)
  if ('params' in x && expectArray(x.params, `${path}.params`, out)) {
    x.params.forEach((name, i) => expectString(name, `${path}.params[${i}]`, out))
  }
  expectInt(x.line, `${path}.line`, 1, out)
  if ('locals' in x) {
    if (!expectObj(x.locals, `${path}.locals`, 'a locals map', out)) return
    for (const [name, value] of Object.entries(x.locals)) validateValue(value, `${path}.locals.${name}`, out)
  }
}

// Keys of frameDelta and heapDelta are integer ids as JSON strings. A frame's own id must match its key.
function validateFrameDelta(x: unknown, path: string, out: string[]): void {
  if (!expectObj(x, path, 'a frameDelta map', out)) return
  for (const [key, frame] of Object.entries(x)) {
    const at = `${path}[${JSON.stringify(key)}]`
    if (!ID_KEY.test(key)) {
      out.push(`${at}: key must be a positive integer id`)
      continue
    }
    validateFrame(frame, at, out)
    if (isObj(frame) && frame.id !== Number(key)) out.push(`${at}: id ${String(frame.id)} does not match its key`)
  }
}

function validateHeapDelta(x: unknown, path: string, out: string[]): void {
  if (!expectObj(x, path, 'a heapDelta map', out)) return
  for (const [key, obj] of Object.entries(x)) {
    const at = `${path}[${JSON.stringify(key)}]`
    if (!ID_KEY.test(key)) out.push(`${at}: key must be a positive integer id`)
    validateHeapObj(obj, at, out)
  }
}

function validateStep(x: unknown, path: string, out: string[]): void {
  if (!expectObj(x, path, 'a Step', out)) return
  checkKeys(x, path, ['event', 'line', 'stack', 'frameDelta', 'heapDelta'],
    ['returnValue', 'exception', 'stdoutDelta', 'truncated'], out)
  expectOneOf(x.event, `${path}.event`, EVENTS, out)
  expectInt(x.line, `${path}.line`, 1, out)
  if ('stack' in x && expectArray(x.stack, `${path}.stack`, out)) {
    x.stack.forEach((id, i) => expectInt(id, `${path}.stack[${i}]`, 1, out))
  }
  if ('frameDelta' in x) validateFrameDelta(x.frameDelta, `${path}.frameDelta`, out)
  if ('heapDelta' in x) validateHeapDelta(x.heapDelta, `${path}.heapDelta`, out)
  if ('returnValue' in x) validateValue(x.returnValue, `${path}.returnValue`, out)
  if ('exception' in x && expectObj(x.exception, `${path}.exception`, 'an exception', out)) {
    checkKeys(x.exception, `${path}.exception`, ['type', 'msg', 'caught'], ['truncated'], out)
    expectString(x.exception.type, `${path}.exception.type`, out)
    expectString(x.exception.msg, `${path}.exception.msg`, out)
    expectBool(x.exception.caught, `${path}.exception.caught`, out)
    if ('truncated' in x.exception) expectInt(x.exception.truncated, `${path}.exception.truncated`, 1, out)
  }
  if ('stdoutDelta' in x) expectString(x.stdoutDelta, `${path}.stdoutDelta`, out)
  if ('truncated' in x && x.truncated !== true) out.push(`${path}.truncated: expected the literal true`)
}

// An IndexExpr (types.ts): a tree of name, int, unary and bin nodes, or other.
function validateIndexExpr(x: unknown, path: string, out: string[]): void {
  if (!expectObj(x, path, 'an index expression', out)) return
  if (x.k === 'name') {
    checkKeys(x, path, ['k', 'id'], [], out)
    expectString(x.id, `${path}.id`, out)
  } else if (x.k === 'int') {
    checkKeys(x, path, ['k', 'v'], [], out)
    expectInt(x.v, `${path}.v`, Number.MIN_SAFE_INTEGER, out)
  } else if (x.k === 'unary') {
    checkKeys(x, path, ['k', 'op', 'operand'], [], out)
    expectString(x.op, `${path}.op`, out)
    validateIndexExpr(x.operand, `${path}.operand`, out)
  } else if (x.k === 'bin') {
    checkKeys(x, path, ['k', 'op', 'left', 'right'], [], out)
    expectString(x.op, `${path}.op`, out)
    validateIndexExpr(x.left, `${path}.left`, out)
    validateIndexExpr(x.right, `${path}.right`, out)
  } else if (x.k === 'other') {
    checkKeys(x, path, ['k'], [], out)
  } else {
    out.push(`${path}.k: expected name, int, unary, bin or other`)
  }
}

function validateHints(x: unknown, path: string, out: string[]): void {
  if (!expectObj(x, path, 'StaticHints', out)) return
  checkKeys(x, path, ['indexBindings', 'subscripts', 'usage', 'assignments', 'magic', 'entry'], ['forLoops'], out)

  if ('indexBindings' in x && expectArray(x.indexBindings, `${path}.indexBindings`, out)) {
    x.indexBindings.forEach((b, i) => {
      const at = `${path}.indexBindings[${i}]`
      if (!expectObj(b, at, 'an index binding', out)) return
      checkKeys(b, at, ['func', 'index', 'array', 'line', 'kind'], ['dim'], out)
      expectString(b.func, `${at}.func`, out)
      expectString(b.index, `${at}.index`, out)
      expectString(b.array, `${at}.array`, out)
      expectInt(b.line, `${at}.line`, 1, out)
      expectOneOf(b.kind, `${at}.kind`, INDEX_KINDS, out)
      if ('dim' in b) expectInt(b.dim, `${at}.dim`, 0, out)
    })
  }
  if ('subscripts' in x && expectArray(x.subscripts, `${path}.subscripts`, out)) {
    x.subscripts.forEach((f, i) => {
      const at = `${path}.subscripts[${i}]`
      if (!expectObj(f, at, 'a subscript fact', out)) return
      checkKeys(f, at, ['func', 'array', 'line', 'kind'], ['dim', 'index', 'lower', 'upper', 'stepped', 'chain'], out)
      if ('chain' in f && expectArray(f.chain, `${at}.chain`, out)) f.chain.forEach((e, j) => validateIndexExpr(e, `${at}.chain[${j}]`, out))
      expectString(f.func, `${at}.func`, out)
      expectString(f.array, `${at}.array`, out)
      expectInt(f.line, `${at}.line`, 1, out)
      expectOneOf(f.kind, `${at}.kind`, INDEX_KINDS, out)
      if ('dim' in f) expectInt(f.dim, `${at}.dim`, 0, out)
      if ('index' in f) validateIndexExpr(f.index, `${at}.index`, out)
      if ('lower' in f) validateIndexExpr(f.lower, `${at}.lower`, out)
      if ('upper' in f) validateIndexExpr(f.upper, `${at}.upper`, out)
      if ('stepped' in f && f.stepped !== true) out.push(`${at}.stepped: expected the literal true`)
    })
  }
  if ('assignments' in x && expectArray(x.assignments, `${path}.assignments`, out)) {
    x.assignments.forEach((a, i) => {
      const at = `${path}.assignments[${i}]`
      if (!expectObj(a, at, 'an assignment fact', out)) return
      checkKeys(a, at, ['func', 'target', 'line', 'names'], [], out)
      expectString(a.func, `${at}.func`, out)
      expectString(a.target, `${at}.target`, out)
      expectInt(a.line, `${at}.line`, 1, out)
      if ('names' in a && expectArray(a.names, `${at}.names`, out)) {
        a.names.forEach((name, j) => expectString(name, `${at}.names[${j}]`, out))
      }
    })
  }
  if ('usage' in x && expectArray(x.usage, `${path}.usage`, out)) {
    x.usage.forEach((u, i) => {
      const at = `${path}.usage[${i}]`
      if (!expectObj(u, at, 'a usage fact', out)) return
      checkKeys(u, at, ['func', 'var', 'ops'], [], out)
      expectString(u.func, `${at}.func`, out)
      expectString(u.var, `${at}.var`, out)
      if ('ops' in u && expectArray(u.ops, `${at}.ops`, out)) {
        u.ops.forEach((op, j) => expectString(op, `${at}.ops[${j}]`, out))
      }
    })
  }
  if ('magic' in x && expectArray(x.magic, `${path}.magic`, out)) {
    x.magic.forEach((m, i) => {
      const at = `${path}.magic[${i}]`
      if (!expectObj(m, at, 'a magic comment fact', out)) return
      checkKeys(m, at, ['var', 'view', 'line', 'func'], [], out)
      expectString(m.var, `${at}.var`, out)
      expectString(m.view, `${at}.view`, out)
      expectInt(m.line, `${at}.line`, 1, out)
      if (m.func !== null) expectString(m.func, `${at}.func`, out)
    })
  }
  if ('entry' in x && expectArray(x.entry, `${path}.entry`, out)) {
    x.entry.forEach((e, i) => {
      const at = `${path}.entry[${i}]`
      if (!expectObj(e, at, 'an entry candidate', out)) return
      checkKeys(e, at, ['func', 'params', 'kinds', 'line'], ['cls'], out)
      expectString(e.func, `${at}.func`, out)
      if ('cls' in e) expectString(e.cls, `${at}.cls`, out)
      expectInt(e.line, `${at}.line`, 1, out)
      if ('params' in e && expectArray(e.params, `${at}.params`, out)) {
        e.params.forEach((param, j) => {
          const pat = `${at}.params[${j}]`
          if (!expectObj(param, pat, 'a parameter', out)) return
          checkKeys(param, pat, ['name'], ['hint'], out)
          expectString(param.name, `${pat}.name`, out)
          if ('hint' in param) expectString(param.hint, `${pat}.hint`, out)
        })
      }
      if ('kinds' in e && expectArray(e.kinds, `${at}.kinds`, out)) {
        e.kinds.forEach((kind, j) => {
          if (!PARAM_KINDS.includes(kind as string)) {
            out.push(`${at}.kinds[${j}]: expected positional, varargs, kwonly or varkw`)
          }
        })
        if ('params' in e && Array.isArray(e.params) && e.params.length !== e.kinds.length) {
          out.push(`${at}.kinds: expected one kind per parameter (${e.params.length})`)
        }
      }
    })
  }
  if ('forLoops' in x && expectArray(x.forLoops, `${path}.forLoops`, out)) {
    x.forLoops.forEach((loop, i) => validateForLoop(loop, `${path}.forLoops[${i}]`, out))
  }
}

function validateForLoop(x: unknown, path: string, out: string[]): void {
  if (!expectObj(x, path, 'a for loop fact', out)) return
  checkKeys(x, path, ['func', 'line', 'endLine', 'target', 'iter'], [], out)
  expectString(x.func, `${path}.func`, out)
  expectInt(x.line, `${path}.line`, 1, out)
  expectInt(x.endLine, `${path}.endLine`, 1, out)
  expectString(x.target, `${path}.target`, out)
  if (!expectObj(x.iter, `${path}.iter`, 'a loop iterable', out)) return
  const iter = x.iter
  if (iter.kind === 'subscript') {
    checkKeys(iter, `${path}.iter`, ['kind', 'base', 'index'], [], out)
    expectString(iter.base, `${path}.iter.base`, out)
    expectString(iter.index, `${path}.iter.index`, out)
  } else if (iter.kind === 'attr') {
    checkKeys(iter, `${path}.iter`, ['kind', 'base', 'attr'], [], out)
    expectString(iter.base, `${path}.iter.base`, out)
    expectString(iter.attr, `${path}.iter.attr`, out)
  } else if (iter.kind === 'name') {
    checkKeys(iter, `${path}.iter`, ['kind', 'name'], [], out)
    expectString(iter.name, `${path}.iter.name`, out)
  } else {
    out.push(`${path}.iter.kind: expected subscript, attr or name`)
  }
}

const PARAM_KINDS: readonly string[] = ['positional', 'varargs', 'kwonly', 'varkw']

// Returns every problem in x as a message with its path, or [] when x is a valid Trace.
export function validateTrace(x: unknown): string[] {
  const out: string[] = []
  if (!expectObj(x, 'trace', 'a Trace', out)) return out
  checkKeys(x, 'trace', ['code', 'steps', 'status', 'hints'], ['error', 'notice'], out)
  expectString(x.code, 'trace.code', out)
  expectOneOf(x.status, 'trace.status', STATUSES, out)
  if ('steps' in x && expectArray(x.steps, 'trace.steps', out)) {
    x.steps.forEach((step, i) => validateStep(step, `trace.steps[${i}]`, out))
  }
  if ('error' in x && expectObj(x.error, 'trace.error', 'an error', out)) {
    checkKeys(x.error, 'trace.error', ['type', 'msg', 'line'], ['truncated'], out)
    expectString(x.error.type, 'trace.error.type', out)
    expectString(x.error.msg, 'trace.error.msg', out)
    expectInt(x.error.line, 'trace.error.line', 1, out)
    if ('truncated' in x.error) expectInt(x.error.truncated, 'trace.error.truncated', 1, out)
  }
  if ('notice' in x && expectObj(x.notice, 'trace.notice', 'a notice', out)) {
    checkKeys(x.notice, 'trace.notice', ['type', 'line'], [], out)
    if ('type' in x.notice && x.notice.type !== 'TracingStopped') out.push('trace.notice.type: expected "TracingStopped"')
    expectInt(x.notice.line, 'trace.notice.line', 1, out)
  }
  if ('hints' in x) validateHints(x.hints, 'trace.hints', out)
  return out
}
