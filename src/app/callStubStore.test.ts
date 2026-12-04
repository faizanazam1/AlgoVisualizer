// The Call stub through the app store and the Scene, with golden fixtures of uncalled code (ticket 10).
import { describe, expect, it } from 'vitest'
import { loadFixture, openTrace } from '../testing/fixtures'
import { selectScene } from './scene'
import { initialState, reducer, type AppState } from './store'

const STUB_CALLS = {
  plain: 'print(two_sum([2, 7, 11, 15], 9))',
  solution: 'print(Solution().twoSum([2, 7, 11, 15], 9))',
  fallbacks: 'print(max_window([2, 7, 11, 15], 2))',
  unknown: 'print(count_islands(___))',
}

function insert(state: AppState): AppState {
  return reducer(state, { type: 'insertCallStub' })
}

describe('the Call stub offer', () => {
  it('is offered after a run where no defined function ran, with the first defined as the default', () => {
    const scene = selectScene(openTrace(loadFixture('uncalled_plain_function')))
    expect(scene.callStub).toEqual({
      message: 'None of your functions were called.',
      button: 'Insert call',
      options: [{ index: 0, label: 'two_sum' }],
      chosen: 0,
    })
  })

  it('is offered for a Solution method even though the static hint counts the helper call', () => {
    const state = openTrace(loadFixture('uncalled_solution'))
    expect(state.trace?.trace.hints.anyFunctionCalled).toBe(true)
    expect(state.trace?.userFunctionCalled).toBe(false)
    expect(selectScene(state).callStub?.options).toEqual([{ index: 0, label: 'Solution.twoSum' }])
  })

  it('lists every candidate in source order, with a dropdown choice', () => {
    const state = openTrace(loadFixture('uncalled_several'))
    expect(selectScene(state).callStub?.options).toEqual([
      { index: 0, label: 'first_word' },
      { index: 1, label: 'last_word' },
      { index: 2, label: 'word_count' },
    ])
  })

  it('is not offered when a user function ran, or when there is no candidate', () => {
    expect(selectScene(openTrace(loadFixture('nested_calls'))).callStub).toBeNull()
    expect(selectScene(openTrace(loadFixture('plain_values_and_print'))).callStub).toBeNull()
  })

  it('is not offered for a stale Trace', () => {
    const state = openTrace(loadFixture('uncalled_plain_function'))
    const edited = reducer(state, { type: 'codeEdited', code: `${state.code}# more\n` })
    expect(selectScene(edited).callStub).toBeNull()
  })
})

describe('choosing and inserting the call', () => {
  it('inserts the default candidate after a blank line as ordinary code', () => {
    const state = openTrace(loadFixture('uncalled_plain_function'))
    const inserted = insert(state)
    expect(inserted.code).toBe(`${state.code.replace(/\s+$/, '')}\n\n${STUB_CALLS.plain}`)
    expect(inserted.codeReplacement).toEqual({ code: inserted.code, seq: 1 })
    const scene = selectScene(inserted)
    expect(scene.editor.replacement).toEqual({ code: inserted.code, seq: 1 })
    expect(scene.callStub).toBeNull()
    expect(scene.banners.map((b) => b.kind)).toContain('stale')
    expect(scene.run.enabled).toBe(true)
  })

  it('creates Solution() for a method entry', () => {
    const inserted = insert(openTrace(loadFixture('uncalled_solution')))
    expect(inserted.code.endsWith(STUB_CALLS.solution)).toBe(true)
  })

  it('uses the chosen candidate, and clamps a choice past the end', () => {
    const state = openTrace(loadFixture('uncalled_several'))
    const second = reducer(state, { type: 'chooseEntry', index: 1 })
    expect(selectScene(second).callStub?.chosen).toBe(1)
    expect(insert(second).code.endsWith('print(last_word("abcabcbb"))')).toBe(true)

    const clamped = reducer(state, { type: 'chooseEntry', index: 99 })
    expect(selectScene(clamped).callStub?.chosen).toBe(2)
    expect(insert(clamped).code.endsWith('print(word_count("abcabcbb"))')).toBe(true)
    expect(reducer(state, { type: 'chooseEntry', index: -4 })).toEqual({ ...state, callStubChoice: 0 })
  })

  it('uses name fallbacks when the parameters have no hints', () => {
    const inserted = insert(openTrace(loadFixture('uncalled_name_fallbacks')))
    expect(inserted.code.endsWith(STUB_CALLS.fallbacks)).toBe(true)
  })

  it('does nothing when no call is offered', () => {
    const state = openTrace(loadFixture('nested_calls'))
    expect(insert(state)).toBe(state)
    expect(reducer(state, { type: 'chooseEntry', index: 1 })).toBe(state)
  })

  it('resets the choice when a new run finishes', () => {
    const chosen = reducer(openTrace(loadFixture('uncalled_several')), { type: 'chooseEntry', index: 2 })
    expect(openTrace(loadFixture('uncalled_several'), chosen).callStubChoice).toBe(0)
  })
})

describe('unknown arguments block Run until filled', () => {
  it('leaves a placeholder in the stub, blocks Run, and unblocks once it is replaced', () => {
    const inserted = insert(openTrace(loadFixture('uncalled_unknown_param')))
    expect(inserted.code.endsWith(STUB_CALLS.unknown)).toBe(true)

    const blocked = selectScene(inserted)
    expect(blocked.run.enabled).toBe(false)
    expect(blocked.banners).toContainEqual({
      kind: 'placeholder',
      tone: 'warning',
      text: 'Fill in the highlighted arguments',
    })
    expect(reducer(inserted, { type: 'runRequested' })).toBe(inserted)

    const filled = reducer(inserted, { type: 'codeEdited', code: inserted.code.replace('___', '[[1]]') })
    expect(selectScene(filled).run.enabled).toBe(true)
    expect(selectScene(filled).banners.map((b) => b.kind)).not.toContain('placeholder')
  })

  it('keeps the placeholder visible in the Scene while the stub is untouched', () => {
    const state = initialState(openTrace(loadFixture('uncalled_unknown_param')).code)
    const withPlaceholder = { ...state, code: `${state.code}\n\nprint(f(___))` }
    expect(selectScene(withPlaceholder).run.enabled).toBe(false)
  })
})
