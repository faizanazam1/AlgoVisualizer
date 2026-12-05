// Grids (ticket 21) and the visited overlay (ticket 22), through the app store: each test loads a golden Trace, moves to a
// Step and asserts on the Scene. Steps are found by what the innermost Frame holds at them (as indexLabels.test.ts).
import { describe, expect, it } from 'vitest'
import type { Frame } from '../trace/types'
import { loadFixture, openTrace, withAllCards } from '../testing/fixtures'
import type { CardScene, CanvasScene } from '../structures/cards'
import type { GridBody } from '../structures/grid'
import { selectScene, type Scene } from './scene'
import { reducer, type AppState } from './store'

function sceneAt(state: AppState, index: number): Scene {
  return selectScene(reducer(withAllCards(state), { type: 'jumpToStep', index }))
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

function gridOf(card: CardScene): GridBody {
  if (card.body.kind !== 'grid') throw new Error(`${card.key} is not drawn as a grid`)
  return card.body
}

// The integer a local holds, for the predicates below.
function intOf(frame: Frame, name: string): number | undefined {
  const value = frame.locals[name]
  return value?.k === 'prim' && typeof value.v === 'number' ? value.v : undefined
}

describe('ticket 21: grids (D58, D59)', () => {
  it('a list of lists of primitives is a grid, and ragged rows are allowed (Pascal\'s triangle)', () => {
    const state = openTrace(loadFixture('grids_pascal'))
    const last = sceneAt(state, state.trace!.length - 1)
    const rows = cardByKey(last.canvas, 'pascal::rows')
    expect(rows.view).toBe('grid')
    expect(gridOf(rows).cells).toEqual([['1'], ['1', '1'], ['1', '2', '1'], ['1', '3', '3', '1']])
  })

  it('dp = [] is an empty grid from its first Step, and stays a grid as it becomes a table', () => {
    const state = openTrace(loadFixture('grids_dp_empty'))
    // Line 3 is the first line after `dp = []`: dp is already a Card there, with no rows yet.
    const first = stepWhere(state, (frame) => frame.func === 'unique_paths' && frame.line === 3)
    const empty = cardByKey(sceneAt(state, first).canvas, 'unique_paths::dp')
    expect(empty.view).toBe('grid')
    expect(gridOf(empty).rowCount).toBe(0)
    const end = cardByKey(sceneAt(state, state.trace!.length - 1).canvas, 'unique_paths::dp')
    expect(end.view).toBe('grid')
    expect(gridOf(end).cells).toEqual([
      ['1', '1', '1'],
      ['1', '2', '3'],
    ])
  })

  it('a list of same-length tuples is an array with tuple cells, and a grid is offered as its alternative', () => {
    const state = openTrace(loadFixture('grids_tuples'))
    const intervals = cardByKey(sceneAt(state, state.trace!.length - 1).canvas, 'total_width::intervals')
    expect(intervals.view).toBe('array')
    expect(intervals.views.map((v) => v.view)).toEqual(['array', 'grid', 'raw'])
    expect(intervals.body.kind === 'array' && intervals.body.rows[0].cells).toEqual(['(1, 4)', '(2, 6)', '(8, 9)'])
  })

  it('a dict whose keys are all int pairs offers a grid, and the hash map stays the default', () => {
    const state = openTrace(loadFixture('grids_memo'))
    const memo = cardByKey(sceneAt(state, state.trace!.length - 1).canvas, 'paths::memo')
    expect(memo.view).toBe('hashMap')
    expect(memo.views.map((v) => v.view)).toEqual(['hashMap', 'grid', 'raw'])
  })

  it('a dict whose keys are all single ints offers an array, and the hash map stays the default', () => {
    const state = openTrace(loadFixture('grids_memo'))
    const squares = cardByKey(sceneAt(state, state.trace!.length - 1).canvas, '<module>::squares')
    expect(squares.view).toBe('hashMap')
    expect(squares.views.map((v) => v.view)).toEqual(['hashMap', 'array', 'raw'])
    // Chosen as an array, the values sit at their keys: 0, 1 and 4.
    const chosen = reducer(state, { type: 'jumpToStep', index: state.trace!.length - 1 })
    const asArray = reducer(chosen, { type: 'cardViewChosen', key: '<module>::squares', view: 'array' })
    const card = cardByKey(selectScene(asArray).canvas, '<module>::squares')
    expect(card.body.kind === 'array' && card.body.rows[0].cells).toEqual(['0', '1', '4'])
  })

  it('grid[r][c]: r labels the row on the left edge, c labels the column on top, and the cell is read (D37)', () => {
    const state = openTrace(loadFixture('gallery_number_of_islands'))
    const k = stepWhere(state, (frame) => frame.func === 'dfs' && frame.line === 5 && intOf(frame, 'r') === 0 && intOf(frame, 'c') === 0)
    const grid = gridOf(cardByKey(sceneAt(state, k).canvas, 'num_islands::grid'))
    expect(grid.rowLabels).toEqual([{ at: 0, text: 'r' }])
    expect(grid.colLabels).toEqual([{ at: 0, text: 'c' }])
    expect(grid.reads).toEqual([[0, 0]])
    // The Labels are drawn, so they are not repeated as plain values (D37).
    expect(sceneAt(state, k).canvas.labelled).toEqual(expect.arrayContaining(['r', 'c']))
  })

  it('read highlights on a grid use the same evaluator as the 1-D reads: dp[i - 1][j] and dp[i][j - 1] (ticket 12)', () => {
    const state = openTrace(loadFixture('grids_dp_empty'))
    // Line 7 at i = 1, j = 1 reads the cell above (0, 1) and the cell to the left (1, 0).
    const k = stepWhere(state, (frame) => frame.func === 'unique_paths' && frame.line === 7 && intOf(frame, 'i') === 1 && intOf(frame, 'j') === 1)
    expect(gridOf(cardByKey(sceneAt(state, k).canvas, 'unique_paths::dp')).reads).toEqual([
      [0, 1],
      [1, 0],
    ])
  })

  it('a written cell is reported as written, apart from the reads (dashed outline, ticket 21)', () => {
    const state = openTrace(loadFixture('grids_dp_empty'))
    // The first Step whose heap delta changes a cell: dp[1][1] is written on the line after line 7.
    const k = stepWhere(state, (_frame, step) => {
      const card = sceneAt(state, step).canvas.cards.find((c) => c.key === 'unique_paths::dp')
      return card?.body.kind === 'grid' && card.body.writes.length > 0
    })
    expect(gridOf(cardByKey(sceneAt(state, k).canvas, 'unique_paths::dp')).writes).toEqual([[1, 1]])
  })
})

describe('ticket 22: the visited overlay (D17, D24)', () => {
  it('a set of int pairs that indexes a grid is an overlay on the grid Card, not a Card of its own', () => {
    const state = openTrace(loadFixture('gallery_number_of_islands'))
    // Line 8 runs after visited.add((r, c)) on line 7, so (0, 0) is visited there.
    const k = stepWhere(state, (frame) => frame.func === 'dfs' && frame.line === 8)
    const scene = sceneAt(state, k)
    expect(scene.canvas.cards.map((c) => c.key)).toEqual(['num_islands::grid'])
    expect(scene.canvas.overlays.map((o) => [o.key, o.onto, o.view])).toEqual([['num_islands::visited', 'num_islands::grid', 'overlay']])
    // The visited cells are drawn on the grid: (0, 0) is visited at this line.
    expect(gridOf(cardByKey(scene.canvas, 'num_islands::grid')).overlays).toContainEqual({
      row: 0,
      col: 0,
      kind: 'visited',
      order: 1,
      key: 'num_islands::visited',
    })
  })

  it('the overlay control offers the overlay and the set\'s own View, and choosing the set shows it as its own Card', () => {
    const state = openTrace(loadFixture('gallery_number_of_islands'))
    const k = stepWhere(state, (frame) => frame.func === 'dfs' && frame.line === 8)
    const control = sceneAt(state, k).canvas.overlays[0]
    expect(control.views.map((v) => v.view)).toEqual(['overlay', 'set'])
    const asSet = reducer(reducer(state, { type: 'jumpToStep', index: k }), { type: 'cardViewChosen', key: 'num_islands::visited', view: 'set' })
    const scene = selectScene(asSet)
    expect(scene.canvas.overlays).toEqual([])
    expect(cardByKey(scene.canvas, 'num_islands::visited').view).toBe('set')
  })

  it('a set whose pair is outside the grid stays a Set Card (the bounds must match at every Step)', () => {
    const state = openTrace(loadFixture('grids_overlay_outside'))
    const scene = sceneAt(state, state.trace!.length - 1)
    expect(scene.canvas.overlays).toEqual([])
    expect(cardByKey(scene.canvas, '<module>::seen').view).toBe('set')
    // The set is not offered the overlay either: its pair is not on the grid.
    expect(cardByKey(scene.canvas, '<module>::seen').views.map((v) => v.view)).toEqual(['set', 'raw'])
  })

  it('a queue of pairs in grid BFS highlights its cells as queued, numbered in their order, apart from the visited cells', () => {
    const state = openTrace(loadFixture('grids_overlay_bfs'))
    // Line 8 is before the first pop: the queue holds the start cell, and the visited set holds it too.
    const k = stepWhere(state, (frame) => frame.func === 'flood' && frame.line === 8)
    const scene = sceneAt(state, k)
    expect(scene.canvas.cards.map((c) => c.key)).toEqual(['flood::grid'])
    const cells = gridOf(cardByKey(scene.canvas, 'flood::grid')).overlays
    expect(cells).toContainEqual({ row: 0, col: 0, kind: 'queued', order: 1, key: 'flood::queue' })
    expect(cells).toContainEqual({ row: 0, col: 0, kind: 'visited', order: 1, key: 'flood::seen' })
    expect(scene.canvas.overlays.map((o) => o.key).sort()).toEqual(['flood::queue', 'flood::seen'])
  })
})

describe('ticket 32: written cells in tuple and dict grids (ticket 12 rule)', () => {
  // The Scene at Step k with the Card `key` drawn as a grid (its view is chosen, as the user would).
  function gridSceneAt(state: AppState, k: number, key: string): Scene {
    // Every Card is shown: the test is about what a grid Card draws, not which Cards are focused (ticket 79, D106).
    const jumped = reducer(withAllCards(state), { type: 'jumpToStep', index: k })
    return selectScene(reducer(jumped, { type: 'cardViewChosen', key, view: 'grid' }))
  }

  it('a list of lists still marks its written cells, and a Step that writes nothing marks none', () => {
    const state = openTrace(loadFixture('grids_dp_empty'))
    const last = state.trace!.length - 1
    expect(gridOf(cardByKey(gridSceneAt(state, last, 'unique_paths::dp').canvas, 'unique_paths::dp')).writes).toEqual([])
  })

  it('a tuple grid marks only the cell whose tuple is replaced at the Step, and no other cell', () => {
    const state = openTrace(loadFixture('grids_tuple_writes'))
    // `points[i] = (x, y + 1)` in bump replaces the tuple at (1, 1); the outer list is in that Step's heap delta.
    const k = stepWhere(state, (_frame, step) => {
      const card = gridSceneAt(state, step, '<module>::points').canvas.cards.find((c) => c.key === '<module>::points')
      return card?.body.kind === 'grid' && card.body.writes.length > 0
    })
    expect(Object.keys(state.trace!.step(k).heapDelta)).toEqual(['1'])
    const grid = gridOf(cardByKey(gridSceneAt(state, k, '<module>::points').canvas, '<module>::points'))
    expect(grid.writes).toEqual([[1, 1]])
  })

  it('a tuple grid writes nothing at a Step that does not change the list, and nothing at Step 0', () => {
    const state = openTrace(loadFixture('grids_tuple_writes'))
    const last = state.trace!.length - 1
    expect(gridOf(cardByKey(gridSceneAt(state, last, '<module>::points').canvas, '<module>::points')).writes).toEqual([])
    // Step 0 is before any grid is bound: no Card drawn there marks a write.
    const drawn = sceneAt(state, 0).canvas.cards.filter((c) => c.body.kind === 'grid')
    expect(drawn.every((c) => c.body.kind === 'grid' && c.body.writes.length === 0)).toBe(true)
  })

  it('a dict grid marks the cell whose key is added at the Step, and nothing else', () => {
    const state = openTrace(loadFixture('grids_memo'))
    // `memo[(r, c)] = ...` adds the key (1, 1) in paths(2, 2); the dict's first Step as a grid is its creation (no writes).
    const k = stepWhere(state, (_frame, step) => {
      const card = gridSceneAt(state, step, 'paths::memo').canvas.cards.find((c) => c.key === 'paths::memo')
      return card?.body.kind === 'grid' && card.body.writes.length > 0
    })
    const grid = gridOf(cardByKey(gridSceneAt(state, k, 'paths::memo').canvas, 'paths::memo'))
    expect(grid.writes).toEqual([[1, 1]])
  })

  it('a dict grid writes nothing at a Step that does not change the dict', () => {
    const state = openTrace(loadFixture('grids_memo'))
    const last = state.trace!.length - 1
    expect(gridOf(cardByKey(gridSceneAt(state, last, 'paths::memo').canvas, 'paths::memo')).writes).toEqual([])
  })
})

describe('ticket 50: which grid a visited overlay is drawn on (D60)', () => {
  it('with two same-size grids, the visited overlay is drawn on grid, the first one, and not on dist', () => {
    const state = openTrace(loadFixture('grids_overlay_two_grids'))
    // Line 24 runs after visited.add((nr, nc)) on line 23, so the visited set holds the start cell and (0, 1) there.
    const k = stepWhere(state, (frame) => frame.func === 'bfs' && frame.line === 24)
    const scene = sceneAt(state, k)
    // The visited set is drawn on grid; the queue of pairs is drawn on grid too, and nothing is drawn on dist.
    const visited = scene.canvas.overlays.find((o) => o.key.endsWith('::visited'))
    expect(visited?.onto).toBe('<module>::grid')
    expect(scene.canvas.overlays.every((o) => o.onto === '<module>::grid')).toBe(true)
    expect(gridOf(cardByKey(scene.canvas, '<module>::grid')).overlays).toContainEqual(
      expect.objectContaining({ row: 0, col: 0, kind: 'visited' }),
    )
    expect(gridOf(cardByKey(scene.canvas, '<module>::grid')).overlays).toContainEqual(
      expect.objectContaining({ row: 0, col: 1, kind: 'visited' }),
    )
    expect(gridOf(cardByKey(scene.canvas, '<module>::dist')).overlays).toEqual([])
  })
})
