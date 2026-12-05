// List handles (ticket 77, D104): a wrapper object that holds a chain through an attribute (`LinkedList.head`) is captioned
// and its attributes are tags on the nodes, rather than the Structure falling back to a record. Each test loads a golden
// Trace, moves to a Step and asserts on the Scene; Steps are found by what the innermost Frame holds at them.
import { describe, expect, it } from 'vitest'
import type { Frame } from '../trace/types'
import { loadFixture, openTrace } from '../testing/fixtures'
import { TraceStore } from '../trace/traceStore'
import type { CardScene, LinkedBody } from '../structures/cards'
import { analysisOf } from '../structures/analysis'
import { linkedSize } from '../structures/linkedList'
import { roomOf } from '../structures/tags'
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

function cardTitled(scene: Scene, title: string): CardScene {
  const card = scene.canvas.cards.find((c) => c.title === title)
  if (!card) throw new Error(`no Card ${title}; have ${scene.canvas.cards.map((c) => c.title).join(', ')}`)
  return card
}

function linkedOf(card: CardScene): LinkedBody {
  if (card.body.kind !== 'linked') throw new Error(`${card.title} is drawn as ${card.body.kind}, not a linked list`)
  return card.body
}

// The node texts from left to right: the chain's order (the nodes of one row).
function textsLeftToRight(body: LinkedBody): string[] {
  return [...body.nodes].sort((a, b) => a.x - b.x).map((node) => node.text)
}

function nodeWith(body: LinkedBody, text: string) {
  const node = body.nodes.find((n) => n.text === text)
  if (!node) throw new Error(`no node ${text}; have ${body.nodes.map((n) => n.text).join(', ')}`)
  return node
}

describe('a wrapper object holding the chain through head (ticket 77)', () => {
  const state = openTrace(loadFixture('user_linked_list_wrapper'))
  const last = lastIndex(state)

  it('is drawn as a linked list, captioned with its class, and not as a record', () => {
    const card = cardTitled(sceneAt(state, last), 'lst')
    expect(card.view).toBe('linked')
    expect(linkedOf(card).caption).toBe('LinkedList')
  })

  it('the Structure offers the linked list first', () => {
    const analysis = analysisOf(new TraceStore(loadFixture('user_linked_list_wrapper')))
    const lst = analysis.structures.find((s) => s.keyVar === 'lst')!
    expect(lst.candidates[0].view).toBe('linked')
  })

  it('at the last Step the chain is 38 -> 12 -> 45 -> 7, and nothing else is drawn as a node', () => {
    const body = linkedOf(cardTitled(sceneAt(state, last), 'lst'))
    expect(body.nodes).toHaveLength(4)
    expect(textsLeftToRight(body)).toEqual(['38', '12', '45', '7'])
    expect(body.edges.filter((edge) => edge.kind === 'next')).toHaveLength(3)
  })

  it('the first node carries the .head tag, after no variable (the handle is not a Label on any node)', () => {
    const body = linkedOf(cardTitled(sceneAt(state, last), 'lst'))
    expect(nodeWith(body, '38').labels).toContain('.head')
    for (const node of body.nodes.filter((n) => n.text !== '38')) expect(node.labels).not.toContain('.head')
  })

  it('while append walks the chain, its current variable labels the node it points at', () => {
    const k = stepWhere(state, (frame) => frame.func === 'LinkedList.append' && frame.locals.current !== undefined && frame.locals.current.k === 'ref')
    const scene = sceneAt(state, k)
    const frame = state.trace!.stackAt(k).at(-1)!
    const pointed = frame.locals.current
    if (pointed.k !== 'ref') throw new Error('current is not a reference')
    // The Card is titled after the new node while it is unlinked (the Selected Frame's name for a root, as today), so it is found as
    // the one linked Card.
    const cards = scene.canvas.cards.filter((c) => c.body.kind === 'linked')
    expect(cards).toHaveLength(1)
    const body = linkedOf(cards[0])
    expect(body.nodes.find((node) => node.id === pointed.id)?.labels).toContain('current')
  })

  it('the nodes it holds are drawn in its Card, and no other Card is a linked list', () => {
    const scene = sceneAt(state, last)
    expect(scene.canvas.cards.filter((c) => c.body.kind === 'linked').map((c) => c.title)).toEqual(['lst'])
  })
})

describe('a wrapper with head, tail and size (ticket 77)', () => {
  const state = openTrace(loadFixture('user_linked_list_head_tail'))
  const last = lastIndex(state)

  it('is captioned with its size, and both ends are tags: .head on the first node, .tail on the last', () => {
    const body = linkedOf(cardTitled(sceneAt(state, last), 'queue'))
    expect(body.caption).toBe('LinkedList (size=3)')
    expect(textsLeftToRight(body)).toEqual(['1', '2', '3'])
    expect(nodeWith(body, '1').labels).toContain('.head')
    expect(nodeWith(body, '1').labels).not.toContain('.tail')
    expect(nodeWith(body, '3').labels).toContain('.tail')
    expect(nodeWith(body, '3').labels).not.toContain('.head')
  })

  it('leaves room for the caption over the chain and for the tags, which the Structure keeps over the whole Trace', () => {
    const analysis = analysisOf(new TraceStore(loadFixture('user_linked_list_head_tail')))
    const queue = analysis.structures.find((s) => s.keyVar === 'queue')!
    expect(queue.room.linked.caption).toBe(true)
    expect(queue.room.linked.labels.count).toBeGreaterThanOrEqual(2)
  })

  it('before the first push the handle is an empty list, captioned with its attributes, and drawn as one empty node\'s room', () => {
    const k = stepWhere(state, (frame) => frame.func === '<module>' && frame.locals.queue !== undefined)
    const card = cardTitled(sceneAt(state, k), 'queue')
    const body = linkedOf(card)
    expect(body.nodes).toHaveLength(0)
    // The caption is the tree caption's text: the class and its plain attributes, None included (cards.ts captionOf).
    expect(body.caption).toBe('LinkedList (head=None, tail=None, size=0)')
    expect(card.size.width).toBeGreaterThan(0)
  })
})

describe('list handle layout (ticket 77)', () => {
  it('a caption adds one room over the first row, as a tree caption does', () => {
    const plain = linkedSize(3, 1, { labels: roomOf([]), fan: 0 })
    const captioned = linkedSize(3, 1, { labels: roomOf([]), fan: 0, caption: true })
    expect(captioned.height).toBe(plain.height + 24)
    expect(captioned.width).toBe(plain.width)
  })
})
