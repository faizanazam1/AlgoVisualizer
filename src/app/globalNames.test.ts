// Names resolved as Python does (D77; ticket 56): a function that indexes a module-level structure gets Index Labels on
// its Card, and the index names leave the Value strip. Through the app store, on the golden Traces labels_global_array
// and labels_global_graph. Steps are found by what the innermost Frame holds at them.
import { describe, expect, it } from 'vitest'
import type { Frame } from '../trace/types'
import { loadFixture, openTrace, withAllCards } from '../testing/fixtures'
import type { CardScene, CanvasScene, GraphBody } from '../structures/cards'
import { selectScene, type Scene } from './scene'
import { reducer, type AppState } from './store'

function sceneAt(state: AppState, index: number): Scene {
  return selectScene(reducer(withAllCards(state), { type: 'jumpToStep', index }))
}

// The first Step where the innermost Frame satisfies `test`. Fails the test when there is none.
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

// The labels of the one row of an array Card.
function rowLabelsOf(card: CardScene) {
  if (card.body.kind !== 'array') throw new Error(`${card.key} is not an array`)
  return card.body.rows[0].labels
}

function graphOf(card: CardScene): GraphBody {
  if (card.body.kind !== 'graph') throw new Error(`${card.title} is drawn as ${card.body.kind}, not as a graph`)
  return card.body
}

// The integer a local of a Frame holds, or undefined.
function intOf(frame: Frame, name: string): number | undefined {
  const value = frame.locals[name]
  return value?.k === 'prim' && typeof value.v === 'number' ? value.v : undefined
}

describe('a global array indexed in a function (D77)', () => {
  it('the index labels the global array Card, and leaves the Value strip', () => {
    const state = openTrace(loadFixture('labels_global_array'))
    const scene = sceneAt(state, stepWhere(state, (frame) => frame.func === 'total_of' && intOf(frame, 'i') === 1))
    expect(rowLabelsOf(cardByKey(scene.canvas, '<module>::nums'))).toEqual([{ name: 'i', value: 1, cell: 1, text: 'i' }])
    expect(scene.canvas.labelled).toContain('i')
    expect(scene.values.items.map((item) => item.name)).not.toContain('i')
    expect(scene.values.items.map((item) => item.name)).toContain('total')
  })

  it('a local that shadows the global name resolves to the local, not the global', () => {
    const state = openTrace(loadFixture('labels_global_array'))
    const scene = sceneAt(state, stepWhere(state, (frame) => frame.func === 'shadowed' && intOf(frame, 'i') === 1))
    expect(rowLabelsOf(cardByKey(scene.canvas, 'shadowed::nums'))).toEqual([{ name: 'i', value: 1, cell: 1, text: 'i' }])
    expect(rowLabelsOf(cardByKey(scene.canvas, '<module>::nums'))).toEqual([])
  })
})

describe('a global graph indexed in a function (D77)', () => {
  it('the current node labels its vertex of the global graph, and nxt, a loop variable, stays in the Value strip', () => {
    const state = openTrace(loadFixture('labels_global_graph'))
    const k = stepWhere(state, (frame) => frame.func === 'bfs' && frame.line === 15 && frame.locals.nxt !== undefined)
    const frame = state.trace!.stackAt(k).at(-1)!
    const scene = sceneAt(state, k)
    const labelled = graphOf(cardByKey(scene.canvas, '<module>::graph')).vertices.filter((v) => v.labels.includes('node'))
    expect(labelled.map((v) => v.id)).toEqual([String(intOf(frame, 'node'))])
    expect(scene.canvas.labelled).toContain('node')
    const names = scene.values.items.map((item) => item.name)
    expect(names).not.toContain('node')
    expect(names).toContain('nxt')
  })
})
