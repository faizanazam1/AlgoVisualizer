// The Selected Frame, the Frame preview, the call stack and the recursion tree through the app store (DESIGN.md sections 5,
// 10; D61, D62; ticket 18). Each test presses the reducer and reads the Scene, as the page does.
import { describe, expect, it } from 'vitest'
import { loadFixture, openTrace, withAllCards } from '../testing/fixtures'
import { initialState, reducer, type AppState, type Action } from './store'
import { selectScene, type Scene } from './scene'

const press = (state: AppState, ...actions: Action[]) => actions.reduce(reducer, state)
const at = (state: AppState, index: number) => press(withAllCards(state), { type: 'jumpToStep', index })

// The index Labels drawn on the array Cards of a Scene: name, cell and text.
function labelsOf(scene: Scene) {
  return scene.canvas.cards.flatMap((card) =>
    card.body.kind === 'array' ? card.body.rows.flatMap((row) => row.labels.map(({ name, cell, text }) => ({ name, cell, text }))) : [],
  )
}

// The Card whose array row holds exactly these cells, so a test can follow one list by its contents.
function cardHolding(scene: Scene, cells: string[]) {
  return scene.canvas.cards.find((card) => card.body.kind === 'array' && JSON.stringify(card.body.rows[0]?.cells) === JSON.stringify(cells))
}

describe('the Selected Frame (ticket 18; D27)', () => {
  it('the innermost Frame is selected by default, and its Labels are drawn', () => {
    // Step 13 returns from frame 5, the innermost Frame, whose i is 3: past the end of the three-item list (a ghost cell).
    const state = at(openTrace(loadFixture('frames_walk')), 13)
    const scene = selectScene(state)
    expect(labelsOf(scene)).toEqual([{ name: 'i', cell: 3, text: 'i' }])
    expect(scene.callStack.find((row) => row.selected)).toMatchObject({ innermost: true, selected: true })
  })

  it('choosing a Frame in the call stack moves the Labels to that Frame', () => {
    const state = at(openTrace(loadFixture('frames_walk')), 14)
    const outer = press(state, { type: 'frameSelected', id: 2 })
    const scene = selectScene(outer)
    expect(labelsOf(scene)).toEqual([{ name: 'i', cell: 0, text: 'i' }])
    expect(scene.callStack.filter((row) => row.selected).map((row) => row.frameId)).toEqual([2])
    expect(scene.callStack.find((row) => row.selected)!.innermost).toBe(false)
  })

  it('a chosen Frame keeps its choice across Steps while it stays on the stack', () => {
    const state = press(at(openTrace(loadFixture('frames_walk')), 5), { type: 'frameSelected', id: 2 })
    expect(selectScene(at(state, 13)).callStack.find((row) => row.selected)!.frameId).toBe(2)
  })

  it('a chosen Frame that has returned is not on the stack, so the innermost Frame is selected', () => {
    // Frame 3 returns at Step 15. From Step 16 on only frames 1 and 2 are on the stack, so the innermost one (2) is selected.
    const state = press(at(openTrace(loadFixture('frames_walk')), 5), { type: 'frameSelected', id: 3 })
    expect(selectScene(at(state, 12)).callStack.find((row) => row.selected)!.frameId).toBe(3)
    const after = selectScene(at(state, 16))
    expect(after.callStack.find((row) => row.selected)!.frameId).toBe(2)
  })

  it('a new run clears the chosen and previewed Frames', () => {
    const trace = loadFixture('frames_walk')
    const chosen = press(openTrace(trace), { type: 'frameSelected', id: 2 }, { type: 'frameHovered', id: 3 })
    const rerun = press(chosen, { type: 'runRequested' }, { type: 'runFinished', outcome: { kind: 'trace', trace } })
    expect(rerun.selectedFrame).toBeNull()
    expect(rerun.hoveredFrame).toBeNull()
    expect(selectScene(rerun).callStack.find((row) => row.selected)!.innermost).toBe(true)
  })

  it('choosing a Frame does not pause playback or move the Step', () => {
    const state = at(openTrace(loadFixture('frames_walk')), 5)
    const chosen = press(state, { type: 'playToggled' }, { type: 'frameSelected', id: 2 })
    expect(chosen.play.playing).toBe(true)
    expect(chosen.step).toBe(5)
  })
})

