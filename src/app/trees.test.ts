// Trees, tries and records through the app store (DESIGN.md sections 5, 6, 7 and 10; ticket 16). Each test loads a golden
// Trace, moves to a Step and asserts on the Scene. Steps are found by what the innermost Frame holds at them, so the tests
// do not depend on exact Step numbers, except where the program's last Step is the thing being checked.
import { describe, expect, it } from 'vitest'
import { loadFixture, openTrace, withAllCards } from '../testing/fixtures'
import type { CardScene, RecordBody, TreeBody } from '../structures/cards'
import { selectScene, type Scene } from './scene'
import { reducer, type AppState } from './store'

function sceneAt(state: AppState, index: number): Scene {
  return selectScene(reducer(withAllCards(state), { type: 'jumpToStep', index }))
}

function lastIndex(state: AppState): number {
  return state.trace!.length - 1
}

function onlyCard(scene: Scene): CardScene {
  expect(scene.canvas.cards).toHaveLength(1)
  return scene.canvas.cards[0]
}

function treeOf(card: CardScene): TreeBody {
  if (card.body.kind !== 'tree') throw new Error(`${card.title} is drawn as ${card.body.kind}, not as a tree`)
  return card.body
}

function recordOf(card: CardScene): RecordBody {
  if (card.body.kind !== 'record') throw new Error(`${card.title} is drawn as ${card.body.kind}, not as a record`)
  return card.body
}

// The node with this text (the values in these programs are distinct, or the caller says which one).
function nodeWith(body: TreeBody, text: string) {
  const node = body.nodes.find((n) => n.text === text)
  if (!node) throw new Error(`no node ${text}; have ${body.nodes.map((n) => n.text).join(', ')}`)
  return node
}

// The node texts from left to right, which is the order of their x positions (for the binary and leaf-ordered layouts).
function textsLeftToRight(body: TreeBody): string[] {
  return [...body.nodes].sort((a, b) => a.x - b.x).map((n) => n.text)
}

describe('binary trees (left and right; ticket 16)', () => {
  it('the gallery max-depth tree is one binary Card, its nodes in in-order position (9, 3, 15, 20, 7)', () => {
    const state = openTrace(loadFixture('gallery_max_depth'))
    const card = onlyCard(sceneAt(state, lastIndex(state)))
    expect(card.view).toBe('binary')
    expect(card.views.map((v) => v.view)).toEqual(['binary', 'record', 'raw'])
    const body = treeOf(card)
    expect(textsLeftToRight(body)).toEqual(['9', '3', '15', '20', '7'])
    // Depth gives the row: the root (3) is on the top row, its children below it, and so on.
    expect(nodeWith(body, '3').y).toBeLessThan(nodeWith(body, '20').y)
    expect(nodeWith(body, '20').y).toBeLessThan(nodeWith(body, '15').y)
  })

  it('a node that is not a child is never linked: parent is shown on hover only, and is no edge', () => {
    const state = openTrace(loadFixture('structures_tree_binary'))
    const body = treeOf(onlyCard(sceneAt(state, lastIndex(state))))
    // Five nodes and four child edges; the parent pointers add no edge.
    expect(body.nodes).toHaveLength(5)
    expect(body.edges).toHaveLength(4)
    const deep = nodeWith(body, '[1, 2]')
    expect(deep.title).toBe('[1, 2] (parent 3)')
    expect(body.edges.find((e) => e.to === deep.id)?.from).toBe(nodeWith(body, '3').id)
    // The root has no parent, so its hover text is its value alone.
    expect(nodeWith(body, '5').title).toBe('5')
  })

  it('positions are recomputed at each Step, and a node keeps its Heap id as the tree grows', () => {
    const state = openTrace(loadFixture('structures_tree_binary'))
    const xs = new Map<number, Set<number>>()
    for (let k = 0; k <= lastIndex(state); k++) {
      const card = sceneAt(state, k).canvas.cards[0]
      if (card?.body.kind !== 'tree') continue
      for (const node of card.body.nodes) xs.set(node.id, (xs.get(node.id) ?? new Set()).add(node.x))
    }
    // The node holding 3 starts as the only node on the left, and moves right as 1 and 4 join beside it.
    const moved = [...xs.values()].filter((set) => set.size > 1)
    expect(moved.length).toBeGreaterThan(0)
  })

  it('a Node whose value is a list draws it inline as compact text', () => {
    const state = openTrace(loadFixture('structures_tree_binary'))
    const body = treeOf(onlyCard(sceneAt(state, lastIndex(state))))
    expect(body.nodes.map((n) => n.text)).toContain('[1, 2]')
  })

  it('a class with two attributes of its own class is a binary tree: the first is the left child, the second the right', () => {
    const state = openTrace(loadFixture('structures_tree_fallback'))
    const card = onlyCard(sceneAt(state, lastIndex(state)))
    expect(card.view).toBe('binary')
    // first is the left child, second the right: in-order is 4 (under 2), 2, 1, 3.
    expect(textsLeftToRight(treeOf(card))).toEqual(['4', '2', '1', '3'])
  })
})

