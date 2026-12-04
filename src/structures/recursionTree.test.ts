// The recursion tree (DESIGN.md sections 6 and 10; D61, D62; ticket 18), tested on golden Traces. Each test reads the model
// (callsAt) or the drawing (recursionTreeAt) at chosen Steps.
import { describe, expect, it } from 'vitest'
import { loadFixture } from '../testing/fixtures'
import { TraceStore } from '../trace/traceStore'
import { callsAt, MAX_DRAWN_CALLS, recursionTreeAt, type Call } from './recursionTree'

const store = (name: string) => new TraceStore(loadFixture(name))

// The argument `n` of a call, as a number (the fib programs take one int).
const nOf = (call: Call) => (call.args[0].value.k === 'prim' ? call.args[0].value.v : undefined)

describe('the model: one call per Frame, made up to the Step', () => {
  it('a call appears at its first Step, with its parent and its arguments', () => {
    const walk = store('frames_walk')
    expect([...callsAt(walk, 2).keys()]).toEqual([2])
    expect(callsAt(walk, 2).get(2)!.parent).toBeNull()
    const second = callsAt(walk, 5)
    expect([...second.keys()]).toEqual([2, 3])
    expect(second.get(3)!.parent).toBe(2)
    expect(second.get(2)!.children).toEqual([3])
    expect(second.get(3)!.args.map((arg) => arg.name)).toEqual(['nums', 'i', 'total'])
  })

  it('a call is active while on the stack and returned from its own return Step on', () => {
    const walk = store('frames_walk')
    expect(callsAt(walk, 12).get(5)).toMatchObject({ status: 'active', onStack: true, result: null })
    // Step 13 is the return of call 5, and the call is still on the stack in it.
    expect(callsAt(walk, 13).get(5)).toMatchObject({ status: 'returned', onStack: true, result: { k: 'prim', v: 15 } })
    // Step 14 is the return of call 4: call 5 has left the stack, and call 4 returns in this Step.
    expect(callsAt(walk, 14).get(5)).toMatchObject({ status: 'returned', onStack: false, result: { k: 'prim', v: 15 } })
    expect(callsAt(walk, 14).get(4)).toMatchObject({ status: 'returned', onStack: true, result: { k: 'prim', v: 15 } })
    // Step 15: call 4 has left the stack, and call 3 is the one returning.
    expect(callsAt(walk, 15).get(4)).toMatchObject({ status: 'returned', onStack: false })
    expect(callsAt(walk, 15).get(3)).toMatchObject({ status: 'returned', onStack: true })
  })

  it('the size of a call counts the calls below it up to the Step', () => {
    const walk = store('frames_walk')
    expect(callsAt(walk, 5).get(2)!.size).toBe(2)
    expect(callsAt(walk, 12).get(2)!.size).toBe(4)
  })

  it('an lru_cache hit is no call: fib(6) makes seven calls, not twenty-five', () => {
    const fib = store('recursion_lru_cache')
    const last = fib.length - 1
    const calls = [...callsAt(fib, last).values()]
    expect(calls).toHaveLength(7)
    expect(calls.map((call) => nOf(call)).sort()).toEqual([0, 1, 2, 3, 4, 5, 6])
    // Each call has one child, except fib(2), whose two children are fib(1) and fib(0); fib(3)'s second call is a hit.
    const byN = new Map(calls.map((call) => [nOf(call), call]))
    expect(byN.get(6)!.children.map((id) => nOf(callsAt(fib, last).get(id)!))).toEqual([5])
    expect(byN.get(3)!.children.map((id) => nOf(callsAt(fib, last).get(id)!))).toEqual([2])
    expect(byN.get(2)!.children.map((id) => nOf(callsAt(fib, last).get(id)!))).toEqual([1, 0])
  })

  it('every call that returned has the value it returned', () => {
    const fib = store('recursion_lru_cache')
    const calls = [...callsAt(fib, fib.length - 1).values()]
    expect(Object.fromEntries(calls.map((call) => [nOf(call), call.result]))).toEqual({
      0: { k: 'prim', v: 0 },
      1: { k: 'prim', v: 1 },
      2: { k: 'prim', v: 1 },
      3: { k: 'prim', v: 2 },
      4: { k: 'prim', v: 3 },
      5: { k: 'prim', v: 5 },
      6: { k: 'prim', v: 8 },
    })
  })

  it('a call that an uncaught exception unwound is raised, with no return value', () => {
    const trace = store('uncaught_exception')
    const last = trace.length - 1
    const raised = [...callsAt(trace, last).values()].filter((call) => call.status === 'raised')
    expect(raised.length).toBeGreaterThan(0)
    expect(raised.every((call) => call.result === null)).toBe(true)
  })
})

