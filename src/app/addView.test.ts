// "+ Add view" (ticket 43; D74) through the app store: a View that is not a Candidate is offered when it holds at some Step,
// and a Card drawn in it warns and draws the raw value at the Steps where it does not hold. Each test loads a golden Trace,
// moves to a Step and asserts on the Scene. Steps are found by what the innermost Frame holds at them (as grids.test.ts).
import { describe, expect, it } from 'vitest'
import type { Frame } from '../trace/types'
import { fixtureNames, loadFixture, openTrace, withAllCards } from '../testing/fixtures'
import type { CardScene, CanvasScene } from '../structures/cards'
import { analysisOf } from '../structures/analysis'
import { selectScene, type Scene } from './scene'
import { reducer, type AppState } from './store'

const KEY = '<module>::d'
const PARTIAL = 'Array'
const WARNING = `"${PARTIAL}" does not fit this Structure at every Step: those Steps show the raw value.`

function sceneAt(state: AppState, index: number): Scene {
  // Every Card is shown: these tests check a Card's Views, not which Cards are focused (ticket 79, D106).
  return selectScene(reducer(withAllCards(state), { type: 'jumpToStep', index }))
}

// The Scene at Step `index` with the Card `key` drawn in `view`, as the user would choose it.
function chosenSceneAt(state: AppState, index: number, key: string, view: CardScene['view']): Scene {
  const jumped = reducer(withAllCards(state), { type: 'jumpToStep', index })
  return selectScene(reducer(jumped, { type: 'cardViewChosen', key, view }))
}

// The first Step where the innermost Frame satisfies `test`.
function stepWhere(state: AppState, test: (frame: Frame, k: number) => boolean): number {
  const trace = state.trace!
  for (let k = 0; k < trace.length; k++) {
    if (test(trace.stackAt(k).at(-1)!, k)) return k
  }
  throw new Error('no Step matches')
}

function cardByKey(canvas: CanvasScene, key: string): CardScene {
  const card = canvas.cards.find((c) => c.key === key)
  if (!card) throw new Error(`no Card ${key}; have ${canvas.cards.map((c) => c.key).join(', ')}`)
  return card
}

