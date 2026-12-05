// Chips (DESIGN.md sections 5 and 10; ticket 17), through the app store: containers of nodes are Structures of their own,
// each node reference is a Chip for the node it stands for, and hovering a Chip highlights that node on its own Card.
import { describe, expect, it } from 'vitest'
import { loadFixture, openTrace, withAllCards } from '../testing/fixtures'
import type { CardScene, CanvasScene, Inline, SeqRow } from '../structures/cards'
import { selectScene, type Scene } from './scene'
import { canvasAt } from '../structures/cards'
import { reducer, type AppState } from './store'

function sceneAt(state: AppState, index: number): Scene {
  return selectScene(reducer(withAllCards(state), { type: 'jumpToStep', index }))
}

function cardByKey(canvas: CanvasScene, key: string): CardScene {
  const card = canvas.cards.find((c) => c.key === key)
  if (!card) throw new Error(`no Card ${key}; have ${canvas.cards.map((c) => c.key).join(', ')}`)
  return card
}

// Every Chip drawn in a Card, as its Heap id and text, found through the Inline model and the array cells.
function chipsIn(card: CardScene): { id: number; text: string }[] {
  const out: { id: number; text: string }[] = []
  const walk = (value: Inline): void => {
    if (value.kind === 'chip') out.push({ id: value.id, text: value.text })
    else if (value.kind === 'tuple' || value.kind === 'seq') value.items.forEach(walk)
    else if (value.kind === 'map') value.entries.forEach((entry) => walk(entry.value))
  }
  const body = card.body
  if (body.kind === 'stack' || body.kind === 'queue' || body.kind === 'set') {
    body.rows.forEach((row: SeqRow) => row.items.forEach(walk))
  } else if (body.kind === 'hashMap') {
    body.maps.forEach((map) => map.entries.forEach((entry) => walk(entry.value)))
  } else if (body.kind === 'array') {
    body.rows.forEach((row) => row.chipIds.forEach((id, i) => id !== null && out.push({ id, text: row.cells[i] })))
  } else if (body.kind === 'record') {
    body.tables.forEach((table) => table.rows.forEach((row) => walk(row.value)))
  }
  return out
}

// The Heap ids of the nodes a tree Card draws, with their text.
function nodesIn(card: CardScene): { id: number; text: string }[] {
  if (card.body.kind !== 'tree') throw new Error(`${card.key} is not a tree`)
  return card.body.nodes.map((node) => ({ id: node.id, text: node.text }))
}

const hover = (state: AppState, id: number | null): AppState => reducer(state, { type: 'chipHovered', id })

describe('containers of nodes are Structures apart from the nodes (D28)', () => {
  const state = openTrace(loadFixture('chips_containers'))
  const scene = sceneAt(state, state.trace!.length - 1)

  it('the tree, the stack, the queue, the set, the dict and the list are separate Cards', () => {
    // The order of appearance (D26) is canvasAt's; "View all" puts the focused Cards first (ticket 84, D111).
    expect(canvasAt(state.trace!, state.trace!.length - 1, {}).cards.map((c) => c.key)).toEqual([
      '<module>::root',
      '<module>::stack',
      '<module>::queue',
      '<module>::seen',
      '<module>::by_val',
      '<module>::nodes',
      '<module>::head',
    ])
    expect(cardByKey(scene.canvas, '<module>::stack').view).toBe('stack')
    expect(cardByKey(scene.canvas, '<module>::queue').view).toBe('queue')
    expect(cardByKey(scene.canvas, '<module>::seen').view).toBe('set')
    expect(cardByKey(scene.canvas, '<module>::by_val').view).toBe('hashMap')
    expect(cardByKey(scene.canvas, '<module>::nodes').view).toBe('array')
    expect(cardByKey(scene.canvas, '<module>::root').view).toBe('binary')
  })
})