describe('n-ary trees (children list; ticket 16)', () => {
  it('leaves are laid out in order and an inner node is centred over its children', () => {
    const state = openTrace(loadFixture('structures_tree_nary'))
    const card = onlyCard(sceneAt(state, lastIndex(state)))
    expect(card.view).toBe('nary')
    const body = treeOf(card)
    const x = (text: string) => nodeWith(body, text).x
    // Leaves 3, 4, 6 and 7 are at columns 0 to 3 (12 px plus a slot a column: at least 72 px, wider for the tags the
    // program's Labels need beside a node, ticket 60); node 2 is centred over 3 and 4, and the root over its first child
    // (column 0.5) and its last (column 3): column 1.75.
    const slot = x('4') - x('3')
    expect(slot).toBeGreaterThanOrEqual(72)
    expect(x('3')).toBe(12)
    expect(x('6')).toBe(12 + 2 * slot)
    expect(x('7')).toBe(12 + 3 * slot)
    expect(x('2')).toBe(12 + 0.5 * slot)
    expect(x('1')).toBe(12 + 1.75 * slot)
  })

  it('the Labels of the Selected Frame sit on the nodes they point at', () => {
    const state = openTrace(loadFixture('structures_tree_nary'))
    const body = treeOf(onlyCard(sceneAt(state, lastIndex(state))))
    expect(nodeWith(body, '2').labels).toEqual(['a'])
    expect(nodeWith(body, '5').labels).toEqual(['b'])
  })
})

describe('tries (children dict; ticket 16)', () => {
  it('the gallery trie is one trie Card, captioned with its handle, and each edge is labelled with its key', () => {
    const state = openTrace(loadFixture('gallery_implement_trie'))
    const card = onlyCard(sceneAt(state, lastIndex(state)))
    expect(card.view).toBe('trie')
    expect(card.views.map((v) => v.view)).toEqual(['trie', 'record', 'raw'])
    const body = treeOf(card)
    expect(body.caption).toBe('Trie')
    // The words "cat" and "car" share c and a: four edges, labelled c, a, t and r.
    expect(body.edges.map((e) => e.label).sort()).toEqual(['a', 'c', 'r', 't'])
  })

  it('the trie variable labels the root node, and a node names its is_word value', () => {
    const state = openTrace(loadFixture('gallery_implement_trie'))
    const body = treeOf(onlyCard(sceneAt(state, lastIndex(state))))
    const root = body.nodes.find((n) => n.labels.includes('trie'))
    expect(root).toBeDefined()
    expect(root!.text).toBe('is_word=False')
    expect(body.nodes.filter((n) => n.text === 'is_word=True')).toHaveLength(2)
  })

  it('a trie built from a bare root node (no handle) is a trie too', () => {
    const state = openTrace(loadFixture('structures_trie_root'))
    const body = treeOf(onlyCard(sceneAt(state, lastIndex(state))))
    expect(body.caption).toBeNull()
    expect(body.edges.map((e) => e.label).sort()).toEqual(['a', 'b', 'c'])
  })
})

describe('a handle holds the tree (BST and Trie wrappers)', () => {
  it('a BST with a root and a size is a binary tree captioned with its size, and its variable labels the root', () => {
    const state = openTrace(loadFixture('structures_tree_handle'))
    const card = onlyCard(sceneAt(state, lastIndex(state)))
    expect(card.view).toBe('binary')
    const body = treeOf(card)
    expect(body.caption).toBe('BST (size=3)')
    expect(textsLeftToRight(body)).toEqual(['2', '4', '6'])
    expect(nodeWith(body, '4').labels).toEqual(['tree'])
  })

  it('a BST with no node yet is still a binary tree (its handle fits), so the Card keeps its View as the first node arrives', () => {
    const state = openTrace(loadFixture('structures_tree_handle'))
    let emptySteps = 0
    for (let k = 0; k <= lastIndex(state); k++) {
      const card = sceneAt(state, k).canvas.cards[0]
      if (card === undefined) continue
      expect(card.view, `Step ${k}`).toBe('binary')
      const body = treeOf(card)
      if (body.nodes.length === 0) {
        emptySteps++
        expect(body.caption?.startsWith('BST')).toBe(true)
      }
    }
    expect(emptySteps).toBeGreaterThan(0)
  })
})

describe('cycles and other objects fall back to the record View (ticket 16)', () => {
  it('a tree with a cycle is a graph at every Step where it is drawn (ticket 52: a graph beats the record), and its record offers no tree View', () => {
    const state = openTrace(loadFixture('structures_tree_cycle'))
    let drawn = 0
    for (let k = 0; k <= lastIndex(state); k++) {
      for (const card of sceneAt(state, k).canvas.cards) {
        drawn++
        expect(card.view, `Step ${k}`).toBe('graph')
      }
    }
    expect(drawn).toBeGreaterThan(0)
    expect(sceneAt(state, lastIndex(state)).canvas.cards[0].views.map((v) => v.view)).toEqual(['graph', 'record', 'raw'])
  })

  it('a dataclass, a __slots__ class and an LRUCache-style class are records; their containers are drawn inline', () => {
    const state = openTrace(loadFixture('structures_record'))
    const scene = sceneAt(state, lastIndex(state))
    expect([...scene.canvas.cards.map((c) => c.title)].sort()).toEqual(['cache', 'config', 'slot'])
    expect(scene.canvas.cards.map((c) => c.view)).toEqual(['record', 'record', 'record'])

    const config = recordOf(scene.canvas.cards.find((c) => c.title === 'config')!)
    expect(config.tables.map((t) => t.cls)).toEqual(['Config'])
    expect(config.tables[0].rows.map((r) => r.name)).toEqual(['name', 'sizes'])
    // The sizes list is drawn inline as a mini array, not as a Card of its own.
    expect(config.tables[0].rows[1].value.kind).toBe('seq')

    const slot = recordOf(scene.canvas.cards.find((c) => c.title === 'slot')!)
    expect(slot.tables[0].cls).toBe('Slot')
    expect(slot.tables[0].rows.find((r) => r.name === 'items')?.value.kind).toBe('map')

    const cache = recordOf(scene.canvas.cards.find((c) => c.title === 'cache')!)
    expect(cache.tables[0].cls).toBe('LRUCache')
    expect(cache.tables[0].rows.map((r) => r.name).sort()).toEqual(['cache', 'capacity', 'order'])
  })
})
