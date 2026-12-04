import { describe, expect, it } from 'vitest'
import { loadFixture, openTrace } from '../testing/fixtures'
import { DEFAULT_CODE, initialState, reducer } from './store'

describe('the app store reducer', () => {
  it('starts with the default program, loading Python and no Trace', () => {
    const state = initialState()
    expect(state.code).toBe(DEFAULT_CODE)
    expect(state.trace).toBeNull()
    expect(state.runner.phase).toBe('loading-pyodide')
  })

  it('steps forward and back one Step at a time and clamps at both ends', () => {
    const state = openTrace(loadFixture('nested_calls'))
    expect(state.step).toBe(0)
    expect(reducer(state, { type: 'stepBy', direction: 'back' })).toBe(state)
    let at = state
    for (let i = 0; i < 20; i++) at = reducer(at, { type: 'stepBy', direction: 'forward' })
    expect(at.step).toBe(11)
    expect(reducer(at, { type: 'stepBy', direction: 'forward' })).toBe(at)
    expect(reducer(at, { type: 'stepBy', direction: 'back' }).step).toBe(10)
  })

  it('jumps to a Step and clamps the index', () => {
    const state = openTrace(loadFixture('nested_calls'))
    expect(reducer(state, { type: 'jumpToStep', index: 5 }).step).toBe(5)
    expect(reducer(state, { type: 'jumpToStep', index: 99 }).step).toBe(11)
    expect(reducer(state, { type: 'jumpToStep', index: -3 }).step).toBe(0)
  })

  it('step over and step out move through the Trace in both directions', () => {
    const start = reducer(openTrace(loadFixture('nested_calls')), { type: 'jumpToStep', index: 3 })
    const over = reducer(start, { type: 'stepOver', direction: 'forward' })
    expect(over.step).toBe(8)
    expect(reducer(over, { type: 'stepOver', direction: 'back' }).step).toBe(3)
    const inside = reducer(start, { type: 'jumpToStep', index: 4 })
    expect(reducer(inside, { type: 'stepOut', direction: 'forward' }).step).toBe(8)
    expect(reducer(inside, { type: 'stepOut', direction: 'back' }).step).toBe(3)
  })

  it('a run with no Steps keeps step 0 and no Trace changes the step', () => {
    const state = openTrace(loadFixture('syntax_error'))
    expect(state.step).toBe(0)
    expect(reducer(state, { type: 'stepBy', direction: 'forward' })).toBe(state)
  })

  it('refuses a run while one is in progress, and a run over the code limit', () => {
    const busy = reducer(initialState(), { type: 'runRequested' })
    expect(busy.busy).toBe(true)
    expect(reducer(busy, { type: 'runRequested' })).toBe(busy)
    const tooLong = { ...initialState(), code: 'x = 1\n'.repeat(301) }
    expect(reducer(tooLong, { type: 'runRequested' })).toBe(tooLong)
  })

  it('a timeout or crash keeps no Trace and records the failure', () => {
    const running = reducer(openTrace(loadFixture('nested_calls')), { type: 'runRequested' })
    const timedOut = reducer(running, { type: 'runFinished', outcome: { kind: 'timeout' } })
    expect(timedOut).toMatchObject({ busy: false, trace: null, failure: { kind: 'timeout' } })
    const crashed = reducer(running, { type: 'runFinished', outcome: { kind: 'crash', message: 'boom' } })
    expect(crashed).toMatchObject({ busy: false, trace: null, failure: { kind: 'crash', message: 'boom' } })
  })

  it('a finished run replaces an earlier Trace and returns to the first Step', () => {
    const first = reducer(openTrace(loadFixture('nested_calls')), { type: 'jumpToStep', index: 7 })
    const second = openTrace(loadFixture('recursion'), first)
    expect(second.step).toBe(0)
    expect(second.trace?.trace.code).toBe(loadFixture('recursion').code)
  })

  it('editing the code keeps the Trace (it becomes stale in the Scene)', () => {
    const state = openTrace(loadFixture('nested_calls'))
    const edited = reducer(state, { type: 'codeEdited', code: `${state.code}# more\n` })
    expect(edited.trace).toBe(state.trace)
    expect(edited.code).toBe(`${state.code}# more\n`)
    expect(reducer(edited, { type: 'codeEdited', code: edited.code })).toBe(edited)
  })
})