describe('each node reference is a Chip for the node it stands for', () => {
  const state = openTrace(loadFixture('chips_containers'))
  const scene = sceneAt(state, state.trace!.length - 1)
  const tree = cardByKey(scene.canvas, '<module>::root')
  const treeIds = new Set(nodesIn(tree).map((node) => node.id))

  it('every Chip in a container names a node of the tree, with that node\'s value as its text', () => {
    for (const key of ['<module>::stack', '<module>::queue', '<module>::seen', '<module>::by_val', '<module>::nodes']) {
      for (const chip of chipsIn(cardByKey(scene.canvas, key))) {
        expect(treeIds.has(chip.id), `${key} chip ${chip.id}`).toBe(true)
        expect(nodesIn(tree).find((node) => node.id === chip.id)?.text).toBe(chip.text)
      }
    }
  })

  it('a stack holds the root, drawn as the Chip "1"', () => {
    expect(chipsIn(cardByKey(scene.canvas, '<module>::stack'))).toEqual([{ id: 1, text: '1' }])
  })

  it('a queue of (node, depth) tuples draws the node as a Chip inside the tuple', () => {
    const queue = cardByKey(scene.canvas, '<module>::queue')
    const body = queue.body
    if (body.kind !== 'queue') throw new Error('not a queue')
    const item = body.rows[0].items[0]
    expect(item).toEqual({ kind: 'tuple', items: [{ kind: 'chip', id: 3, text: '3' }, { kind: 'text', text: '1' }], more: 0 })
  })

  it('a dict value and a list item are Chips too', () => {
    expect(chipsIn(cardByKey(scene.canvas, '<module>::by_val'))).toEqual([{ id: 3, text: '3' }])
    const list = cardByKey(scene.canvas, '<module>::nodes').body
    if (list.kind !== 'array') throw new Error('not an array')
    expect(list.rows[0].chipIds).toEqual([2, 3])
  })

  // Cursor holds the head of a list, so it is a list handle (ticket 77, D104), not a record: its Card is the chain, captioned
  // with the handle, and its `node` attribute is a tag on that node rather than a Chip.
  it('a list handle attribute that holds a node is a tag on that node (ticket 77)', () => {
    const body = cardByKey(scene.canvas, '<module>::head').body
    if (body.kind !== 'linked') throw new Error('not a linked list')
    expect(body.caption).toBe('Cursor (moves=1)')
    expect(body.nodes.find((node) => node.id === 9)?.labels).toEqual(['head', '.node'])
  })
})

// Ticket 40 (decided: keep the current rule, ADR-0001): a record that holds a node draws the node on its own Card,
// not on a Card of its own, and the node's Chip points to that Card. Ticket 77 makes the holder here a list handle, so the
// Card is the chain (see above); the node is still drawn inside that one Card, which the first test checks.
describe('a holder of a linked-list node draws the node inside its Card (tickets 40 and 77)', () => {
  const state = openTrace(loadFixture('chips_containers'))
  const last = state.trace!.length - 1
  const scene = sceneAt(state, last)

  it('exactly one Card draws node 9, and it is the record\'s Card, with no Card of its own for the node', () => {
    const drawing = scene.canvas.cards.filter((c) => {
      const body = c.body
      if (body.kind === 'record') return body.tables.some((t) => t.id === 9)
      if (body.kind === 'linked') return body.nodes.some((n) => n.id === 9)
      if (body.kind === 'tree') return body.nodes.some((n) => n.id === 9)
      return false
    })
    expect(drawing.map((c) => c.key)).toEqual(['<module>::head'])
  })

  it('the node is drawn as a node of the chain, with its value', () => {
    const body = cardByKey(scene.canvas, '<module>::head').body
    if (body.kind !== 'linked') throw new Error('not a linked list')
    expect(body.nodes.find((node) => node.id === 9)?.text).toBe('7')
  })

  it('hovering the node highlights the Card that holds it', () => {
    const hovered = sceneAt(hover(state, 9), last)
    expect(hovered.canvas.cards.filter((c) => c.highlight === 9).map((c) => c.key)).toEqual(['<module>::head'])
  })
})

describe('hovering a Chip highlights the node on its own Card', () => {
  const state = openTrace(loadFixture('chips_containers'))
  const last = state.trace!.length - 1

  it('no Card is highlighted before anything is hovered', () => {
    expect(sceneAt(state, last).canvas.cards.every((c) => c.highlight === null)).toBe(true)
  })

  it('hovering the Chip of node 3 highlights node 3 on the tree Card, and nothing on the other Cards', () => {
    const scene = sceneAt(hover(state, 3), last)
    expect(cardByKey(scene.canvas, '<module>::root').highlight).toBe(3)
    expect(scene.canvas.cards.filter((c) => c.highlight !== null).map((c) => c.key)).toEqual(['<module>::root'])
  })

  it('a node held by a record is highlighted on the record\'s Card, where it is drawn', () => {
    const scene = sceneAt(hover(state, 9), last)
    expect(cardByKey(scene.canvas, '<module>::head').highlight).toBe(9)
    expect(cardByKey(scene.canvas, '<module>::root').highlight).toBeNull()
  })

  it('leaving the Chip (null) clears the highlight, and hovering changes nothing else in the state', () => {
    const hovered = hover(state, 2)
    expect(hovered.step).toBe(state.step)
    expect(hover(hovered, null).hoveredNode).toBeNull()
    expect(sceneAt(hover(hovered, null), last).canvas.cards.every((c) => c.highlight === null)).toBe(true)
  })

  it('hovering the same node again returns the same state', () => {
    const hovered = hover(state, 3)
    expect(hover(hovered, 3)).toBe(hovered)
  })
})
