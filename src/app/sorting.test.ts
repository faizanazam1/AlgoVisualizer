// Sorting animation (DESIGN.md sections 10 and 18; ticket 20; D44), through the app store: each test loads a golden Trace,
// finds the Step it checks by the cells it shows, and asserts on the Scene. Cells are matched by value between two
// consecutive Steps, and the sorted region is the cells that already hold their final value and never change again.
import { describe, expect, it } from 'vitest'
import { loadFixture, openTrace } from '../testing/fixtures'
import type { ArrayRow, CanvasScene, CardScene } from '../structures/cards'
import { selectScene, type Scene } from './scene'
import { reducer, type AppState } from './store'

function sceneAt(state: AppState, index: number): Scene {
  return selectScene(reducer(state, { type: 'jumpToStep', index }))
}

function cardByKey(canvas: CanvasScene, key: string): CardScene {
  const card = canvas.cards.find((c) => c.key === key)
  if (!card) throw new Error(`no Card ${key}; have ${canvas.cards.map((c) => c.key).join(', ')}`)
  return card
}

function rowOf(card: CardScene): ArrayRow {
  if (card.body.kind !== 'array') throw new Error(`${card.key} is not an array`)
  return card.body.rows[0]
}

// The Steps where the list `key` shows exactly `cells` (its values, comma-separated).
function stepsShowing(state: AppState, key: string, cells: string): number[] {
  const found: number[] = []
  for (let k = 0; k < state.trace!.length; k++) {
    const card = sceneAt(state, k).canvas.cards.find((c) => c.key === key)
    if (card && rowOf(card).cells.join(',') === cells) found.push(k)
  }
  return found
}

// The Step of a run where the list `key` shows `cells` and `test` holds; fails the test when there is none.
function stepShowing(state: AppState, key: string, cells: string, test: (row: ArrayRow) => boolean = () => true): number {
  const k = stepsShowing(state, key, cells).find((step) => test(rowOf(cardByKey(sceneAt(state, step).canvas, key))))
  if (k === undefined) throw new Error(`no Step shows ${cells} as ${key}`)
  return k
}

describe('cells are matched by value between two Steps (ticket 20; D44)', () => {
  it('a swap slides each value to the other place: the cell holding 1 came from index 1', () => {
    const state = openTrace(loadFixture('sorting_moves'))
    const k = stepShowing(state, '<module>::nums', '1,3,3,2', (row) => row.from[0] === 1)
    const row = rowOf(cardByKey(sceneAt(state, k).canvas, '<module>::nums'))
    expect(row.previous).toBe(k - 1)
    expect(row.from.slice(0, 2)).toEqual([1, 0])
  })

  it('a shift moves several cells one place along: the 5 moves from the end to index 1, the rest move up', () => {
    const state = openTrace(loadFixture('sorting_shift'))
    const k = stepShowing(state, '<module>::items', '1,5,2,3,4')
    expect(rowOf(cardByKey(sceneAt(state, k).canvas, '<module>::items')).from).toEqual([0, 4, 1, 2, 3])
  })

  it('duplicates are matched to the nearest old cell with their value, and a tie goes to the lower index', () => {
    const state = openTrace(loadFixture('sorting_moves'))
    // [3, 1, 3, 2] -> [1, 3, 3, 2]: the new 3 at index 1 is a tie between old indices 0 and 2, so it takes old 0.
    const k = stepShowing(state, '<module>::nums', '1,3,3,2')
    expect(rowOf(cardByKey(sceneAt(state, k).canvas, '<module>::nums')).from).toEqual([1, 0, 2, 3])
  })

  it('a change that is not a rearrangement updates its cells in place', () => {
    const state = openTrace(loadFixture('gallery_climbing_stairs'))
    // ways is written cell by cell as the table fills: the new values are not the old ones in another order.
    const k = stepShowing(state, 'climb_stairs::ways', '1,1,2,0,0,0', (row) => row.previous !== null && row.writes.length > 0)
    expect(rowOf(cardByKey(sceneAt(state, k).canvas, 'climb_stairs::ways')).from).toEqual([0, 1, 2, 3, 4, 5])
  })

  it('a new list has no source cells, so its cells appear in place', () => {
    const state = openTrace(loadFixture('sorting_moves'))
    const k = stepShowing(state, '<module>::nums', '3,1,3,2')
    const row = rowOf(cardByKey(sceneAt(state, k).canvas, '<module>::nums'))
    expect(row.from).toEqual([-1, -1, -1, -1])
  })
})

describe('the sorted region (ticket 20)', () => {
  it('a cell is shaded once it holds its final value and never changes again', () => {
    const state = openTrace(loadFixture('sorting_moves'))
    // [1, 3, 2, 3] is the final list. Cells 0 and 3 are final before the last rearrangement, so they are shaded there.
    const k = stepShowing(state, '<module>::nums', '1,3,2,3', (row) => row.sorted.length === 2)
    expect(rowOf(cardByKey(sceneAt(state, k).canvas, '<module>::nums')).sorted).toEqual([0, 3])
  })

  it('every shaded cell already holds its final value at the Step where it is shaded', () => {
    const state = openTrace(loadFixture('sorting_moves'))
    const final = rowOf(cardByKey(sceneAt(state, state.trace!.length - 1).canvas, '<module>::nums')).cells
    for (let k = 0; k < state.trace!.length; k++) {
      const card = sceneAt(state, k).canvas.cards.find((c) => c.key === '<module>::nums')
      if (!card) continue
      const row = rowOf(card)
      for (const j of row.sorted) expect(row.cells[j], `Step ${k}, cell ${j}`).toBe(final[j])
    }
  })

  it('at the end of the run the whole list is shaded', () => {
    const state = openTrace(loadFixture('sorting_moves'))
    const last = state.trace!.length - 1
    expect(rowOf(cardByKey(sceneAt(state, last).canvas, '<module>::nums')).sorted).toEqual([0, 1, 2, 3])
  })

  it('a list nobody rearranges is never shaded, though its values never change', () => {
    const state = openTrace(loadFixture('gallery_two_sum_ii'))
    for (let k = 0; k < state.trace!.length; k++) {
      const card = sceneAt(state, k).canvas.cards.find((c) => c.key.endsWith('::numbers'))
      if (card) expect(rowOf(card).sorted).toEqual([])
    }
  })
})
