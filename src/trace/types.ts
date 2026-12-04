// The Trace as the tracer emits it (tracer/algoviz_tracer; DESIGN.md section 4; ticket 05).
// These types must match what the tracer emits. src/trace/validate.ts checks a parsed Trace against them at runtime,
// and the golden fixtures in fixtures/traces are checked in src/trace/fixtures.test.ts.
//
// JSON facts that matter here:
// - Maps keyed by integer ids (frameDelta, heapDelta) arrive as objects with string keys ("1", "2").
//   They are typed as Record<string, ...>; the ids in `stack` and `ref` are numbers.
// - Optional fields are absent, never null.

export type Prim = number | string | boolean | null

// Immutable values are inline; objects are refs into heapDelta (D29).
export type Value =
  | { k: 'prim'; v: Prim; truncated?: number }          // truncated: characters dropped from a long string
  | { k: 'big'; v: string }                             // int beyond ±2^53, as decimal text
  | { k: 'float'; v: number | 'nan' | 'inf' | '-inf' }  // every Python float; finite ones are numbers (ticket 08)
  | { k: 'tuple'; items: Value[]; truncated?: number }  // first 200 items kept; truncated: items dropped
  | { k: 'frozenset'; items: Value[]; truncated?: number }
  | { k: 'opaque'; repr: string; truncated?: number }   // bytes, functions, anything unsupported; repr capped at 200 chars
  | { k: 'ref'; id: number }

export type HeapObj =
  | { t: 'list' | 'set' | 'deque'; items: Value[]; truncated?: number }
  | { t: 'dict'; cls?: string; entries: [Value, Value][]; truncated?: number } // cls: "Counter", "defaultdict", ...
  | { t: 'instance'; cls: string; attrs: Record<string, Value> }

// func: the qualified name without "<locals>" ("<module>", "twoSum", "Solution.twoSum", "outer.inner").
// params: parameter names in signature order (positional, *args, keyword-only, **kwargs); [] for <module> (ticket 08).
export interface Frame {
  id: number
  func: string
  params: string[]
  line: number
  locals: Record<string, Value>
}

export type StepEvent = 'line' | 'return' | 'exception'

export interface Step {
  event: StepEvent
  line: number
  stack: number[]                          // Frame ids, innermost last
  frameDelta: Record<string, Frame>        // only Frames new or changed since the previous Step (D54)
  heapDelta: Record<string, HeapObj>       // only heap objects changed since the previous Step
  returnValue?: Value
  exception?: { type: string; msg: string; caught: boolean; truncated?: number } // truncated: characters cut from msg (ticket 35)
  stdoutDelta?: string
  truncated?: true                         // some heapDelta objects were dropped by the per-Step cap (DESIGN.md section 9)
}

// 'timeout' is set by the worker's watchdog (ticket 07), not by the tracer.
export type TraceStatus = 'ok' | 'error' | 'step_limit' | 'timeout' | 'size_limit' | 'code_too_large'

export interface TraceError {
  type: string
  msg: string                              // capped at 200 characters; truncated counts the characters cut
  truncated?: number
  line: number
}

// An index expression as the source wrote it (ticket 12): names, integer constants, unary and binary operators.
// Anything else is "other". TypeScript evaluates only the arithmetic it allows (labels.ts).
export type IndexExpr =
  | { k: 'name'; id: string }
  | { k: 'int'; v: number }
  | { k: 'unary'; op: string; operand: IndexExpr }
  | { k: 'bin'; op: string; left: IndexExpr; right: IndexExpr }
  | { k: 'other' }

// Facts from one AST pass over the user's code (ticket 03; ADR-0003). Never interpretations.
export interface StaticHints {
  indexBindings: {
    func: string
    index: string
    array: string
    line: number
    kind: 'index' | 'slice'
    dim?: number
  }[]
  // Every read (Load context) of a named array, with its index, or its slice bounds (ticket 12). An omitted bound
  // is absent; `stepped` is set for a slice with a step. dim is set only in a chain of 2+ subscripts, as above.
  subscripts: {
    func: string
    array: string
    line: number
    kind: 'index' | 'slice'
    dim?: number
    index?: IndexExpr
    lower?: IndexExpr
    upper?: IndexExpr
    stepped?: true
    // Only in a chain of 2+ subscripts whose outermost level is read: every level's index, outermost first (ticket 21).
    chain?: IndexExpr[]
  }[]
  usage: { func: string; var: string; ops: string[] }[]
  // Assignments to plain names, one per (function, target, line): the names the value uses, in first-seen order
  // (ticket 14; DESIGN.md section 6, D57). `a, b = x, y` pairs each target with its own value.
  assignments: { func: string; target: string; line: number; names: string[] }[]
  // `func` is the function that encloses the comment (ticket 37), named as a Frame's func; null at module level.
  magic: { var: string; view: string; line: number; func: string | null }[]
  // kinds runs parallel to params: how each parameter is declared (ticket 33). The Call stub passes no argument
  // for "varargs" and "varkw", and passes "kwonly" by keyword.
  entry: {
    func: string
    cls?: string
    params: { name: string; hint?: string }[]
    kinds: ParamKind[]
    line: number
  }[]
  // `for` loops over a plain name (ticket 66; DESIGN.md section 7). `line` is the header, `endLine` the last line of the body.
  // Optional: traces recorded before ticket 66 have none. The iterable is `X[Y]`, `X.attr` or a bare name.
  forLoops?: ForLoop[]
}

export type LoopIter =
  | { kind: 'subscript'; base: string; index: string }
  | { kind: 'attr'; base: string; attr: string }
  | { kind: 'name'; name: string }

export interface ForLoop {
  func: string
  line: number
  endLine: number
  target: string
  iter: LoopIter
}

export type ParamKind = 'positional' | 'varargs' | 'kwonly' | 'varkw'

// Set when tracing was switched off before the code finished, after a RecursionError was caught (ticket 47): the
// code after `line` ran, but no Steps were recorded for it. `line` is the line of the last Step recorded.
export interface TraceNotice {
  type: 'TracingStopped'
  line: number
}

export interface Trace {
  code: string
  steps: Step[]
  status: TraceStatus
  error?: TraceError
  notice?: TraceNotice
  hints: StaticHints
}
