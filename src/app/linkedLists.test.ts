// Linked lists (DESIGN.md sections 5, 6, 7 and 10; ticket 15), through the app store: each test loads a golden Trace,
// moves to a Step and asserts on the Scene. Steps are found by what the innermost Frame holds at them, so the tests do
// not depend on exact Step numbers.
import { describe, expect, it } from 'vitest'
import type { Frame } from '../trace/types'
import { loadFixture, openTrace } from '../testing/fixtures'
import type { CardScene, LinkedBody } from '../structures/cards'
import { selectScene, type Scene } from './scene'
import { reducer, type AppState } from './store'

function sceneAt(state: AppState, index: number): Scene {
  return selectScene(reducer(state, { type: 'jumpToStep', index }))
}

function lastIndex(state: AppState): number {
  return state.trace!.length - 1
}

// The first Step where the innermost Frame satisfies `test`. Fails the test when there is none.
function stepWhere(state: AppState, test: (frame: Frame) => boolean): number {
  const trace = state.trace!
  for (let k = 0; k < trace.length; k++) {
    if (test(trace.stackAt(k).at(-1)!)) return k
  }
  throw new Error('no Step matches')
}

// The one Card of a Scene, which every test here expects.
function onlyCard(scene: Scene): CardScene {
  expect(scene.canvas.cards).toHaveLength(1)
  return scene.canvas.cards[0]
}

function linkedOf(card: CardScene): LinkedBody {
  if (card.body.kind !== 'linked') throw new Error(`${card.title} is drawn as ${card.body.kind}, not a linked list`)
  return card.body
}

// The node whose text is `text` (the values in these programs are distinct).
function nodeWith(body: LinkedBody, text: string) {
  const node = body.nodes.find((n) => n.text === text)
  if (!node) throw new Error(`no node ${text}; have ${body.nodes.map((n) => n.text).join(', ')}`)
  return node
}

function textOf(body: LinkedBody, id: number): string {
  return body.nodes.find((n) => n.id === id)!.text
}

describe('detection by attribute names (D36)', () => {
  it('a next attribute alone makes a singly linked list: the reverse program is one linked Card, not doubly', () => {
    const state = openTrace(loadFixture('gallery_reverse_linked_list'))
    const card = onlyCard(sceneAt(state, lastIndex(state)))
    expect(card.view).toBe('linked')
    expect(linkedOf(card).doubly).toBe(false)
    expect(linkedOf(card).nodes).toHaveLength(3)
  })

  it('next and prev together make a doubly linked list, with the prev arrows drawn back', () => {
    const state = openTrace(loadFixture('structures_linked_doubly'))
    const body = linkedOf(onlyCard(sceneAt(state, lastIndex(state))))
    expect(body.doubly).toBe(true)
    expect(body.edges.map((e) => e.kind).sort()).toEqual(['next', 'prev'])
    const prev = body.edges.find((e) => e.kind === 'prev')!
    expect(nodeWith(body, '2').id).toBe(prev.from)
    expect(nodeWith(body, '1').id).toBe(prev.to)
  })

  it('a random attribute adds curved arrows that are not chain links', () => {
    const state = openTrace(loadFixture('structures_linked_random'))
    const body = linkedOf(onlyCard(sceneAt(state, lastIndex(state))))
    const random = body.edges.filter((e) => e.kind === 'random')
    expect(random).toHaveLength(2)
    // A curve (quadratic Bezier), not the straight chain arrow.
    for (const edge of random) expect(edge.d).toContain(' Q ')
    expect(body.edges.filter((e) => e.kind === 'next')).toHaveLength(1)
    expect(body.doubly).toBe(false)
  })
})

describe('structural fallback (D36)', () => {
  it('a user class whose only own-class attribute is successor is a linked list', () => {
    const state = openTrace(loadFixture('structures_linked_custom_names'))
    const card = onlyCard(sceneAt(state, lastIndex(state)))
    expect(card.title).toBe('head')
    const body = linkedOf(card)
    expect(body.nodes.map((n) => n.text).sort()).toEqual(['1', '2', '3'])
    // The successor attribute is the chain: 1 -> 2 -> 3, drawn as next arrows; the data attribute is the value.
    const chain = body.edges
      .filter((e) => e.kind === 'next')
      .map((e) => `${textOf(body, e.from)}>${textOf(body, e.to)}`)
      .sort()
    expect(chain).toEqual(['1>2', '2>3'])
    expect(body.edges.every((e) => e.kind === 'next')).toBe(true)
  })

  it('a user class that is not a list node (its attribute holds a list, not a node) is drawn as a record (ticket 16)', () => {
    const state = openTrace(loadFixture('structures_attr_list'))
    const card = onlyCard(sceneAt(state, lastIndex(state)))
    expect(card.view).toBe('record')
    expect(card.views.map((v) => v.view)).toEqual(['record', 'raw'])
  })
})

