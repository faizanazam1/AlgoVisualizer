import { describe, expect, it } from 'vitest'
import { loadFixture, openTrace } from '../testing/fixtures'
import { selectScene, type Scene } from './scene'
import { initialState, reducer, type AppState } from './store'
import type { Frame, HeapObj, Step, StaticHints, Trace } from '../trace/types'

function at(state: AppState, index: number): AppState {
  return reducer(state, { type: 'jumpToStep', index })
}

function scene(state: AppState): Scene {
  return selectScene(state)
}

const NO_HINTS: StaticHints = {
  indexBindings: [],
  subscripts: [],
  usage: [],
  assignments: [],
  magic: [],
  entry: [],
}

// A one-Step Trace with the given Frame and heap object, to test the call stack for refs.
function traceWith(frame: Frame, heap: Record<string, HeapObj>): Trace {
  const step: Step = { event: 'line', line: frame.line, stack: [frame.id], frameDelta: { [frame.id]: frame }, heapDelta: heap }
  return { code: 'synthetic', steps: [step], status: 'ok', hints: NO_HINTS }
}

describe('Scene: step position and controls', () => {
  it('shows the step label and enables only the moves that exist', () => {
    const state = openTrace(loadFixture('nested_calls'))
    const first = scene(state)
    expect(first.step).toEqual({ index: 0, count: 12, label: 'Step 1 of 12' })
    expect(first.controls).toMatchObject({
      back: false,
      forward: true,
      overBack: false,
      overForward: true,
      outBack: false,
      outForward: true,
    })
    const inside = scene(at(state, 4))
    expect(inside.controls.outBack).toBe(true)
    expect(inside.controls.outForward).toBe(true)
    expect(scene(at(state, 11)).controls).toMatchObject({ forward: false, overForward: false, outForward: false })
  })

  it('an empty Trace has no Steps, no controls and no values', () => {
    const s = scene(openTrace(loadFixture('syntax_error')))
    expect(s.step).toEqual({ index: 0, count: 0, label: 'No Steps' })
    expect(Object.values(s.controls).every((on) => on === false)).toBe(true)
    expect(s.values).toEqual({ frame: null, items: [], objects: { onCanvas: [], hidden: [] } })
    expect(s.callStack).toEqual([])
  })
})

describe('Scene: the editor line', () => {
  it('marks the current line of the current Step', () => {
    const s = scene(at(openTrace(loadFixture('nested_calls')), 3))
    expect(s.editor.marks).toEqual([{ line: 6, kind: 'current' }])
  })

  it('an uncaught exception is marked red on its line in the final Step, and the banner names it', () => {
    const state = openTrace(loadFixture('uncaught_exception'))
    const last = scene(at(state, 4))
    expect(last.editor.marks).toEqual([{ line: 2, kind: 'uncaught' }])
    expect(last.banners).toEqual([
      { kind: 'uncaught', tone: 'error', text: 'ZeroDivisionError: division by zero (line 2)' },
    ])
    expect(scene(at(state, 2)).editor.marks).toEqual([{ line: 6, kind: 'current' }])
  })

  it('a caught exception is marked on the raise Step, with no banner', () => {
    const state = openTrace(loadFixture('caught_exception'))
    const raise = scene(at(state, 4))
    expect(raise.editor.marks).toEqual([{ line: 3, kind: 'caught' }])
    expect(raise.banners).toEqual([])
  })

  it('a syntax error is marked at its line and banners the SyntaxError', () => {
    const s = scene(openTrace(loadFixture('syntax_error')))
    expect(s.editor.marks).toEqual([{ line: 2, kind: 'syntax', message: "'(' was never closed" }])
    expect(s.banners).toEqual([
      { kind: 'syntax', tone: 'error', text: "SyntaxError: '(' was never closed (line 2)" },
    ])
  })

  it('once the code changes the Trace is stale: no current line, and a stale banner', () => {
    const state = openTrace(loadFixture('nested_calls'))
    const edited = reducer(at(state, 3), { type: 'codeEdited', code: `${state.code}# changed\n` })
    const s = scene(edited)
    expect(s.stale).toBe(true)
    expect(s.editor.marks).toEqual([])
    expect(s.banners).toEqual([{ kind: 'stale', tone: 'info', text: 'Code changed. Run again to see the new Trace.' }])
    expect(s.step.index).toBe(3)
  })
})

