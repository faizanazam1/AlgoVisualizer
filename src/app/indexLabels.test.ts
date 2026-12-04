// Index Labels, slice bands, read and write highlights (DESIGN.md sections 5, 6 and 14; ticket 12), through the app
// store: each test loads a golden Trace, moves to a Step and asserts on the Scene. Steps are found by what the
// Selected Frame holds at them, so the tests do not depend on exact Step numbers.
import { describe, expect, it } from 'vitest'
import type { Frame } from '../trace/types'
import { loadFixture, openTrace } from '../testing/fixtures'
import type { CardScene, CanvasScene } from '../structures/cards'
import { selectScene, type Scene } from './scene'
import { reducer, type AppState } from './store'

function sceneAt(state: AppState, index: number): Scene {
  return selectScene(reducer(state, { type: 'jumpToStep', index }))
}

// The first Step where the innermost Frame satisfies `test`. Fails the test when there is none.
function stepWhere(state: AppState, test: (frame: Frame, k: number) => boolean): number {
  const trace = state.trace!
  for (let k = 0; k < trace.length; k++) {
    const frame = trace.stackAt(k).at(-1)!
    if (test(frame, k)) return k
  }
  throw new Error('no Step matches')
}

// The Steps where the innermost Frame satisfies `test`, in order.
function stepsWhere(state: AppState, test: (frame: Frame, k: number) => boolean): number[] {
  const trace = state.trace!
  const found: number[] = []
  for (let k = 0; k < trace.length; k++) {
    if (test(trace.stackAt(k).at(-1)!, k)) found.push(k)
  }
  return found
}

function cardByKey(canvas: CanvasScene, key: string): CardScene {
  const card = canvas.cards.find((c) => c.key === key)
  if (!card) throw new Error(`no Card ${key}; have ${canvas.cards.map((c) => c.key).join(', ')}`)
  return card
}

// The one row of an array Card (every test here has one list per Card).
function rowOf(card: CardScene) {
  if (card.body.kind !== 'array') throw new Error(`${card.key} is not an array`)
  return card.body.rows[0]
}

// The integer a local of a Frame holds, or undefined (a bool, a float or no such local).
function intOf(frame: Frame, name: string): number | undefined {
  const value = frame.locals[name]
  return value?.k === 'prim' && typeof value.v === 'number' ? value.v : undefined
}