describe('the drawing: the tree at a Step', () => {
  it('the active path is the calls on the stack, and every call up to the Step is a node when small', () => {
    const walk = store('frames_walk')
    const tree = recursionTreeAt(walk, 12, null)
    expect(tree.calls).toBe(4)
    expect(tree.nodes.map((node) => node.id).sort()).toEqual([2, 3, 4, 5])
    expect(tree.nodes.filter((node) => node.onPath).map((node) => node.id).sort()).toEqual([2, 3, 4, 5])
    expect([...tree.edges].sort((a, b) => a.from - b.from)).toEqual([
      { from: 2, to: 3 },
      { from: 3, to: 4 },
      { from: 4, to: 5 },
    ])
  })

  it('the chosen Frame is the selected node, and only a call on the stack can be selected', () => {
    const walk = store('frames_walk')
    expect(recursionTreeAt(walk, 12, 3).nodes.filter((node) => node.selected).map((node) => node.id)).toEqual([3])
    // Call 2 returns at Step 16 and leaves the stack in Step 17, so at Step 17 it cannot be selected.
    expect(recursionTreeAt(walk, 17, 2).nodes.filter((node) => node.selected)).toEqual([])
    expect(recursionTreeAt(walk, 17, 2).nodes.filter((node) => node.onPath)).toEqual([])
  })

  it('a parent is centred over the calls drawn below it, one level down', () => {
    const walk = store('frames_walk')
    const tree = recursionTreeAt(walk, 12, null)
    const nodes = new Map(tree.nodes.map((node) => [node.id, node]))
    for (const edge of tree.edges) {
      expect(nodes.get(edge.to)!.y).toBeGreaterThan(nodes.get(edge.from)!.y)
    }
    const parent = nodes.get(2)!
    const child = nodes.get(3)!
    expect(parent.x).toBeCloseTo(child.x, 5)
  })

  it('a call the budget leaves out is closed, with the count of calls below it; the active path is never closed', () => {
    const wide = store('recursion_fib_wide')
    const last = wide.length - 1
    const tree = recursionTreeAt(wide, last, null)
    const closed = tree.nodes.filter((node) => node.open === false)
    expect(closed.length).toBeGreaterThan(0)
    for (const node of closed) {
      expect(node.onPath).toBe(false)
      expect(node.hidden).toBe(callsAt(wide, last).get(node.id)!.size - 1)
      expect(node.hidden).toBeGreaterThan(0)
    }
    expect(tree.nodes.filter((node) => node.onPath).every((node) => node.open !== false)).toBe(true)
  })

  it('a tree that fits the budget is drawn whole, with its calls open', () => {
    const walk = store('frames_walk')
    const tree = recursionTreeAt(walk, walk.length - 1, null)
    expect(tree.nodes.every((node) => node.open !== false && node.hidden === 0)).toBe(true)
    expect(tree.calls).toBeLessThanOrEqual(MAX_DRAWN_CALLS)
  })

  it('the user opens a closed call, and closes an open one, by flipping its state (D62)', () => {
    const wide = store('recursion_fib_wide')
    const last = wide.length - 1
    const before = recursionTreeAt(wide, last, null)
    const closed = before.nodes.find((node) => node.open === false)!
    const opened = recursionTreeAt(wide, last, null, [closed.id])
    expect(opened.nodes.find((node) => node.id === closed.id)!.open).toBe(true)
    expect(opened.nodes.length).toBeGreaterThan(before.nodes.length)
    // Call 3 is on the active path at Step 12, so it is open by default; flipping it closes it and hides the calls below.
    const walk = store('frames_walk')
    const drawn = recursionTreeAt(walk, 12, null)
    expect(drawn.nodes.find((node) => node.id === 3)!.open).toBe(true)
    const folded = recursionTreeAt(walk, 12, null, [3])
    expect(folded.nodes.find((node) => node.id === 3)).toMatchObject({ open: false, hidden: 2 })
    expect(folded.nodes.map((node) => node.id).sort()).toEqual([2, 3])
  })

  it('the wide Fibonacci tree draws far fewer nodes than it has calls, so it stays readable (D62)', () => {
    const wide = store('recursion_fib_wide')
    const last = wide.length - 1
    const tree = recursionTreeAt(wide, last, null)
    expect(tree.calls).toBeGreaterThan(250)
    expect(tree.nodes.length).toBeLessThan(tree.calls / 3)
    expect(tree.nodes.length).toBeLessThan(120)
  })
})

describe('constructor calls are not calls (D62)', () => {
  // make(2) builds a Box, whose __init__ calls total(2); total recurses down to total(0).
  const boxes = () => store('recursion_constructor')

  it('a constructor is no node, and no call in the model is an __init__', () => {
    const trace = boxes()
    const calls = [...callsAt(trace, trace.length - 1).values()]
    expect(calls.map((call) => call.func)).toEqual(['make', 'total', 'total', 'total'])
    expect(recursionTreeAt(trace, trace.length - 1, null).nodes.some((node) => node.text.startsWith('Box'))).toBe(false)
  })

  it('a call made inside a constructor attaches to the nearest shown call below the constructor', () => {
    const trace = boxes()
    const calls = callsAt(trace, trace.length - 1)
    const make = [...calls.values()].find((call) => call.func === 'make')!
    const outer = calls.get(make.children[0])!
    expect(make.parent).toBeNull()
    expect(outer).toMatchObject({ func: 'total', parent: make.id })
    expect(outer.children).toHaveLength(1)
  })

  it('the drawing and the count leave the constructor out', () => {
    const trace = boxes()
    const tree = recursionTreeAt(trace, trace.length - 1, null)
    expect(tree.calls).toBe(4)
    expect(tree.edges.length).toBe(3)
    // The only root of the drawing is make(...): total is drawn below it, not below the constructor.
    const roots = tree.nodes.filter((node) => !tree.edges.some((edge) => edge.to === node.id))
    expect(roots.map((node) => node.text.split('(')[0])).toEqual(['make'])
  })
})

