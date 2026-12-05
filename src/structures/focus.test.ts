// Focus on the Cards (ticket 79, D106): only the active and the previous Structure, the pinned Cards and, when the user asks,
// every Card. The user's merge sort pipeline (fixtures/programs/user_merge_sort_pipeline.py) is the fixture: the Steps below
// are found from its Frames, not hard-coded.
import { describe, expect, it } from 'vitest'
import type { Frame } from '../trace/types'
import { loadFixture, openTrace } from '../testing/fixtures'
import { TraceStore } from '../trace/traceStore'
import { selectScene } from '../app/scene'
import { reducer } from '../app/store'
import { analysisOf } from './analysis'
import { canvasAt } from './cards'
import { focusedCanvasAt, focusOf } from './focus'

const NAME = 'user_merge_sort_pipeline'
const store = new TraceStore(loadFixture(NAME))
const last = store.length - 1

// The Frame at the top of the stack at Step k, and the key of the Structure its local `name` refers to.
function innermost(k: number): Frame {
  return store.stackAt(k).at(-1)!
}

function keyOfLocal(frame: Frame, name: string): string {
  const value = frame.locals[name]
  if (value?.k !== 'ref') throw new Error(`${name} does not refer to an object in ${frame.func}`)
  const analysis = analysisOf(store)
  const index = analysis.structureOf.get(value.id)
  return analysis.structures.find((info) => info.index === index)!.key
}

// The module Frame at Step k (the bottom of the stack).
function moduleFrame(k: number): Frame {
  return store.stackAt(k)[0]
}

const stepsWhere = (test: (k: number) => boolean): number[] => {
  const found: number[] = []
  for (let k = 0; k < store.length; k++) if (test(k)) found.push(k)
  return found
}

describe('focus on the user merge sort pipeline (ticket 79)', () => {
  it('draws the active Card as the call arr inside the deepest merge_sort calls, and at most two Cards', () => {
    const inMerge = stepsWhere((k) => innermost(k).func === 'merge_sort')
    expect(inMerge.length).toBeGreaterThan(0)
    const deepest = Math.max(...inMerge.map((k) => store.stackAt(k).length))
    const at = inMerge.filter((k) => store.stackAt(k).length === deepest)
    expect(at.length).toBeGreaterThan(0)
    for (const k of at) {
      // Cards are drawn in order of appearance, so the active one is found by its key, not by its place.
      const scene = focusedCanvasAt(store, k, {}, false)
      expect(scene.cards.length, `Step ${k}`).toBeLessThanOrEqual(2)
      const active = scene.cards.find((card) => card.key === keyOfLocal(innermost(k), 'arr'))
      expect(active?.title, `Step ${k}`).toBe('arr')
    }
  })

  it('draws the sorted list as the active Structure inside binary_search', () => {
    const inSearch = stepsWhere((k) => innermost(k).func === 'binary_search')
    expect(inSearch.length).toBeGreaterThan(0)
    for (const k of inSearch) {
      const sorted = keyOfLocal(moduleFrame(k), 'sorted_data')
      expect(keyOfLocal(innermost(k), 'arr'), `Step ${k}`).toBe(sorted)
      expect(focusOf(store).active[k], `Step ${k}`).toBe(sorted)
    }
  })

  it('draws frequencies as active and the sorted list as previous during the frequencies loop', () => {
    const inLoop = stepsWhere((k) => {
      const frame = moduleFrame(k)
      return frame.line === 94 && frame.locals.frequencies?.k === 'ref'
    })
    expect(inLoop.length).toBeGreaterThan(0)
    const table = focusOf(store)
    for (const k of inLoop) {
      const frame = moduleFrame(k)
      expect(table.active[k], `Step ${k}`).toBe(keyOfLocal(frame, 'frequencies'))
      expect(table.previous[k], `Step ${k}`).toBe(keyOfLocal(frame, 'sorted_data'))
    }
  })

  it('draws at most two Cards at the last Step and folds the rest into the row', () => {
    const everyCard = canvasAt(store, last, {}).cards.map((card) => card.key)
    const scene = focusedCanvasAt(store, last, {}, false)
    const drawn = scene.cards.map((card) => card.key)
    expect(drawn.length).toBeLessThanOrEqual(2)
    expect(scene.folded).not.toBeNull()
    expect(scene.folded!.open).toBe(false)
    expect(scene.folded!.cards.map((card) => card.key)).toEqual(everyCard.filter((key) => !drawn.includes(key)))
  })

  it('has no folded row when every Card fits: two or fewer drawn', () => {
    const k = stepsWhere((step) => canvasAt(store, step, {}).cards.length <= 2)[0]
    expect(k).toBeDefined()
    expect(focusedCanvasAt(store, k, {}, false).folded).toBeNull()
  })
})

describe('pinned and show-all Cards (ticket 79)', () => {
  it('keeps a pinned Card drawn when it is neither active nor previous', () => {
    const everyCard = canvasAt(store, last, {}).cards
    const shown = focusedCanvasAt(store, last, {}, false).cards.map((card) => card.key)
    const other = everyCard.find((card) => !shown.includes(card.key))
    expect(other, 'a Card to pin').toBeDefined()
    const pinned = focusedCanvasAt(store, last, { [other!.key]: { pinned: true } }, false)
    expect(pinned.cards.map((card) => card.key)).toContain(other!.key)
    expect(pinned.cards.length).toBe(shown.length + 1)
  })

  it('draws every Card when the user shows all, with the row offering "Show fewer"', () => {
    const everyCard = canvasAt(store, last, {}).cards
    const scene = focusedCanvasAt(store, last, {}, true)
    expect(scene.cards.map((card) => card.key)).toEqual(everyCard.map((card) => card.key))
    expect(scene.folded).not.toBeNull()
    expect(scene.folded!.open).toBe(true)
    expect(scene.folded!.cards.length).toBe(everyCard.length - 2)
  })

  it('keeps a user-hidden Card hidden, apart from the folded row', () => {
    const everyCard = canvasAt(store, last, {}).cards
    const hiddenKey = everyCard[0].key
    const scene = focusedCanvasAt(store, last, { [hiddenKey]: { hidden: true } }, false)
    expect(scene.cards.map((card) => card.key)).not.toContain(hiddenKey)
    expect(scene.hidden.map((card) => card.key)).toEqual([hiddenKey])
    expect(scene.folded!.cards.map((card) => card.key)).not.toContain(hiddenKey)
  })
})

describe('the Scene and the Show all choice (ticket 79)', () => {
  it('folds the Cards until the user shows all, and "Show fewer" folds them again', () => {
    const jumped = reducer(openTrace(loadFixture(NAME)), { type: 'jumpToStep', index: last })
    const folded = selectScene(jumped).canvas
    expect(folded.folded?.open).toBe(false)
    expect(folded.cards.length).toBeLessThanOrEqual(2)

    const all = selectScene(reducer(jumped, { type: 'allCardsToggled' })).canvas
    expect(all.cards.length).toBe(folded.cards.length + folded.folded!.cards.length)
    expect(all.folded?.open).toBe(true)

    const again = selectScene(reducer(reducer(jumped, { type: 'allCardsToggled' }), { type: 'allCardsToggled' })).canvas
    expect(again.cards.map((card) => card.key)).toEqual(folded.cards.map((card) => card.key))
  })
})
