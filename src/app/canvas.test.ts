// The canvas through the app store (DESIGN.md sections 5, 6, 10; ticket 11): grouping and merging, identity and
// titles, greying and order, sizing, Candidates, View choice, pin and hide. Each test reads a golden Trace fixture.
import { describe, expect, it } from 'vitest'
import { loadFixture, openTrace, withAllCards } from '../testing/fixtures'
import type { ArrayBody, CardScene } from '../structures/cards'
import { CARD_MAX_HEIGHT, CARD_MAX_WIDTH } from '../structures/layout'
import { canvasAt } from '../structures/cards'
import { selectScene, type Scene } from './scene'
import { initialState, reducer, type AppState } from './store'

function at(state: AppState, index: number): AppState {
  return reducer(withAllCards(state), { type: 'jumpToStep', index })
}

// The Scene at Step `index` of a fixture, after the run has finished.
function sceneAt(name: string, index: number): Scene {
  return selectScene(at(openTrace(loadFixture(name)), index))
}

function lastIndex(name: string): number {
  return loadFixture(name).steps.length - 1
}

function sceneAtEnd(name: string): Scene {
  return sceneAt(name, lastIndex(name))
}

// Every Card at the last Step of a fixture, in canvasAt's order of appearance.
function baseCards(name: string): readonly CardScene[] {
  const state = openTrace(loadFixture(name))
  return canvasAt(state.trace!, state.trace!.length - 1, {}).cards
}

function cardKeys(scene: Scene): string[] {
  return scene.canvas.cards.map((card) => card.key)
}

function cardByKey(scene: Scene, key: string): CardScene {
  const card = scene.canvas.cards.find((c) => c.key === key)
  if (!card) throw new Error(`no Card ${key}`)
  return card
}

function onlyCardOf(scene: Scene): CardScene {
  expect(scene.canvas.cards).toHaveLength(1)
  return scene.canvas.cards[0]
}

// The rows of an array body, without the drawing details (ids and cell texts).
function rowsOf(body: ArrayBody): { id: number | string; cells: readonly string[] }[] {
  return body.rows.map((row) => ({ id: row.id, cells: row.cells }))
}

function pick(state: AppState, action: Parameters<typeof reducer>[1]): AppState {
  return reducer(state, action)
}

describe('grouping and merging (ADR-0001)', () => {
  it('Structures that share a node merge: two heads of one tail are one Card with both names', () => {
    const scene = sceneAtEnd('structures_merge')
    expect(scene.canvas.cards).toHaveLength(1)
    const [card] = scene.canvas.cards
    expect(card.title).toBe('head_a = head_b')
    // Four nodes: head_a, its second node, the shared tail and head_b (drawn as a linked list, ticket 15).
    expect(card.view).toBe('linked')
    expect(card.body.kind === 'linked' && card.body.nodes.map((n) => n.id).sort()).toEqual([1, 2, 3, 4])
  })

  it('a free-standing list of nodes is its own Card, apart from the chain it holds (D28)', () => {
    const scene = sceneAtEnd('structures_nodes_in_list')
    expect(scene.canvas.cards.map((c) => c.title).sort()).toEqual(['first', 'nodes'])
    const nodes = cardByKey(scene, '<module>::nodes')
    // Each node is a Chip showing its value (ticket 17), standing for the node with that Heap id.
    expect(nodes.body.kind === 'array' && rowsOf(nodes.body)).toEqual([{ id: 3, cells: ['1', '2'] }])
    expect(nodes.body.kind === 'array' && nodes.body.rows[0].chipIds).toEqual([1, 2])
  })

  it('containers of containers are one Card: a grid of lists, and a defaultdict of a list', () => {
    const scene = sceneAtEnd('structures_nested')
    expect(scene.canvas.cards.map((c) => c.key).sort()).toEqual(['<module>::grid', '<module>::groups'])
    const grid = cardByKey(scene, '<module>::grid')
    // A list of two lists of primitives is a grid (ticket 21): one row per inner list, the cell changed by grid[1][0] = 5.
    expect(grid.view).toBe('grid')
    expect(grid.body.kind === 'grid' && grid.body.cells).toEqual([
      ['0', '0'],
      ['5', '0'],
    ])
    // The defaultdict is a hash map whose value cell holds the list inline as a mini View (ticket 14).
    const groups = cardByKey(scene, '<module>::groups')
    expect(groups.body.kind === 'hashMap' && groups.body.maps.map((m) => m.id)).toEqual([4])
  })

  it('a container owned by a node is part of the node Card (an n-ary tree is one Card, ticket 16)', () => {
    const scene = sceneAtEnd('structures_children')
    expect(scene.canvas.cards).toHaveLength(1)
    const [card] = scene.canvas.cards
    expect(card.title).toBe('root')
    // Three tree nodes; their children lists are part of the drawing, not Cards of their own.
    expect(card.view).toBe('nary')
    expect(card.body.kind === 'tree' && card.body.nodes).toHaveLength(3)
    expect(sceneAtEnd('structures_attr_list').canvas.cards.map((c) => c.title)).toEqual(['bag'])
  })

  it('a Card appears at the first Step its Structure is reachable, and not before', () => {
    const state = openTrace(loadFixture('structures_merge'))
    const appears = cardByKey(selectScene(at(state, 2)), '<module>::tail').appearsAt
    expect(appears).toBe(2)
    expect(cardKeys(selectScene(at(state, 1)))).toEqual([])
    expect(cardKeys(selectScene(at(state, 2)))).toEqual(['<module>::tail'])
  })
})

