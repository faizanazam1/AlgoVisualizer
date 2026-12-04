import { describe, expect, it } from 'vitest'
import { fixtureNames, loadFixture } from '../testing/fixtures'
import type { Frame, HeapObj, StaticHints, Step, Trace } from './types'
import { SNAPSHOT_EVERY, TraceStore } from './traceStore'

// The naive full replay the TraceStore must agree with at every Step (DESIGN.md section 4, D5, D54).
function naiveReplay(trace: Trace) {
  const heap = new Map<number, HeapObj>()
  const frames = new Map<number, Frame>()
  let stdout = ''
  return trace.steps.map((step) => {
    for (const [key, obj] of Object.entries(step.heapDelta)) heap.set(Number(key), obj)
    for (const [key, frame] of Object.entries(step.frameDelta)) frames.set(Number(key), frame)
    stdout += step.stdoutDelta ?? ''
    return {
      heap: new Map(heap),
      stack: step.stack.map((id) => frames.get(id)),
      stdout,
    }
  })
}

const EMPTY_HINTS: StaticHints = {
  indexBindings: [],
  subscripts: [],
  usage: [],
  assignments: [],
  magic: [],
  entry: [],
  anyFunctionCalled: false,
}

function syntheticTrace(length: number): Trace {
  const steps: Step[] = []
  for (let i = 0; i < length; i++) {
    const heapDelta: Record<string, HeapObj> = {}
    // Object 1 changes every Step; object 2 appears at Step 150 and changes at Step 250 (across snapshots).
    heapDelta['1'] = { t: 'list', items: [{ k: 'prim', v: i }] }
    if (i === 150) heapDelta['2'] = { t: 'list', items: [] }
    if (i === 250) heapDelta['2'] = { t: 'list', items: [{ k: 'prim', v: -1 }] }
    const frameDelta: Record<string, Frame> = {
      '1': { id: 1, func: '<module>', params: [], line: 1 + (i % 3), locals: { i: { k: 'prim', v: i } } },
    }
    steps.push({ event: 'line', line: 1, stack: [1], frameDelta, heapDelta, stdoutDelta: i % 40 === 0 ? `#${i}\n` : undefined })
  }
  return { code: 'synthetic', steps, status: 'ok', hints: EMPTY_HINTS }
}

describe('TraceStore agrees with a naive full replay', () => {
  it.each(fixtureNames())('%s: heap, stack and stdout at every Step', (name) => {
    const trace = loadFixture(name)
    const store = new TraceStore(trace)
    const replay = naiveReplay(trace)
    expect(store.length).toBe(trace.steps.length)
    replay.forEach((expected, k) => {
      expect(new Map(store.heapAt(k))).toEqual(expected.heap)
      expect(store.stackAt(k)).toEqual(expected.stack)
      expect(store.stdoutAt(k)).toBe(expected.stdout)
    })
  })

  it('crosses several snapshot boundaries, and answers in any order', () => {
    const trace = syntheticTrace(3 * SNAPSHOT_EVERY + 17)
    const store = new TraceStore(trace)
    const replay = naiveReplay(trace)
    const order = replay.map((_, k) => k).sort((a, b) => ((a * 7919) % 401) - ((b * 7919) % 401))
    for (const k of [...order, ...order.reverse()]) {
      expect(new Map(store.heapAt(k))).toEqual(replay[k].heap)
      expect(store.stackAt(k)).toEqual(replay[k].stack)
      expect(store.stdoutAt(k)).toBe(replay[k].stdout)
    }
  })

  it('a ref to a heap object never delivered is representable: heapAt lacks it', () => {
    const trace = syntheticTrace(2)
    trace.steps[0].heapDelta['1'] = { t: 'list', items: [{ k: 'ref', id: 99 }] }
    const store = new TraceStore(trace)
    expect(store.heapAt(0).get(99)).toBeUndefined()
    expect(store.heapAt(0).get(1)).toEqual({ t: 'list', items: [{ k: 'ref', id: 99 }] })
  })

  it('rejects a Step outside the Trace', () => {
    const store = new TraceStore(loadFixture('nested_calls'))
    expect(() => store.heapAt(store.length)).toThrow(RangeError)
    expect(() => store.stackAt(-1)).toThrow(RangeError)
  })
})
