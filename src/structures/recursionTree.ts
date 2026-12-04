// The recursion tree (DESIGN.md sections 6, 7 and 10; D61, D62; ticket 18). Pure: it reads the Frames of the Trace and never
// runs user code.
//
// A call is a user Frame (`call` events are not Steps). One call per Frame id, in call order. A cache hit under `lru_cache`
// is never a Frame, so it is no call at all, which is what the Trace records. `<module>` is not a call, and neither is a
// constructor (`__init__`, D62): its calls attach to the nearest shown call below it.
//
// The model (`callsAt`) holds every call made up to a Step: its parent (the call below it on the stack when it was first
// seen), its arguments (its locals at its first Step), its status and, once it has returned, its return value. A call is
// `active` while it is on the stack, `returned` when its last Step on the stack was a `return`, and `raised` when it left
// the stack by an exception (or, at the end of an uncaught exception, when it was on the stack).
//
// The drawing (`recursionTreeAt`) has a budget of MAX_DRAWN_CALLS. The calls on the stack are the active path, and they
// are always open. Each other call with calls below it is opened level by level, shallowest first, while the drawing stays
// within the budget; a call that would take it past the budget stays closed, with a "+N" that stands for the N calls below
// it. The user opens or closes any call with that control (`toggled`, D62). A tree that fits the budget is drawn whole.
// Naive Fibonacci at n = 20 is therefore drawn as its active path and the shallowest finished calls, not as 21,891 nodes.
// The roots (the top-level calls) are always drawn.
import type { Step, Value } from '../trace/types'
import type { TraceStore } from '../trace/traceStore'
import { argumentText } from './frames'

// The most calls drawn by default, not counting the active path and the top-level calls (D62).
export const MAX_DRAWN_CALLS = 60

// Node box and spacing, in px. A slot is one leaf across; a level is one call down.
export const CALL_WIDTH = 168
export const CALL_HEIGHT = 48
const SLOT = 180
const LEVEL = 88
const PAD = 12

export type CallStatus = 'active' | 'returned' | 'raised'

// What the Trace says about one call (the facts behind callsAt), worked out once per Trace.
interface CallFact {
  readonly id: number
  readonly func: string
  readonly args: readonly { readonly name: string; readonly value: Value }[]
  readonly parent: number | null
  readonly first: number
  readonly children: number[]
  // Inclusive Step ranges in which the call is on the stack, in order.
  readonly runs: [number, number][]
  // The return value at each Step at which the call returned (a `return` Step whose innermost Frame is this call).
  readonly returns: Map<number, Value>
}

const indexes = new WeakMap<TraceStore, CallFact[]>()

// A constructor call, by the qualified name the tracer records (`TreeNode.__init__`) or the bare one.
export function isConstructor(func: string): boolean {
  return func === '__init__' || func.endsWith('.__init__')
}

function buildIndex(store: TraceStore): CallFact[] {
  const calls: CallFact[] = []
  const byId = new Map<number, CallFact>()
  const modules = new Set<number>()
  // Frame ids of constructor calls: they are not calls, so they never get a CallFact.
  const constructors = new Set<number>()
  // Frame id -> the Step its current run on the stack began.
  const open = new Map<number, number>()
  const steps = store.trace.steps
  steps.forEach((step: Step, k) => {
    const onStack = new Set(step.stack)
    for (const [id, start] of open) {
      if (onStack.has(id)) continue
      open.delete(id)
      byId.get(id)?.runs.push([start, k - 1])
    }
    step.stack.forEach((id, depth) => {
      if (!open.has(id)) open.set(id, k)
      if (byId.has(id) || modules.has(id) || constructors.has(id)) return
      const frame = step.frameDelta[id]
      if (!frame) return
      if (frame.func === '<module>') {
        modules.add(id)
        return
      }
      if (isConstructor(frame.func)) {
        constructors.add(id)
        return
      }
      // The parent is the nearest shown call below this one on the stack: <module> and constructors are skipped (D62).
      let parent: number | null = null
      for (let d = depth - 1; d >= 0 && parent === null; d--) {
        if (byId.has(step.stack[d])) parent = step.stack[d]
      }
      const fact: CallFact = {
        id,
        func: frame.func,
        args: frame.params.filter((name) => name in frame.locals).map((name) => ({ name, value: frame.locals[name] })),
        parent,
        first: k,
        children: [],
        runs: [],
        returns: new Map(),
      }
      byId.set(id, fact)
      calls.push(fact)
      if (parent !== null) byId.get(parent)!.children.push(id)
    })
    if (step.event === 'return' && step.stack.length > 0) {
      const innermost = byId.get(step.stack[step.stack.length - 1])
      if (innermost) innermost.returns.set(k, step.returnValue ?? { k: 'prim', v: null })
    }
  })
  for (const [id, start] of open) byId.get(id)?.runs.push([start, steps.length - 1])
  return calls
}

// The calls of a Trace in call order, worked out once per Trace.
function callFacts(store: TraceStore): CallFact[] {
  let calls = indexes.get(store)
  if (!calls) indexes.set(store, (calls = buildIndex(store)))
  return calls
}

// One call as it stands at a Step. `children` and `size` count only the calls made up to that Step.
export interface Call {
  readonly id: number
  readonly func: string
  readonly args: readonly { readonly name: string; readonly value: Value }[]
  readonly parent: number | null
  readonly children: readonly number[]
  readonly status: CallStatus
  readonly onStack: boolean
  // The return value, from the Step at which the call returned; null before that.
  readonly result: Value | null
  // This call and the calls below it, up to the Step.
  readonly size: number
}