describe('identity keys and titles (D38)', () => {
  it('a temporary passed into a call takes its key from the parameter that received it', () => {
    const state = openTrace(loadFixture('structures_temp'))
    let inside: Scene | undefined
    for (let k = 0; k < state.trace!.length && !inside; k++) {
      const scene = selectScene(at(state, k))
      if (scene.callStack.find((row) => row.selected)?.text.startsWith('total(')) inside = scene
    }
    const card = cardByKey(inside!, 'total::values')
    expect(card.title).toBe('values')
    expect(card.greyed).toBe(false)
  })

  it('the title lists every variable of the Selected Frame that points at the root, joined with =', () => {
    expect(sceneAtEnd('aliasing').canvas.cards[0].title).toBe('a = b')
  })

  it('a variable that no longer points at a Structure still titles it by its key variable', () => {
    const card = cardByKey(sceneAtEnd('structures_greying'), '<module>::xs')
    expect(card.greyed).toBe(true)
    // The new list is titled `xs` too, so the first one is `xs (1)` (ticket 82, D109: numbered by creation order).
    expect(card.title).toBe('xs (1)')
  })

  it('a rebound variable gets a second Card with a distinct key; the first keeps its key', () => {
    // The order of appearance (D26) is canvasAt's; "View all" puts the focused Cards first (ticket 84, D111).
    expect(baseCards('structures_greying').map((c) => c.key)).toEqual(['<module>::xs', '<module>::xs#2', '<module>::ys'])
  })
})

describe('greying and order (D26)', () => {
  it('an unreachable Structure stays in place, greyed out, while the rest flow after it', () => {
    // The order of appearance (D26) is canvasAt's; "View all" puts the focused Cards first (ticket 84, D111).
    const cards = baseCards('structures_greying')
    expect(cards.map((c) => c.greyed)).toEqual([true, false, false])
    expect(cards.map((c) => c.key)).toEqual(['<module>::xs', '<module>::xs#2', '<module>::ys'])
  })

  it('a Structure is not greyed while a Frame reaches it', () => {
    const scene = sceneAt('structures_greying', 2)
    expect(scene.canvas.cards.every((c) => !c.greyed)).toBe(true)
  })

  it('new Cards land at the end in order of first appearance', () => {
    // The chain is first reachable when the first Node is built, before the list exists. The page draws the active Card on
    // top (ticket 87, D114); canvasAt keeps the order of appearance.
    expect(baseCards('structures_nodes_in_list').map((c) => c.appearsAt)).toEqual([2, 11])
  })
})