describe('variables that point at nodes are Labels on those nodes, from the Selected Frame', () => {
  it('in reverse_list, head and prev label the node 1, and following labels node 2', () => {
    const state = openTrace(loadFixture('gallery_reverse_linked_list'))
    const k = stepWhere(state, (frame) => frame.func === 'reverse_list' && frame.line === 14)
    const body = linkedOf(onlyCard(sceneAt(state, k)))
    expect(nodeWith(body, '1').labels).toEqual(['head', 'prev'])
    expect(nodeWith(body, '2').labels).toEqual(['following'])
    expect(nodeWith(body, '3').labels).toEqual([])
  })

  it('Labels follow the Selected Frame (D27): inside reverse_list the node has prev, back in <module> it has reversed_head', () => {
    const state = openTrace(loadFixture('gallery_reverse_linked_list'))
    const inside = stepWhere(state, (frame) => frame.func === 'reverse_list' && frame.line === 14)
    expect(nodeWith(linkedOf(onlyCard(sceneAt(state, inside))), '1').labels).toContain('prev')
    const back = stepWhere(state, (frame) => frame.func === '<module>' && frame.line === 20)
    const body = linkedOf(onlyCard(sceneAt(state, back)))
    expect(nodeWith(body, '3').labels).toEqual(['reversed_head'])
    expect(nodeWith(body, '1').labels).toEqual(['head'])
  })
})

describe('several chains in one Structure are rows that link up', () => {
  it('two heads of one tail are one Card: two rows, the second linking into the shared tail, both heads labelled', () => {
    const state = openTrace(loadFixture('structures_merge'))
    const scene = sceneAt(state, lastIndex(state))
    const card = onlyCard(scene)
    const body = linkedOf(card)
    expect(card.title).toBe('head_a = head_b')
    expect(new Set(body.nodes.map((n) => n.row))).toEqual(new Set([0, 1]))
    // head_b is the node 9 in row 1, which links into the shared tail (3) in row 0.
    const headB = nodeWith(body, '9')
    const tail = nodeWith(body, '3')
    expect(headB.row).toBe(1)
    expect(tail.row).toBe(0)
    expect(body.edges.some((e) => e.from === headB.id && e.to === tail.id && e.kind === 'next')).toBe(true)
    expect(nodeWith(body, '1').labels).toEqual(['head_a'])
    expect(nodeWith(body, '9').labels).toEqual(['head_b'])
    expect(tail.labels).toEqual(['tail'])
  })

  it('merging two sorted lists stays one Card while the chains are separate rows that link up', () => {
    const state = openTrace(loadFixture('gallery_merge_sorted_lists'))
    let sawSeparateRows = false
    for (let k = 0; k <= lastIndex(state); k++) {
      const cards = sceneAt(state, k).canvas.cards
      expect(cards.length).toBeLessThanOrEqual(1)
      const card = cards[0]
      if (card && card.body.kind === 'linked') {
        const rows = new Set(card.body.nodes.map((n) => n.row))
        if (rows.size >= 2) sawSeparateRows = true
      }
    }
    expect(sawSeparateRows).toBe(true)
    const end = sceneAt(state, lastIndex(state))
    expect(end.canvas.cards).toHaveLength(1)
  })
})

describe('a cycle is drawn as an arrow back to the earlier node', () => {
  it('node 3 points back to node 2, drawn as an arrow that rises over the row', () => {
    const state = openTrace(loadFixture('gallery_linked_list_cycle'))
    const body = linkedOf(onlyCard(sceneAt(state, lastIndex(state))))
    const back = body.edges.find((e) => e.from === nodeWith(body, '3').id && e.to === nodeWith(body, '2').id)
    expect(back?.kind).toBe('next')
    // It leaves node 3's side, rises in the lane after it, runs over the row's tags and falls into node 2 (ticket 60).
    const ys = back!.d.replace(/[ML]/g, ' ').trim().split(/\s+/).map(Number).filter((_, i) => i % 2 === 1)
    expect(Math.min(...ys)).toBeLessThan(Math.min(...body.nodes.map((n) => n.y)))
    // The chain before the cycle closes is straight: node 1 to node 2 is the next node along the row.
    const forward = body.edges.find((e) => e.from === nodeWith(body, '1').id)
    expect(forward?.d.startsWith('M ')).toBe(true)
    expect(forward?.d).toContain(' L ')
  })
})

describe('a reversal stays one Card and nodes animate by Heap object id', () => {
  it('the Card keeps its key, and the same node ids move between the start and the end of the reversal', () => {
    const state = openTrace(loadFixture('gallery_reverse_linked_list'))
    const before = sceneAt(state, stepWhere(state, (frame) => frame.func === '<module>' && frame.line === 19))
    const after = sceneAt(state, lastIndex(state))
    const [cardBefore, cardAfter] = [onlyCard(before), onlyCard(after)]
    expect(cardAfter.key).toBe(cardBefore.key)
    const bodyBefore = linkedOf(cardBefore)
    const bodyAfter = linkedOf(cardAfter)
    expect(bodyBefore.nodes.map((n) => n.id).sort()).toEqual(bodyAfter.nodes.map((n) => n.id).sort())
    const idOf = (body: LinkedBody, text: string) => nodeWith(body, text).id
    // The node holding 3 is the head before the reversal and the tail after it: its position changes, its id does not.
    expect(idOf(bodyBefore, '3')).toBe(idOf(bodyAfter, '3'))
    expect(nodeWith(bodyBefore, '3').x).not.toBe(nodeWith(bodyAfter, '3').x)
  })
})
