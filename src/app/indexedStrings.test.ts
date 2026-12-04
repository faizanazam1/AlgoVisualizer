// Indexed strings (DESIGN.md sections 5, 6 and 14; ticket 13), through the app store: each test loads a golden Trace,
// moves to a Step and asserts on the Scene. Steps are found by what the innermost Frame does at them, so the tests do
// not depend on exact Step numbers.
import { describe, expect, it } from 'vitest'
import type { Frame } from '../trace/types'
import { loadFixture, openTrace } from '../testing/fixtures'
import type { ArrayRow, CanvasScene, CardScene } from '../structures/cards'
import { selectScene, type Scene } from './scene'
import { reducer, type AppState } from './store'

function sceneAt(state: AppState, index: number): Scene {
  return selectScene(reducer(state, { type: 'jumpToStep', index }))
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

function rowOf(card: CardScene): ArrayRow {
  if (card.body.kind !== 'array') throw new Error(`${card.key} is not an array`)
  return card.body.rows[0]
}

describe('an indexed string is a Card; a string without an Index binding stays in the Value strip (D46)', () => {
  it('the string the code indexes is a Card, and the string it does not index is in the Value strip', () => {
    const state = openTrace(loadFixture('strings_binary'))
    const k = stepWhere(state, (frame) => frame.func === 'first_at_least' && frame.line === 7)
    const scene = sceneAt(state, k)
    expect(cardByKey(scene.canvas, 'first_at_least::s').view).toBe('array')
    expect(scene.values.items.map((item) => item.name)).toContain('target')
    expect(scene.values.items.map((item) => item.name)).not.toContain('s')
  })

  it('a string with no Index binding gets no Card, so it stays in the Value strip', () => {
    const state = openTrace(loadFixture('strings_rebind'))
    const k = stepWhere(state, (frame) => frame.func === '<module>' && frame.line === 11)
    const scene = sceneAt(state, k)
    expect(scene.canvas.cards.map((c) => c.title)).not.toContain('label')
    expect(scene.values.items.map((item) => [item.name, item.text])).toContainEqual(['label', "'banana'"])
  })

  it('a drawn indexed string leaves the Value strip, since its Card shows it', () => {
    const state = openTrace(loadFixture('strings_binary'))
    const k = stepWhere(state, (frame) => frame.func === 'first_at_least' && frame.line === 7)
    expect(sceneAt(state, k).canvas.labelled).toContain('s')
  })

  it('an inner call that holds a number under the same name keeps it in the Value strip, though an outer call holds the string', () => {
    const state = openTrace(loadFixture('strings_shadowed'))
    const k = stepWhere(state, (frame) => frame.func === 'walk' && frame.locals.n?.k === 'prim' && frame.locals.n.v === 1)
    const scene = sceneAt(state, k)
    expect(state.trace!.stackAt(k).at(-1)!.locals.s).toEqual({ k: 'prim', v: 1 })
    expect(cardByKey(scene.canvas, 'walk::s').greyed).toBe(false)
    expect(scene.values.items).toContainEqual({ name: 's', text: '1' })
    expect(scene.canvas.labelled).not.toContain('s')
  })

  it('a string that has left the stack stays as a greyed Card, with the text it last held', () => {
    const state = openTrace(loadFixture('strings_binary'))
    const last = state.trace!.length - 1
    const card = cardByKey(sceneAt(state, last).canvas, 'first_at_least::s')
    expect(card.greyed).toBe(true)
    expect(rowOf(card).cells.join('')).toBe('abcdefghij')
  })
})

describe('rebinding updates the same Card in place (ticket 13)', () => {
  it('s = s[1:] keeps the key, and the Card shows each new text in turn', () => {
    const state = openTrace(loadFixture('strings_rebind'))
    const texts: string[] = []
    const keys = new Set<string>()
    for (let k = 0; k < state.trace!.length; k++) {
      const card = sceneAt(state, k).canvas.cards.find((c) => c.key === 'drop_front::s' && !c.greyed)
      if (!card) continue
      keys.add(card.key)
      const text = rowOf(card).cells.join('')
      if (texts[texts.length - 1] !== text) texts.push(text)
    }
    expect(keys).toEqual(new Set(['drop_front::s']))
    expect(texts).toEqual(['banana', 'anana', 'nana'])
  })

  it('a rebinding is a change of the Card, so "change ▶" jumps to it (ticket 24)', () => {
    const state = openTrace(loadFixture('strings_rebind'))
    // The last Step where the string still reads banana: the next Step after it is the rebinding.
    let k = -1
    for (let step = 0; step < state.trace!.length; step++) {
      const card = sceneAt(state, step).canvas.cards.find((c) => c.key === 'drop_front::s' && !c.greyed)
      if (card && rowOf(card).cells.join('') === 'banana') k = step
    }
    const before = sceneAt(state, k)
    expect(cardByKey(before.canvas, 'drop_front::s').changes.forward).toBe(true)
    const at = reducer(state, { type: 'jumpToStep', index: k })
    const jumped = reducer(at, { type: 'changeJumped', key: 'drop_front::s', direction: 'forward' })
    expect(rowOf(cardByKey(selectScene(jumped).canvas, 'drop_front::s')).cells.join('')).toBe('anana')
  })
})

describe('index Labels, the ghost cell, bands and reads work on string Cards (ticket 12)', () => {
  it('lo and hi are Labels on the string, hi = len(s) is the ghost cell past the end', () => {
    const state = openTrace(loadFixture('strings_binary'))
    const k = stepWhere(state, (frame) => frame.func === 'first_at_least' && frame.line === 6)
    const row = rowOf(cardByKey(sceneAt(state, k).canvas, 'first_at_least::s'))
    expect(row.count).toBe(10)
    // hi is 10 at the start of the search: a ghost cell just past the last character, labelled with its name.
    expect(row.labels).toContainEqual({ name: 'hi', value: 10, cell: 10, text: 'hi' })
    expect(row.labels).toContainEqual({ name: 'lo', value: 0, cell: 0, text: 'lo' })
  })

  it('the slice on its line is a band over the characters it covers', () => {
    const state = openTrace(loadFixture('strings_binary'))
    const k = stepWhere(state, (frame) => frame.func === 'first_at_least' && frame.line === 6)
    expect(rowOf(cardByKey(sceneAt(state, k).canvas, 'first_at_least::s')).bands).toEqual([{ from: 0, to: 10 }])
  })

  it('the character the line reads is a read highlight', () => {
    const state = openTrace(loadFixture('strings_binary'))
    const k = stepWhere(state, (frame) => frame.func === 'first_at_least' && frame.line === 7)
    const row = rowOf(cardByKey(sceneAt(state, k).canvas, 'first_at_least::s'))
    const mid = state.trace!.stackAt(k).at(-1)!.locals.mid
    expect(mid).toEqual({ k: 'prim', v: 5 })
    expect(row.reads).toEqual([5])
  })
})

describe('lists of strings are ordinary arrays with string cells (ticket 13)', () => {
  it('words is an array Card whose cells are the quoted strings', () => {
    const state = openTrace(loadFixture('strings_list'))
    const last = state.trace!.length - 1
    const card = cardByKey(sceneAt(state, last).canvas, '<module>::words')
    expect(card.view).toBe('array')
    expect(rowOf(card).cells).toEqual(["'eat'", "'tea'", "'tan'"])
  })

  it('a string taken from the list is not an indexed string: word gets no Card', () => {
    const state = openTrace(loadFixture('strings_list'))
    const last = state.trace!.length - 1
    expect(sceneAt(state, last).canvas.cards.map((c) => c.key)).not.toContain('<module>::word')
  })
})