describe('Scene: banners', () => {
  it('step limit: "Stopped after N Steps"', () => {
    const s = scene(openTrace(loadFixture('step_limit')))
    expect(s.banners).toEqual([{ kind: 'step_limit', tone: 'warning', text: 'Stopped after 50 Steps' }])
  })

  it('size limit: the tracer message, with the partial Trace still scrubbable', () => {
    const state = openTrace(loadFixture('size_limit'))
    // The hints count towards the 3000-byte limit, so the partial Trace has one Step fewer than before ticket 14 (D57).
    const s = scene(at(state, 11))
    expect(s.banners).toEqual([
      { kind: 'size_limit', tone: 'warning', text: 'Stopped: the Trace went past 3000 bytes.' },
    ])
    expect(s.step).toEqual({ index: 11, count: 12, label: 'Step 12 of 12' })
  })

  it('code over the limit: Run is disabled with the message, before any round-trip', () => {
    const state = { ...initialState(), code: 'x = 1\n'.repeat(301) }
    const s = scene(state)
    expect(s.run.enabled).toBe(false)
    expect(s.banners).toEqual([
      { kind: 'code_too_large', tone: 'error', text: 'Code is 301 lines; the limit is 300.' },
    ])
  })

  it('timeout: "Restarting Python…" while the runner restarts, then the restart is done', () => {
    const base = reducer(initialState(), { type: 'runFinished', outcome: { kind: 'timeout' } })
    const restarting = scene({ ...base, runner: { phase: 'restarting', steps: 0 } })
    expect(restarting.banners).toEqual([
      { kind: 'timeout', tone: 'warning', text: 'Timed out after 5 s. Restarting Python…' },
    ])
    const ready = scene({ ...base, runner: { phase: 'ready', steps: 0 } })
    expect(ready.banners[0]).toMatchObject({ kind: 'timeout', text: 'Timed out after 5 s. Python has restarted.' })
  })

  it('crash: the message, and that Python is restarting', () => {
    const base = reducer(initialState(), { type: 'runFinished', outcome: { kind: 'crash', message: 'worker died' } })
    expect(scene({ ...base, runner: { phase: 'restarting', steps: 0 } }).banners).toEqual([
      { kind: 'crash', tone: 'error', text: 'The run stopped unexpectedly: worker died Restarting Python…' },
    ])
  })
})

describe('Scene: Python failing to load (ticket 76, D103)', () => {
  it('shows a banner and a Retry Run button while the runner has failed, and neither otherwise', () => {
    const failed = { ...initialState(), runner: { phase: 'failed' as const, steps: 0, message: 'Failed to fetch pyodide.mjs' } }
    expect(scene(failed).banners).toContainEqual({
      kind: 'python_failed',
      tone: 'error',
      text: 'Python failed to load: Failed to fetch pyodide.mjs. Reload the page to try again.',
    })
    expect(scene(failed).run).toEqual({ enabled: true, label: 'Retry' })
    const ready = { ...initialState(), runner: { phase: 'ready' as const, steps: 0 } }
    expect(scene(ready).banners.map((banner) => banner.kind)).not.toContain('python_failed')
    expect(scene(initialState()).banners.map((banner) => banner.kind)).not.toContain('python_failed')
  })
})

describe('Scene: the Run button', () => {
  it('is enabled when idle, and labelled while a run waits for Python or is running', () => {
    expect(scene({ ...initialState(), runner: { phase: 'ready', steps: 0 } }).run).toEqual({ enabled: true, label: 'Run' })
    // While Python loads Run says so, since the header shows no status (ticket 75, D102); a click still queues the run.
    expect(scene(initialState()).run).toEqual({ enabled: true, label: 'Loading Python…' })
    expect(scene({ ...initialState(), runner: { phase: 'loading-tracer', steps: 0 } }).run).toEqual({ enabled: true, label: 'Loading Python…' })
    const busy = reducer(initialState(), { type: 'runRequested' })
    expect(scene(busy).run).toEqual({ enabled: false, label: 'Waiting for Python…' })
    expect(scene({ ...busy, runner: { phase: 'running', steps: 300 } }).run).toEqual({
      enabled: false,
      label: 'Running…',
    })
  })
})