describe('the call stack and recursion tree behind the toggle (ticket 78, D105)', () => {
  it('the panels start closed, and opening them changes no Frame choice', () => {
    const state = at(openTrace(loadFixture('frames_walk')), 13)
    expect(state.framesOpen).toBe(false)
    expect(selectScene(state).framesOpen).toBe(false)
    const open = press(state, { type: 'framesToggled' })
    expect(selectScene(open).framesOpen).toBe(true)
    expect(open.selectedFrame).toBeNull()
  })

  it('closing the panels clears the chosen Frame and the preview, so the innermost Frame is the Selected Frame again', () => {
    const state = at(openTrace(loadFixture('frames_walk')), 13)
    const chosen = press(state, { type: 'framesToggled' }, { type: 'frameSelected', id: 2 })
    expect(labelsOf(selectScene(chosen))).toEqual([{ name: 'i', cell: 0, text: 'i' }])
    // Hovering the innermost Frame previews it (its Labels faded), on top of the chosen one.
    const previewing = press(chosen, { type: 'frameHovered', id: 5 })
    expect(selectScene(previewing).preview).toBe(5)

    const closed = press(previewing, { type: 'framesToggled' })
    expect(closed.framesOpen).toBe(false)
    expect(closed.selectedFrame).toBeNull()
    expect(closed.hoveredFrame).toBeNull()
    const scene = selectScene(closed)
    expect(scene.preview).toBeNull()
    expect(scene.callStack.find((row) => row.selected)!.innermost).toBe(true)
    // The Labels and the Card titles follow the innermost Frame again (i = 3, past the end of the list).
    expect(labelsOf(scene)).toEqual([{ name: 'i', cell: 3, text: 'i' }])
    expect(scene.canvas.cards.map((card) => card.title)).toEqual(selectScene(state).canvas.cards.map((card) => card.title))
  })
})

describe('the Frame preview (ticket 18; D61)', () => {
  it('hovering a Frame previews its Labels faded, and leaves the titles with the Selected Frame', () => {
    const state = at(openTrace(loadFixture('frames_walk')), 14)
    const scene = selectScene(press(state, { type: 'frameHovered', id: 2 }))
    expect(scene.preview).toBe(2)
    // The Labels are those of the hovered Frame (i = 0, cell 0); the Card titles are still the innermost's.
    expect(labelsOf(scene)).toEqual([{ name: 'i', cell: 0, text: 'i' }])
    expect(scene.canvas.cards.map((card) => card.title)).toEqual(selectScene(state).canvas.cards.map((card) => card.title))
    expect(scene.callStack.find((row) => row.previewed)!.frameId).toBe(2)
  })

  it('leaving the Frame ends the preview, and hovering the Selected Frame previews nothing', () => {
    const state = at(openTrace(loadFixture('frames_walk')), 14)
    expect(selectScene(press(state, { type: 'frameHovered', id: 2 }, { type: 'frameHovered', id: null })).preview).toBeNull()
    expect(selectScene(press(state, { type: 'frameHovered', id: 5 })).preview).toBeNull()
  })

  it('a Frame that is not on the stack cannot be previewed', () => {
    const state = press(at(openTrace(loadFixture('frames_walk')), 16), { type: 'frameHovered', id: 3 })
    expect(selectScene(state).preview).toBeNull()
  })
})

describe('the Card titles follow the Selected Frame (ticket 18)', () => {
  it('a list is named by the Selected Frame\'s variables that point at it', () => {
    // Step 14: frame 5 is innermost. Frame 2 holds [1, 4] as `rest`, frame 3 as `nums`.
    // Another Card is titled `rest` too, so the name may carry its count (ticket 82, D109; tested in cardTitles.test.ts).
    const state = at(openTrace(loadFixture('frames_slices')), 14)
    expect(cardHolding(selectScene(state), ['1', '4'])!.title).toMatch(/^rest( \(\d+\))?$/)
    expect(cardHolding(selectScene(press(state, { type: 'frameSelected', id: 3 })), ['1', '4'])!.title).toMatch(/^nums( \(\d+\))?$/)
    expect(cardHolding(selectScene(press(state, { type: 'frameSelected', id: 2 })), ['1', '4'])!.title).toMatch(/^rest( \(\d+\))?$/)
  })

  it('self and cls are never named in a Card title, so a constructed object takes its key variable (ticket 30)', () => {
    // Step 2: frame 2 (__init__) holds the new Node as `self`, and nothing else holds it yet. Its Card is titled `first`, its
    // key, with either Frame selected.
    const state = at(openTrace(loadFixture('structures_nodes_in_list')), 2)
    const titles = (s: AppState) => selectScene(s).canvas.cards.map((card) => card.title)
    expect(titles(state)).toEqual(['first'])
    expect(titles(press(state, { type: 'frameSelected', id: 1 }))).toEqual(['first'])
    expect(titles(press(state, { type: 'frameSelected', id: 2 }))).toEqual(['first'])
    // Step 9: the module's `first` and `second` both point at the Node, so the title keeps both, in local order.
    expect(titles(at(openTrace(loadFixture('structures_nodes_in_list')), 9))).toEqual(['first = second'])
  })

  it('an object that nothing but `self` names falls back to its key variable, which is `self` itself (ticket 30)', () => {
    // structures_constructed_unbound: the Node is never assigned, so `self` is its only name and its key.
    const state = at(openTrace(loadFixture('structures_constructed_unbound')), 2)
    expect(selectScene(state).canvas.cards.map((card) => [card.key, card.title])).toEqual([['Node.__init__::self', 'self']])
  })
})