describe('ticket 43: "+ Add view" (D74)', () => {
  it('a dict that gets a string key is offered an Array as an added View, which does not hold at every Step', () => {
    const state = openTrace(loadFixture('addview_partial_dict'))
    const info = analysisOf(state.trace!).structures.find((s) => s.key === KEY)!
    expect(info.candidates.map((c) => c.view)).not.toContain('array')
    // The empty dict at Step 2 is an empty array and an empty grid, so Grid is offered too, and it is partial for the same reason.
    expect(info.added).toEqual(['array', 'grid'])
    expect(info.partial).toEqual(['array', 'grid'])
  })

  it('choosing the Array draws an array before the string key is added, and the raw value after, with the warning at every Step and the same size', () => {
    const state = openTrace(loadFixture('addview_partial_dict'))
    const last = state.trace!.length - 1
    // Index 3 is line 4, where d holds 0 and 1 and `d['k']` has not run yet; index 4 is line 5, after it has.
    const before = stepWhere(state, (frame) => frame.func === '<module>' && frame.line === 4)
    const after = stepWhere(state, (frame) => frame.func === '<module>' && frame.line === 5)

    const drawnBefore = cardByKey(chosenSceneAt(state, before, KEY, 'array').canvas, KEY)
    expect(drawnBefore.view).toBe('array')
    expect(drawnBefore.body.kind).toBe('array')
    if (drawnBefore.body.kind !== 'array') throw new Error('not an array body')
    expect(drawnBefore.body.rows[0].cells).toEqual(["'a'", "'b'"])

    const drawnAfter = cardByKey(chosenSceneAt(state, after, KEY, 'array').canvas, KEY)
    expect(drawnAfter.view).toBe('array')
    expect(drawnAfter.body.kind).toBe('raw')
    expect(drawnAfter.warnings).toEqual([WARNING])

    const sizes = new Set<string>()
    for (let k = 1; k <= last; k++) {
      const card = cardByKey(chosenSceneAt(state, k, KEY, 'array').canvas, KEY)
      expect(card.warnings).toContain(WARNING)
      sizes.add(JSON.stringify(card.size))
    }
    expect(sizes.size).toBe(1)
  })

  it('an added View that is not chosen is not drawn, and choosing the Hash map again drops the warning', () => {
    const state = openTrace(loadFixture('addview_partial_dict'))
    const last = state.trace!.length - 1
    const back = cardByKey(chosenSceneAt(state, last, KEY, 'hashMap').canvas, KEY)
    expect(back.view).toBe('hashMap')
    expect(back.body.kind).toBe('hashMap')
    expect(back.warnings).toEqual([])
  })

  it('a list used only as an array is offered as a stack, a queue and a heap, none of them partial, and a stack drawn there has no warning', () => {
    const state = openTrace(loadFixture('gallery_binary_search'))
    const info = analysisOf(state.trace!).structures.find((s) => s.keyVar === 'nums')!
    expect(info.candidates.map((c) => c.view)).toEqual(['array', 'raw'])
    expect(info.added).toEqual(['stack', 'queue', 'heap'])
    expect(info.partial).toEqual([])

    const last = state.trace!.length - 1
    const stack = cardByKey(chosenSceneAt(state, last, info.key, 'stack').canvas, info.key)
    expect(stack.view).toBe('stack')
    expect(stack.body.kind).toBe('stack')
    expect(stack.warnings).toEqual([])
  })

  it('overlay and raw are never added, a View that holds at no Step is not offered, and an added View is never a Candidate', () => {
    for (const name of fixtureNames()) {
      const analysis = analysisOf(openTrace(loadFixture(name)).trace!)
      for (const info of analysis.structures) {
        const candidates = info.candidates.map((c) => c.view)
        expect(info.added.filter((view) => candidates.includes(view))).toEqual([])
        expect(info.added).not.toContain('overlay')
        expect(info.added).not.toContain('raw')
        expect(info.partial.every((view) => info.added.includes(view))).toBe(true)
      }
    }
    // The list of ints in this program is an array, and no tree or linked View holds at any of its Steps.
    const state = openTrace(loadFixture('gallery_binary_search'))
    const info = analysisOf(state.trace!).structures.find((s) => s.keyVar === 'nums')!
    expect(info.added).not.toContain('binary')
    expect(info.added).not.toContain('linked')
  })

  it('a chosen added View is kept when the program is run again with the same key', () => {
    const chosen = reducer(openTrace(loadFixture('addview_partial_dict')), { type: 'cardViewChosen', key: KEY, view: 'array' })
    const rerun = openTrace(loadFixture('addview_partial_dict'), chosen)
    const before = stepWhere(rerun, (frame) => frame.func === '<module>' && frame.line === 4)
    const card = cardByKey(sceneAt(rerun, before).canvas, KEY)
    expect(card.view).toBe('array')
    expect(card.body.kind).toBe('array')
  })

  it('a stored added View that a new run cannot offer falls back to the top Candidate', () => {
    // containers_hash's Counter has string keys from its first Step, so Array holds at no Step and is not offered. The choice
    // is stored under that Card's key, as a run with the same key and no int keys would leave it.
    const stored = reducer(openTrace(loadFixture('containers_hash')), { type: 'cardViewChosen', key: 'count_words::counts', view: 'array' })
    const info = analysisOf(stored.trace!).structures.find((s) => s.key === 'count_words::counts')!
    expect(info.added).not.toContain('array')
    const k = stepWhere(stored, (frame) => frame.func === 'count_words' && frame.line === 6)
    const card = cardByKey(sceneAt(stored, k).canvas, 'count_words::counts')
    expect(card.view).toBe('hashMap')
    expect(card.body.kind).toBe('hashMap')
    expect(card.warnings).toEqual([])
  })
})