describe('Scene: Value strip', () => {
  it('lists the plain values of the innermost Frame and counts the objects it leaves out', () => {
    const state = openTrace(loadFixture('plain_values_and_print'))
    const s = scene(at(state, state.trace!.length - 1))
    expect(s.values.frame).toBe('<module>')
    const byName = Object.fromEntries(s.values.items.map((item) => [item.name, item.text]))
    expect(byName).toMatchObject({
      count: '3',
      ratio: '2.5',
      name: "'algo'",
      flags: '(True, None)',
      big: '1152921504606846976',
      infinite: 'inf',
    })
    // items (a list) and lookup (a dict) are objects, so they are not in the strip.
    expect(byName.items).toBeUndefined()
    expect(s.values.objects).toEqual({ onCanvas: ['items', 'lookup'], hidden: [] })
  })

  it('lists the variables that refer to objects, and those whose Card the user hid', () => {
    const state = openTrace(loadFixture('gallery_reverse_linked_list'))
    const at18 = at(state, 18)
    const before = scene(at18)
    expect(before.values.frame).toBe('reverse_list')
    expect(before.values.objects).toEqual({ onCanvas: ['head', 'prev', 'following'], hidden: [] })
    // The three names point into one list, so one Card: hiding it moves all three to the hidden list, in local order.
    const key = before.canvas.cards.find((card) => card.title === 'head = prev = following')!.key
    const hidden = scene(reducer(at18, { type: 'cardHiddenToggled', key }))
    expect(hidden.values.objects).toEqual({ onCanvas: [], hidden: ['head', 'prev', 'following'] })
  })

  it('follows the Selected Frame when it is not the innermost', () => {
    const state = at(openTrace(loadFixture('gallery_reverse_linked_list')), 18)
    const outer = scene(state).callStack[scene(state).callStack.length - 1]
    expect(outer.innermost).toBe(false)
    const s = scene(reducer(state, { type: 'frameSelected', id: outer.frameId }))
    expect(s.values.frame).toBe('<module>')
    expect(s.values.objects).toEqual({ onCanvas: ['head'], hidden: [] })
  })

  it('shows the innermost Frame in a call, not the module', () => {
    const s = scene(at(openTrace(loadFixture('nested_calls')), 4))
    expect(s.values.frame).toBe('double')
    expect(s.values.items).toEqual([{ name: 'n', text: '3' }])
  })
})

describe('Scene: call stack', () => {
  it('lists active Frames innermost first, with their parameters', () => {
    const s = scene(at(openTrace(loadFixture('nested_calls')), 4))
    expect(s.callStack).toEqual([
      { frameId: 3, text: 'double(n=3)', line: 2, innermost: true, selected: true, previewed: false },
      { frameId: 2, text: 'add_doubled(a=3, b=4)', line: 6, innermost: false, selected: false, previewed: false },
      { frameId: 1, text: '<module>', line: 10, innermost: false, selected: false, previewed: false },
    ])
  })

  it('names an object argument by its type, and says so when the object was not recorded', () => {
    const frame: Frame = {
      id: 1,
      func: 'walk',
      params: ['node', 'seen', 'missing'],
      line: 2,
      locals: {
        node: { k: 'ref', id: 1 },
        seen: { k: 'ref', id: 2 },
        missing: { k: 'ref', id: 9 },
      },
    }
    const trace = traceWith(frame, {
      '1': { t: 'instance', cls: 'ListNode', attrs: {} },
      '2': { t: 'dict', cls: 'Counter', entries: [] },
    })
    const s = scene(openTrace(trace))
    expect(s.callStack[0].text).toBe('walk(node=<ListNode>, seen=<Counter>, missing=<not recorded>)')
  })

  it('only the parameters appear: other locals stay in the Value strip', () => {
    const frame: Frame = {
      id: 1,
      func: 'f',
      params: ['n'],
      line: 2,
      locals: { n: { k: 'prim', v: 1 }, total: { k: 'prim', v: 9 } },
    }
    const s = scene(openTrace(traceWith(frame, {})))
    expect(s.callStack[0].text).toBe('f(n=1)')
    expect(s.values.items).toEqual([
      { name: 'n', text: '1' },
      { name: 'total', text: '9' },
    ])
  })
})

describe('Scene: output', () => {
  it('shows the stdout up to and including the current Step', () => {
    const state = openTrace(loadFixture('plain_values_and_print'))
    const printed = state.trace!.trace.steps.findIndex((step) => step.stdoutDelta === 'count is 3\n')
    expect(scene(at(state, printed - 1)).stdout).toBe('')
    expect(scene(at(state, printed)).stdout).toBe('count is 3\n')
  })

  it('keeps the truncation marker the tracer wrote', () => {
    const state = openTrace(loadFixture('stdout_truncated'))
    expect(scene(at(state, 5)).stdout).toBe('line 0\nline 1\n')
    expect(scene(at(state, 6)).stdout).toBe('line 0\nline 1\nline 2\n[output truncated]')
  })
})

describe('Scene: tracing stopped (ticket 47)', () => {
  it('shows the TracingStopped banner from the notice, at every Step', () => {
    const state = openTrace(loadFixture('recursion_caught_lambda'))
    const banner = {
      kind: 'tracing_stopped',
      tone: 'warning',
      text: 'Recording stopped at line 3 after a RecursionError was caught. The code after it ran, but no more Steps were recorded.',
    }
    expect(scene(state).banners).toEqual([banner])
    expect(scene(at(state, 0)).banners).toEqual([banner])
  })

  it('shows no tracing-stopped banner for a Trace without a notice', () => {
    expect(scene(openTrace(loadFixture('caught_exception'))).banners.some((b) => b.kind === 'tracing_stopped')).toBe(false)
  })
})