describe('Index Labels on the Card of the array they index (D37)', () => {
  it('an index in a helper that aliases the caller array labels the caller array Card, under its cell', () => {
    const state = openTrace(loadFixture('labels_helper_alias'))
    const k = stepWhere(state, (frame) => frame.func === 'helper' && frame.line === 6)
    const scene = sceneAt(state, k)
    const xs = cardByKey(scene.canvas, '<module>::xs')
    // In helper, `arr` is the caller's xs: the Label lands on xs, under cell 2, and the Card keeps xs's key.
    expect(rowOf(xs).labels).toEqual([{ name: 'j', value: 2, cell: 2, text: 'j' }])
    expect(xs.title).toBe('arr')
    expect(cardByKey(scene.canvas, '<module>::ys').body.kind === 'array' && rowOf(cardByKey(scene.canvas, '<module>::ys')).labels).toEqual([])
  })

  it('an index bound to several arrays labels each of them', () => {
    const state = openTrace(loadFixture('labels_helper_alias'))
    const k = stepWhere(state, (frame) => frame.func === 'both' && frame.line === 2)
    const scene = sceneAt(state, k)
    const expected = [{ name: 'i', value: 1, cell: 1, text: 'i' }]
    expect(rowOf(cardByKey(scene.canvas, '<module>::xs')).labels).toEqual(expected)
    expect(rowOf(cardByKey(scene.canvas, '<module>::ys')).labels).toEqual(expected)
  })

  it('a bound index is drawn only as a Label: it is left out of the Value strip, other values stay', () => {
    const state = openTrace(loadFixture('labels_helper_alias'))
    const both = sceneAt(state, stepWhere(state, (frame) => frame.func === 'both' && frame.line === 2))
    expect(both.values.items.map((item) => item.name)).not.toContain('i')
    const helper = sceneAt(state, stepWhere(state, (frame) => frame.func === 'helper' && frame.line === 6))
    expect(helper.values.items.map((item) => item.name)).not.toContain('j')
  })

  it('an index whose Card is hidden stays in the Value strip, since no Label is drawn for it', () => {
    let state = openTrace(loadFixture('labels_helper_alias'))
    const k = stepWhere(state, (frame) => frame.func === 'helper' && frame.line === 6)
    state = reducer(state, { type: 'cardHiddenToggled', key: '<module>::xs' })
    const scene = sceneAt(state, k)
    expect(scene.values.items.map((item) => item.name)).toContain('j')
  })

  it('an index equal to the length is a ghost cell just past the end; the ghost takes space in the Card', () => {
    const state = openTrace(loadFixture('labels_edges'))
    const k = stepWhere(state, (frame) => frame.func === 'at' && intOf(frame, 'k') === 3)
    const card = cardByKey(sceneAt(state, k).canvas, '<module>::nums')
    expect(rowOf(card).count).toBe(3)
    expect(rowOf(card).labels).toEqual([{ name: 'k', value: 3, cell: 3, text: 'k' }])
    // Three cells plus the ghost cell reserved in the Card (D37): 4 x 56 px.
    expect(card.size.width).toBe(224)
  })

  it('an index beyond the end is a Label at the end edge, with its value as the marker', () => {
    const state = openTrace(loadFixture('labels_edges'))
    const k = stepWhere(state, (frame) => frame.func === 'at' && intOf(frame, 'k') === 7)
    const row = rowOf(cardByKey(sceneAt(state, k).canvas, '<module>::nums'))
    expect(row.labels).toEqual([{ name: 'k', value: 7, edge: 'end', text: 'k → 7' }])
  })

  it('a negative index is drawn on the real cell it refers to, labelled with its value', () => {
    const state = openTrace(loadFixture('labels_edges'))
    const k = stepWhere(state, (frame) => frame.func === 'at' && intOf(frame, 'k') === -1)
    const row = rowOf(cardByKey(sceneAt(state, k).canvas, '<module>::nums'))
    expect(row.labels).toEqual([{ name: 'k', value: -1, cell: 2, text: 'k=-1' }])
  })

  it('a negative index beyond the start is a Label at the start edge', () => {
    const state = openTrace(loadFixture('labels_edges'))
    const k = stepWhere(state, (frame) => frame.func === 'at' && intOf(frame, 'k') === -9)
    const row = rowOf(cardByKey(sceneAt(state, k).canvas, '<module>::nums'))
    expect(row.labels).toEqual([{ name: 'k', value: -9, edge: 'start', text: 'k=-9 ←' }])
  })

  it('a slice draws a band over cells i to j-1 only on the Steps where its line runs', () => {
    const state = openTrace(loadFixture('labels_slice_band'))
    const onLine = stepWhere(state, (frame) => frame.func === 'window_sum' && frame.line === 2)
    const row = rowOf(cardByKey(sceneAt(state, onLine).canvas, '<module>::nums'))
    expect(row.bands).toEqual([{ from: 1, to: 4 }])
    expect(row.labels).toEqual([
      { name: 'i', value: 1, cell: 1, text: 'i' },
      { name: 'j', value: 4, cell: 4, text: 'j' },
    ])

    const later = stepWhere(state, (frame, k) => frame.func === 'window_sum' && frame.line === 3 && k > onLine)
    expect(rowOf(cardByKey(sceneAt(state, later).canvas, '<module>::nums')).bands).toEqual([])
  })

  it('a for-loop target over range(i, n) gets its Index Label (ticket 42): j is a Label, and n, the length, is not', () => {
    const state = openTrace(loadFixture('labels_for_range'))
    const k = stepWhere(state, (frame) => frame.func === 'window' && frame.line === 4 && intOf(frame, 'j') === 3)
    const row = rowOf(cardByKey(sceneAt(state, k).canvas, 'window::nums'))
    // i = 2 is linked to j through the loop, so both are Labels; n = 5 would be an end-edge Label if it were linked.
    expect([...row.labels].sort((a, b) => a.name.localeCompare(b.name))).toEqual([
      { name: 'i', value: 2, cell: 2, text: 'i' },
      { name: 'j', value: 3, cell: 3, text: 'j' },
    ])
    expect(row.labels.some((label) => label.name === 'n')).toBe(false)
  })
})