// Every call made up to Step k, keyed by Frame id, in call order.
export function callsAt(store: TraceStore, k: number): Map<number, Call> {
  const step = store.trace.steps[k]
  const uncaught = step.exception?.caught === false
  // The call that returns at this Step is still on the stack in it, and is returned from this Step on.
  const returning = step.event === 'return' && step.stack.length > 0 ? step.stack[step.stack.length - 1] : null
  const live = callFacts(store).filter((call) => call.first <= k)
  const liveIds = new Set(live.map((call) => call.id))
  const sizes = new Map<number, number>()
  for (let i = live.length - 1; i >= 0; i--) {
    const call = live[i]
    let size = 1
    for (const id of call.children) if (liveIds.has(id)) size += sizes.get(id)!
    sizes.set(call.id, size)
  }
  const out = new Map<number, Call>()
  for (const call of live) {
    const onStack = call.runs.some(([start, end]) => start <= k && k <= end)
    let status: CallStatus
    let result: Value | null = null
    if (onStack && call.id === returning) {
      status = 'returned'
      result = step.returnValue ?? null
    } else if (onStack) {
      status = uncaught ? 'raised' : 'active'
    } else {
      // The last run ended before k: a `return` at its end means the call returned; otherwise it was unwound.
      const ended = call.runs.filter(([, end]) => end < k).pop()
      const value = ended === undefined ? undefined : call.returns.get(ended[1])
      status = value === undefined ? 'raised' : 'returned'
      result = value ?? null
    }
    out.set(call.id, {
      id: call.id,
      func: call.func,
      args: call.args,
      parent: call.parent,
      children: call.children.filter((id) => liveIds.has(id)),
      status,
      onStack,
      result,
      size: sizes.get(call.id)!,
    })
  }
  return out
}

// One drawn call.
export interface CallNodeScene {
  readonly id: number
  // The top-left corner, in px, inside the drawing.
  readonly x: number
  readonly y: number
  // `fib(n=20)`: the function and its arguments.
  readonly text: string
  // `→ 6765` once the call has returned; null otherwise.
  readonly result: string | null
  readonly status: CallStatus
  // On the stack at this Step: the active path from the outermost call to the current one.
  readonly onPath: boolean
  // The Selected Frame.
  readonly selected: boolean
  // Null for a call with no calls below it; otherwise whether those calls are drawn.
  readonly open: boolean | null
  // The calls below this one that are not drawn (0 when they are drawn).
  readonly hidden: number
}

export interface RecursionTreeScene {
  // The calls made up to this Step (drawn or not).
  readonly calls: number
  readonly nodes: readonly CallNodeScene[]
  readonly edges: readonly { readonly from: number; readonly to: number }[]
  readonly width: number
  readonly height: number
}

// Which calls with calls below them are open at this Step: the budget decides, shallowest first, and `flipped` (the user's
// choices) reverses a call's decision (D62). Only a call that is drawn is decided, so the walk starts at the roots.
function openCalls(calls: ReadonlyMap<number, Call>, flipped: ReadonlySet<number>): Map<number, boolean> {
  const open = new Map<number, boolean>()
  const queue = [...calls.values()].filter((call) => call.parent === null)
  let drawn = queue.length
  for (let i = 0; i < queue.length; i++) {
    const call = queue[i]
    if (call.children.length === 0) continue
    const fits = call.onStack || drawn + call.children.length <= MAX_DRAWN_CALLS
    const isOpen = fits !== flipped.has(call.id)
    open.set(call.id, isOpen)
    if (!isOpen) continue
    drawn += call.children.length
    for (const id of call.children) queue.push(calls.get(id)!)
  }
  return open
}

// The recursion tree at Step k. `selected` is the Selected Frame's id; `toggled` lists the calls whose default open or closed
// state the user has flipped (D62).
export function recursionTreeAt(store: TraceStore, k: number, selected: number | null, toggled: readonly number[] = []): RecursionTreeScene {
  const calls = callsAt(store, k)
  const heap = store.heapAt(k)
  const openOf = openCalls(calls, new Set(toggled))

  const nodes: CallNodeScene[] = []
  const edges: { from: number; to: number }[] = []
  let leaves = 0
  let levels = 0
  // Lays out `call` and the calls drawn below it; returns its position in slots, centred over its drawn children.
  const place = (call: Call, depth: number): number => {
    levels = Math.max(levels, depth + 1)
    const open = openOf.get(call.id) ?? null
    const drawn = open ? call.children : []
    let slot: number
    if (drawn.length === 0) {
      slot = leaves
      leaves += 1
    } else {
      const xs = drawn.map((id) => place(calls.get(id)!, depth + 1))
      slot = (xs[0] + xs[xs.length - 1]) / 2
      for (const id of drawn) edges.push({ from: call.id, to: id })
    }
    const args = call.args.map((arg) => `${arg.name}=${argumentText(arg.value, heap)}`).join(', ')
    nodes.push({
      id: call.id,
      x: PAD + slot * SLOT,
      y: PAD + depth * LEVEL,
      text: `${call.func}(${args})`,
      result: call.result === null ? null : `→ ${argumentText(call.result, heap)}`,
      status: call.status,
      onPath: call.onStack,
      selected: call.onStack && call.id === selected,
      open,
      hidden: open === false ? call.size - 1 : 0,
    })
    return slot
  }
  for (const call of calls.values()) if (call.parent === null) place(call, 0)
  return {
    calls: calls.size,
    nodes,
    edges,
    width: PAD * 2 + Math.max(leaves, 1) * SLOT - (SLOT - CALL_WIDTH),
    height: PAD * 2 + Math.max(levels, 1) * LEVEL - (LEVEL - CALL_HEIGHT),
  }
}

// The recursion tree before any run.
export const NO_RECURSION: RecursionTreeScene = { calls: 0, nodes: [], edges: [], width: 0, height: 0 }