describe('sizing (D26)', () => {
  it('each Card is sized to its largest state over the Trace, so it is the same at every Step', () => {
    const state = openTrace(loadFixture('structures_greying'))
    const sizes = new Map<string, Set<string>>()
    for (let k = 0; k < state.trace!.length; k++) {
      for (const card of selectScene(at(state, k)).canvas.cards) {
        const set = sizes.get(card.key) ?? new Set<string>()
        set.add(`${card.size.width}x${card.size.height}`)
        sizes.set(card.key, set)
      }
    }
    // xs holds up to three cells (168 px) at one Step; the same Card is 168 px wide at every Step it is drawn.
    expect([...sizes.get('<module>::xs')!]).toEqual(['168x64'])
    expect([...sizes.get('<module>::xs#2')!]).toEqual(['112x64'])
    expect([...sizes.get('<module>::ys')!]).toEqual(['56x64'])
  })

  it('a Card is at most 800 px wide and 480 px tall of content, then scrolls inside (ticket 58, D80)', () => {
    const card = cardByKey(sceneAtEnd('structures_long'), '<module>::nums')
    expect(CARD_MAX_WIDTH).toBe(800)
    expect(CARD_MAX_HEIGHT).toBe(480)
    // 200 cells wrap at 14 per row: 15 rows of 64 px, far taller than the maximum.
    expect(card.size).toEqual({ width: 784, height: 480 })
    expect(card.body.kind === 'array' && card.body.rows[0].cells).toHaveLength(200)
  })

  it('a Card is clamped on the axis it is over the maximum on, so its body scrolls there only (ticket 57, D78)', () => {
    // 200 cells: clamped on the height (the rows) and not the width, which is 784 px.
    const long = cardByKey(sceneAtEnd('structures_long'), '<module>::nums')
    expect(long.clamped).toEqual({ width: false, height: true })
    expect(long.size.height).toBe(CARD_MAX_HEIGHT)
    // The gallery Trie was over the old 320 px limit; it fits under 480 px, so it is clamped on neither axis.
    expect(onlyCardOf(sceneAtEnd('gallery_implement_trie')).clamped).toEqual({ width: false, height: false })
    // A Card under both limits is clamped on neither axis.
    const small = cardByKey(sceneAtEnd('structures_greying'), '<module>::xs')
    expect(small.clamped).toEqual({ width: false, height: false })
  })
})

describe('Candidates (D9, D34)', () => {
  it('a list offers the Array View first and the raw-value View as the fallback', () => {
    const card = cardByKey(sceneAtEnd('aliasing'), '<module>::a')
    expect(card.view).toBe('array')
    expect(card.views.map((v) => v.view)).toEqual(['array', 'raw'])
    expect(card.views.map((v) => v.label)).toEqual(['Array', 'Raw value'])
  })

  it('an instance that is not a list or tree node offers the record View, then the raw-value View; a dict offers the hash map first (ticket 14), and a linked list offers the linked View first (ticket 15)', () => {
    expect(sceneAtEnd('structures_attr_list').canvas.cards.map((c) => c.views.map((v) => v.view))).toEqual([['record', 'raw']])
    expect(cardByKey(sceneAtEnd('structures_nested'), '<module>::groups').views.map((v) => v.view)).toEqual(['hashMap', 'raw'])
    expect(cardByKey(sceneAtEnd('structures_merge'), '<module>::tail').views.map((v) => v.view)).toEqual(['linked', 'record', 'raw'])
  })

  it('a Candidate that fails at any Step of the lifetime is not offered, even at Steps where it holds', () => {
    // arr is a list at first, but later its instance holder links to it, so the Structure holds an instance.
    // Candidates are judged over the whole lifetime (D25), so the array View is not offered at any Step.
    const early = cardByKey(sceneAt('structures_lifetime', 2), '<module>::arr')
    expect(early.views.map((v) => v.view)).toEqual(['raw'])
    const late = cardByKey(sceneAtEnd('structures_lifetime'), '<module>::arr')
    expect(late.views.map((v) => v.view)).toEqual(['raw'])
    expect(late.view).toBe('raw')
  })

  it('a list that stays a list keeps the Array View at every Step of its lifetime', () => {
    for (let k = 1; k <= lastIndex('structures_flow'); k++) {
      expect(cardByKey(sceneAt('structures_flow', k), '<module>::nums').views.map((v) => v.view)).toEqual(['array', 'raw'])
    }
  })

  it('a `# viz:` comment that names the variable ranks its View first (D34)', () => {
    const card = cardByKey(sceneAtEnd('structures_magic'), '<module>::nums')
    expect(card.views.map((v) => v.view)).toEqual(['raw', 'array'])
    expect(card.view).toBe('raw')
    expect(card.body).toEqual({ kind: 'raw', blocks: [{ id: 1, lines: ['[3, 1, 2, 4]'] }] })
  })
})