describe('an indexed string Card shows the Selected Frame\'s string (ticket 38)', () => {
  // strings_outer_frame: walk("abc", 2) calls walk("bc", 1), which calls walk("c", 0). Each call indexes its own `s`.
  // Step 10 is the innermost call (`s` = "c"); frame 2 is the outermost walk (`s` = "abc", `i` = 0).
  const cellsOf = (scene: Scene) => {
    const body = scene.canvas.cards.find((c) => c.key === 'walk::s')!.body
    if (body.kind !== 'array') throw new Error('the string Card is not an array')
    return body.rows[0].cells.join('')
  }

  it('by default the Card shows the innermost Frame\'s string, as before', () => {
    const scene = selectScene(at(openTrace(loadFixture('strings_outer_frame')), 10))
    expect(cellsOf(scene)).toBe('c')
    expect(labelsOf(scene)).toEqual([])
  })

  it('with an outer Frame selected, the Card shows that Frame\'s string, the one its Index Labels read', () => {
    const state = press(at(openTrace(loadFixture('strings_outer_frame')), 10), { type: 'frameSelected', id: 2 })
    const scene = selectScene(state)
    expect(cellsOf(scene)).toBe('abc')
    expect(labelsOf(scene)).toEqual([{ name: 'i', cell: 0, text: 'i' }])
  })

  it('the Structure, its key and the Card count do not change with the Selected Frame', () => {
    const state = at(openTrace(loadFixture('strings_outer_frame')), 10)
    const inner = selectScene(state).canvas.cards
    const outer = selectScene(press(state, { type: 'frameSelected', id: 2 })).canvas.cards
    expect(outer.map((card) => [card.key, card.title, card.view])).toEqual(inner.map((card) => [card.key, card.title, card.view]))
    expect(outer.map((card) => card.key)).toEqual(['walk::s'])
  })
})

describe('the recursion tree in the Scene (ticket 18; D62)', () => {
  it('is empty before any run', () => {
    const scene = selectScene(initialState('x = 1\n'))
    expect(scene.recursion.calls).toBe(0)
    expect(scene.recursion.nodes).toEqual([])
  })

  it('shows every call up to the Step, the active path, and each return value once it has returned', () => {
    const state = at(openTrace(loadFixture('frames_walk')), 13)
    const scene = selectScene(state)
    expect(scene.recursion.calls).toBe(4)
    const node = (id: number) => scene.recursion.nodes.find((n) => n.id === id)!
    expect(node(2)).toMatchObject({ onPath: true, status: 'active', result: null })
    expect(node(5)).toMatchObject({ onPath: true, status: 'returned', result: '→ 15' })
    expect(node(5).text).toBe('walk(nums=<list>, i=3, total=15)')
  })

  it('clicking a call on the active path selects its Frame, and the call stack follows', () => {
    const state = at(openTrace(loadFixture('frames_walk')), 12)
    const scene = selectScene(state)
    const onPath = scene.recursion.nodes.find((node) => node.id === 3 && node.onPath)!
    const chosen = press(state, { type: 'frameSelected', id: onPath.id })
    expect(selectScene(chosen).callStack.find((row) => row.selected)!.frameId).toBe(3)
    expect(selectScene(chosen).recursion.nodes.find((node) => node.selected)!.id).toBe(3)
  })

  it('a closed call is opened and closed again by the user, and a new run resets the toggles', () => {
    const trace = loadFixture('recursion_fib_wide')
    const state = at(openTrace(trace), trace.steps.length - 1)
    const before = selectScene(state).recursion
    const closed = before.nodes.find((node) => node.open === false)!
    const opened = press(state, { type: 'callToggled', id: closed.id })
    expect(selectScene(opened).recursion.nodes.find((node) => node.id === closed.id)!.open).toBe(true)
    expect(selectScene(opened).recursion.nodes.length).toBeGreaterThan(before.nodes.length)
    const back = press(opened, { type: 'callToggled', id: closed.id })
    expect(back.callToggles).toEqual([])
    const rerun = press(opened, { type: 'runRequested' }, { type: 'runFinished', outcome: { kind: 'trace', trace } })
    expect(rerun.callToggles).toEqual([])
  })

  it('lru_cache hits are not calls: the tree of fib(6) has seven nodes at the end', () => {
    const trace = loadFixture('recursion_lru_cache')
    const scene = selectScene(at(openTrace(trace), trace.steps.length - 1))
    expect(scene.recursion.calls).toBe(7)
    expect(scene.recursion.nodes).toHaveLength(7)
  })

  it('the wide Fibonacci tree is drawn as its active path and the calls it closes, not as every call', () => {
    const trace = loadFixture('recursion_fib_wide')
    const scene = selectScene(at(openTrace(trace), trace.steps.length - 1))
    expect(scene.recursion.calls).toBeGreaterThan(250)
    expect(scene.recursion.nodes.length).toBeLessThan(120)
    expect(scene.recursion.nodes.filter((node) => node.onPath).length).toBe(scene.callStack.length - 1)
  })
})
