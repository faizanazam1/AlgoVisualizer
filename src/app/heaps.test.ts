// Heaps (DESIGN.md sections 6, 7 and 10; ticket 19), through the app store: detection (heapq calls first, then the name
// hints, after a magic comment), and the mapping between the array and its mirrored tree at a Step.
import { describe, expect, it } from 'vitest'
import { loadFixture, openTrace, withAllCards } from '../testing/fixtures'
import type { CardScene, CanvasScene, HeapBody } from '../structures/cards'
import { selectScene, type Scene } from './scene'
import { reducer, type AppState } from './store'

function sceneAt(state: AppState, index: number): Scene {
  return selectScene(reducer(withAllCards(state), { type: 'jumpToStep', index }))
}

function cardByKey(canvas: CanvasScene, key: string): CardScene {
  const card = canvas.cards.find((c) => c.key === key)
  if (!card) throw new Error(`no Card ${key}; have ${canvas.cards.map((c) => c.key).join(', ')}`)
  return card
}

function heapOf(card: CardScene): HeapBody {
  if (card.body.kind !== 'heap') throw new Error(`${card.key} is drawn as ${card.body.kind}, not as a heap`)
  return card.body
}

// The first Step where the Card `key` is drawn.
function firstStepWith(state: AppState, key: string): number {
  const trace = state.trace!
  for (let k = 0; k < trace.length; k++) {
    if (sceneAt(state, k).canvas.cards.some((c) => c.key === key)) return k
  }
  throw new Error(`no Step draws ${key}`)
}

describe('detection: a heapq call, then the name hints (D34)', () => {
  it('the list of the kth-largest program is a heap, ahead of the array and the raw value', () => {
    const state = openTrace(loadFixture('gallery_kth_largest'))
    const scene = sceneAt(state, state.trace!.length - 1)
    const heap = cardByKey(scene.canvas, 'find_kth_largest::heap')
    expect(heap.view).toBe('heap')
    expect(heap.views.map((v) => v.view)).toEqual(['heap', 'array', 'raw'])
  })

  it('a list named pq with no heapq call is a heap by its name, with the array second', () => {
    const state = openTrace(loadFixture('heaps_names'))
    const card = cardByKey(sceneAt(state, state.trace!.length - 1).canvas, '<module>::pq')
    expect(card.views.map((v) => v.view)).toEqual(['heap', 'array', 'raw'])
  })

  it('lists that only heapq.merge, nlargest and nsmallest read are not heaps: they are arrays (D34)', () => {
    const state = openTrace(loadFixture('heaps_merge_only'))
    const scene = sceneAt(state, state.trace!.length - 1)
    for (const key of ['<module>::a', '<module>::b', '<module>::merged']) {
      expect(cardByKey(scene.canvas, key).views.map((v) => v.view)).not.toContain('heap')
    }
    expect(cardByKey(scene.canvas, '<module>::merged').view).toBe('array')
  })

  it('a magic comment ranks the array above a heap that heapq uses', () => {
    const state = openTrace(loadFixture('heaps_magic'))
    const card = cardByKey(sceneAt(state, state.trace!.length - 1).canvas, '<module>::items')
    expect(card.view).toBe('array')
    expect(card.views.map((v) => v.view)).toEqual(['array', 'heap', 'raw'])
  })

  it('View as can choose the array for a heap, and the Card then has no tree', () => {
    const state = openTrace(loadFixture('heaps_names'))
    const chosen = reducer(state, { type: 'cardViewChosen', key: '<module>::pq', view: 'array' })
    const card = cardByKey(sceneAt(chosen, chosen.trace!.length - 1).canvas, '<module>::pq')
    expect(card.view).toBe('array')
  })
})

describe('the array and the mirrored tree agree at a Step', () => {
  it('each tree node carries the text of its array cell, and the parent of item i is (i - 1) / 2', () => {
    const state = openTrace(loadFixture('gallery_kth_largest'))
    const k = state.trace!.length - 1
    const heap = heapOf(cardByKey(sceneAt(state, k).canvas, 'find_kth_largest::heap'))
    const row = heap.rows[0]
    const tree = heap.trees[0]
    expect(row.cells).toEqual(['5', '6'])
    expect(tree.nodes.map((node) => node.text)).toEqual(row.cells)
    expect(tree.nodes.map((node) => node.parent)).toEqual([null, 0])
    expect(tree.edges.map((edge) => [edge.from, edge.to])).toEqual([[0, 1]])
  })

  it('the tree of a heap holds every item of the array once, and no more', () => {
    const state = openTrace(loadFixture('heaps_names'))
    const heap = heapOf(cardByKey(sceneAt(state, state.trace!.length - 1).canvas, '<module>::pq'))
    expect(heap.rows[0].cells).toEqual(['4', '9', '1'])
    expect(heap.trees[0].nodes.map((node) => node.index)).toEqual([0, 1, 2])
    expect(heap.trees[0].edges.map((edge) => [edge.from, edge.to])).toEqual([
      [0, 1],
      [0, 2],
    ])
  })

  it('tuple items show inline in both halves', () => {
    const state = openTrace(loadFixture('heaps_tuples'))
    const heap = heapOf(cardByKey(sceneAt(state, state.trace!.length - 1).canvas, '<module>::tasks'))
    // After heapreplace, the root is (3, 'write') and its child (5, 'ship').
    expect(heap.rows[0].cells).toEqual(["(3, 'write')", "(5, 'ship')"])
    expect(heap.trees[0].nodes.map((node) => node.text)).toEqual(heap.rows[0].cells)
  })

  it('a heap is never shaded as sorted, since heappush and heappop reorder it', () => {
    const state = openTrace(loadFixture('heaps_tuples'))
    for (let k = 0; k < state.trace!.length; k++) {
      const card = sceneAt(state, k).canvas.cards.find((c) => c.key === '<module>::tasks')
      if (card?.body.kind === 'heap') expect(card.body.rows.every((row) => row.sorted.length === 0)).toBe(true)
    }
  })

  it('the heap Card is drawn from the Step its list first exists', () => {
    const state = openTrace(loadFixture('gallery_kth_largest'))
    expect(firstStepWith(state, 'find_kth_largest::heap')).toBeGreaterThan(0)
    expect(cardByKey(sceneAt(state, 4).canvas, 'find_kth_largest::heap').view).toBe('heap')
  })
})