describe('read highlights on the current line (D18, D37)', () => {
  it('the cells that the current line reads are listed, from the current locals', () => {
    const state = openTrace(loadFixture('gallery_two_sum_ii'))
    const first = stepWhere(state, (frame) => frame.func === 'two_sum' && frame.line === 6)
    expect(rowOf(cardByKey(sceneAt(state, first).canvas, 'two_sum::numbers')).reads).toEqual([0, 3])
    const second = stepsWhere(state, (frame) => frame.func === 'two_sum' && frame.line === 6)[1]
    expect(rowOf(cardByKey(sceneAt(state, second).canvas, 'two_sum::numbers')).reads).toEqual([0, 2])
  })

  it('reads with arithmetic are evaluated, and an index with a call is not (user code never runs again)', () => {
    const state = openTrace(loadFixture('labels_read_expressions'))
    // i = 4 in pick. Line 2 reads nums[i * 2 // 3] = nums[2], which is plain arithmetic, so cell 2 is read.
    const line2 = stepWhere(state, (frame) => frame.func === 'pick' && frame.line === 2)
    expect(rowOf(cardByKey(sceneAt(state, line2).canvas, '<module>::nums')).reads).toEqual([2])
    // Line 3 reads nums[min(i, 3)]: a call is not evaluated, so no cell is highlighted.
    const line3 = stepWhere(state, (frame) => frame.func === 'pick' && frame.line === 3)
    expect(rowOf(cardByKey(sceneAt(state, line3).canvas, '<module>::nums')).reads).toEqual([])
  })

  it('a written cell is listed as written, separately from the cells that are read', () => {
    const state = openTrace(loadFixture('labels_reads_and_writes'))
    const readingStep = stepWhere(state, (frame) => frame.func === '<module>' && frame.line === 3 && intOf(frame, 'i') === 2)
    const reads = rowOf(cardByKey(sceneAt(state, readingStep).canvas, '<module>::nums'))
    expect(reads.reads).toEqual([1])
    expect(reads.writes).toEqual([])

    // The loop header after the body that wrote cell 1 still shows i = 1 (the tracer records the jump back before i
    // advances), so that Step shows cell 1 as written, and nothing as read.
    const afterFirstWrite = stepWhere(state, (frame) => frame.func === '<module>' && frame.line === 2 && intOf(frame, 'i') === 1)
    const written = rowOf(cardByKey(sceneAt(state, afterFirstWrite).canvas, '<module>::nums'))
    expect(written.writes).toEqual([1])
    expect(written.reads).toEqual([])

    // The loop header after the body that wrote cell 2 (i = 2) shows cell 2 as written.
    const afterSecondWrite = stepWhere(state, (frame) => frame.func === '<module>' && frame.line === 2 && intOf(frame, 'i') === 2)
    expect(rowOf(cardByKey(sceneAt(state, afterSecondWrite).canvas, '<module>::nums')).writes).toEqual([2])
  })

  it('the Index Label of the loop variable sits on the cell it indexes', () => {
    const state = openTrace(loadFixture('labels_reads_and_writes'))
    const k = stepWhere(state, (frame) => frame.func === '<module>' && frame.line === 3 && intOf(frame, 'i') === 1)
    const row = rowOf(cardByKey(sceneAt(state, k).canvas, '<module>::nums'))
    expect(row.labels).toEqual([{ name: 'i', value: 1, cell: 1, text: 'i' }])
    expect(sceneAt(state, k).values.items.map((item) => item.name)).not.toContain('i')
  })
})