describe('View choice, pin and hide (D38, D42)', () => {
  it('a View choice is remembered per identity key across Steps', () => {
    let state = openTrace(loadFixture('aliasing'))
    state = pick(state, { type: 'cardViewChosen', key: '<module>::a', view: 'raw' })
    expect(cardByKey(selectScene(at(state, 1)), '<module>::a').view).toBe('raw')
    expect(cardByKey(selectScene(at(state, 3)), '<module>::a').view).toBe('raw')
  })

  it('a View choice survives a re-run that still has the key', () => {
    let state = openTrace(loadFixture('aliasing'))
    state = pick(state, { type: 'cardViewChosen', key: '<module>::a', view: 'raw' })
    const rerun = at(openTrace(loadFixture('aliasing'), state), 1)
    expect(cardByKey(selectScene(rerun), '<module>::a').view).toBe('raw')
  })

  it('a remembered View that is no longer offered falls back to the best Candidate', () => {
    let state = openTrace(loadFixture('structures_merge'))
    state = pick(state, { type: 'cardViewChosen', key: '<module>::tail', view: 'array' })
    const end = at(state, lastIndex('structures_merge'))
    // The linked list is the best Candidate for these nodes (ticket 15), so the remembered Array falls back to it.
    expect(cardByKey(selectScene(end), '<module>::tail').view).toBe('linked')
  })

  it('pinning a Card moves it to the top of the order of appearance; unpinning returns it to its place', () => {
    // canvasAt's order (D42). The page then draws the active and previous Cards first (ticket 87, D114).
    const trace = openTrace(loadFixture('structures_nodes_in_list')).trace!
    const end = trace.length - 1
    expect(canvasAt(trace, end, {}).cards.map((c) => c.key)).toEqual(['<module>::first', '<module>::nodes'])
    const pinned = canvasAt(trace, end, { '<module>::nodes': { pinned: true } }).cards
    expect(pinned.map((c) => c.key)).toEqual(['<module>::nodes', '<module>::first'])
    expect(pinned[0].pinned).toBe(true)
    expect(canvasAt(trace, end, { '<module>::nodes': { pinned: false } }).cards.map((c) => c.key)).toEqual([
      '<module>::first',
      '<module>::nodes',
    ])
  })

  it('hiding a Card removes it from the canvas and lists it; showing it again restores it', () => {
    let state = openTrace(loadFixture('structures_nodes_in_list'))
    const end = lastIndex('structures_nodes_in_list')
    state = pick(state, { type: 'cardHiddenToggled', key: '<module>::nodes' })
    const hidden = selectScene(at(state, end))
    expect(cardKeys(hidden)).toEqual(['<module>::first'])
    expect(hidden.canvas.hidden).toEqual([{ key: '<module>::nodes', title: 'nodes' }])
    state = pick(state, { type: 'cardHiddenToggled', key: '<module>::nodes' })
    const shown = selectScene(at(state, end))
    expect(cardKeys(shown).sort()).toEqual(['<module>::first', '<module>::nodes'])
    expect(shown.canvas.hidden).toEqual([])
  })

  it('the initial state has no card choices', () => {
    expect(initialState().cardPrefs).toEqual({})
  })
})

describe('the flow of one list', () => {
  it('an array Card shows the list cells at the Step they change', () => {
    const state = openTrace(loadFixture('structures_flow'))
    const first = cardByKey(selectScene(at(state, 1)), '<module>::nums')
    expect(first.body.kind === 'array' && rowsOf(first.body)).toEqual([{ id: 1, cells: ['3', '1', '2'] }])
    const last = cardByKey(selectScene(at(state, 2)), '<module>::nums')
    expect(last.body.kind === 'array' && rowsOf(last.body)).toEqual([{ id: 1, cells: ['5', '1', '2'] }])
    expect(last.title).toBe('nums')
  })
})