describe('gallery programs as Scene tests', () => {
  it('Two Sum II: the two pointers are Labels on their cells, the Card keeps its parameter key, and the values stay out of the strip', () => {
    const state = openTrace(loadFixture('gallery_two_sum_ii'))
    const k = stepWhere(state, (frame) => frame.func === 'two_sum' && frame.line === 6)
    const scene = sceneAt(state, k)
    const card = cardByKey(scene.canvas, 'two_sum::numbers')
    expect(card.title).toBe('numbers')
    expect(card.view).toBe('array')
    expect(rowOf(card).labels).toEqual([
      { name: 'left', value: 0, cell: 0, text: 'left' },
      { name: 'right', value: 3, cell: 3, text: 'right' },
    ])
    const strip = scene.values.items.map((item) => item.name)
    expect(strip).toEqual(expect.arrayContaining(['target']))
    expect(strip).not.toContain('left')
    expect(strip).not.toContain('right')
  })

  it('binary search: mid is a Label on the probed cell, which is read', () => {
    const state = openTrace(loadFixture('gallery_binary_search'))
    const probe = stepWhere(state, (frame) => frame.func === 'search' && frame.line === 7)
    const card = cardByKey(sceneAt(state, probe).canvas, 'search::nums')
    expect(card.title).toBe('nums')
    expect(rowOf(card).count).toBe(4)
    // lo and hi index nums too, because mid is computed from them (D57): both are Labels on this Card.
    expect(rowOf(card).labels).toEqual([
      { name: 'mid', value: 2, cell: 2, text: 'mid' },
      { name: 'lo', value: 0, cell: 0, text: 'lo' },
      { name: 'hi', value: 4, cell: 4, text: 'hi' },
    ])
    expect(rowOf(card).reads).toEqual([2])
    expect(sceneAt(state, probe).values.items.map((item) => item.name)).not.toEqual(expect.arrayContaining(['lo', 'hi', 'mid']))
  })

  it('binary search (D57): hi = len(nums) is a Label on the ghost cell before any probe, and lo on cell 0', () => {
    const state = openTrace(loadFixture('gallery_binary_search'))
    const start = stepWhere(state, (frame) => frame.func === 'search' && frame.line === 5)
    const row = rowOf(cardByKey(sceneAt(state, start).canvas, 'search::nums'))
    expect(row.count).toBe(4)
    expect(row.labels).toEqual([
      { name: 'lo', value: 0, cell: 0, text: 'lo' },
      { name: 'hi', value: 4, cell: 4, text: 'hi' },
    ])
  })

  it('binary search (D57): at the return, lo is 4 and sits on the ghost cell, with hi beside it', () => {
    const state = openTrace(loadFixture('gallery_binary_search'))
    const end = stepWhere(state, (frame) => frame.func === 'search' && frame.line === 11)
    const row = rowOf(cardByKey(sceneAt(state, end).canvas, 'search::nums'))
    expect(row.labels).toEqual([
      { name: 'mid', value: 3, cell: 3, text: 'mid' },
      { name: 'lo', value: 4, cell: 4, text: 'lo' },
      { name: 'hi', value: 4, cell: 4, text: 'hi' },
    ])
    expect(sceneAt(state, end).values.items.map((item) => item.name)).toEqual(['target'])
  })

  it('two-pointer scan (D57): labels reach a pointer through `k = lo` and `lo = start`, and a step through `k += step`', () => {
    const state = openTrace(loadFixture('labels_derived'))
    const k2 = stepWhere(state, (frame) => frame.func === 'scan' && frame.line === 5 && intOf(frame, 'k') === 2)
    const scene = sceneAt(state, k2)
    const row = rowOf(cardByKey(scene.canvas, 'scan::nums'))
    const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name)
    expect([...row.labels].sort(byName)).toEqual([
      { name: 'k', value: 2, cell: 2, text: 'k' },
      { name: 'lo', value: 0, cell: 0, text: 'lo' },
      { name: 'start', value: 0, cell: 0, text: 'start' },
      { name: 'step', value: 2, cell: 2, text: 'step' },
    ])
    expect(row.reads).toEqual([2])
    expect(scene.values.items.map((item) => item.name)).toEqual([])
  })
})

describe('identity keys skip self and cls (ticket 11 open item, ticket 12)', () => {
  it('an object built in __init__ takes its key from the variable that receives it', () => {
    const state = openTrace(loadFixture('structures_nodes_in_list'))
    const scene = sceneAt(state, state.trace!.length - 1)
    expect(scene.canvas.cards.map((card) => card.key)).toEqual(['<module>::first', '<module>::nodes'])
  })

  it('an object that nothing else names keeps the self key, which is still unique', () => {
    const state = openTrace(loadFixture('structures_constructed_unbound'))
    const scene = sceneAt(state, state.trace!.length - 1)
    expect(scene.canvas.cards.map((card) => card.key)).toEqual(['Node.__init__::self'])
  })
})
