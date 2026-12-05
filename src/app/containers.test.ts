// Stacks, queues, hash maps and sets (DESIGN.md sections 6 and 7; D28, D34, D35; ticket 14), through the app store.
// Each test loads a golden Trace, moves to a Step and asserts on the Scene. Steps are found by what the innermost
// Frame holds, so the tests do not depend on exact Step numbers.
import { describe, expect, it } from 'vitest'
import type { Frame } from '../trace/types'
import { loadFixture, openTrace, withAllCards } from '../testing/fixtures'
import type { CardScene, CanvasScene, HashEntry, Inline, SeqRow } from '../structures/cards'
import { selectScene, type Scene } from './scene'
import { reducer, type AppState } from './store'

function sceneAt(state: AppState, index: number): Scene {
  return selectScene(reducer(withAllCards(state), { type: 'jumpToStep', index }))
}

function sceneAtEnd(name: string): Scene {
  const state = openTrace(loadFixture(name))
  return sceneAt(state, state.trace!.length - 1)
}

// The first Step where the innermost Frame satisfies `test`. Fails the test when there is none.
function stepWhere(state: AppState, test: (frame: Frame, k: number) => boolean): number {
  const trace = state.trace!
  for (let k = 0; k < trace.length; k++) {
    if (test(trace.stackAt(k).at(-1)!, k)) return k
  }
  throw new Error('no Step matches')
}

function intOf(frame: Frame, name: string): number | undefined {
  const value = frame.locals[name]
  return value?.k === 'prim' && typeof value.v === 'number' ? value.v : undefined
}

function cardByKey(canvas: CanvasScene, key: string): CardScene {
  const card = canvas.cards.find((c) => c.key === key)
  if (!card) throw new Error(`no Card ${key}; have ${canvas.cards.map((c) => c.key).join(', ')}`)
  return card
}

// The rows of a stack, queue or set Card, in order.
function rowsOf(card: CardScene): readonly SeqRow[] {
  if (card.body.kind === 'stack' || card.body.kind === 'queue' || card.body.kind === 'set') return card.body.rows
  throw new Error(`${card.key} is drawn as ${card.body.kind}, not as a sequence`)
}

// The text of each item of a sequence row, in order (a nested container shows its kind instead).
function itemTexts(items: readonly Inline[]): string[] {
  return items.map((item) => (item.kind === 'text' ? item.text : `<${item.kind}>`))
}

// The entries of a hash map Card's first dict.
function entriesOf(card: CardScene): readonly HashEntry[] {
  if (card.body.kind !== 'hashMap') throw new Error(`${card.key} is drawn as ${card.body.kind}, not as a hash map`)
  return card.body.maps[0].entries
}

describe('queues (D34 rule 2): pop(0), popleft, insert(0), a deque', () => {
  it('a list that takes from its front with pop(0) is a queue; a list built with insert(0) keeps its front first', () => {
    const scene = sceneAtEnd('containers_queue')
    expect(cardByKey(scene.canvas, 'drain_list::line').views.map((v) => v.view)).toEqual(['queue', 'array', 'raw'])
    const front = cardByKey(scene.canvas, 'fill_front::front')
    expect(front.view).toBe('queue')
    // Each insert(0) puts the new item at the front, so the last one inserted (7) is the first cell.
    expect(itemTexts(rowsOf(front)[0].items)).toEqual(['7', '6'])
  })

  it('a deque used with popleft is a queue', () => {
    const card = cardByKey(sceneAtEnd('containers_queue').canvas, 'drain_deque::queue')
    expect(card.view).toBe('queue')
    expect(card.views.map((v) => v.view)).toEqual(['queue', 'raw'])
  })

  it('a deque with no queue or stack usage is a queue by its runtime shape', () => {
    const card = cardByKey(sceneAtEnd('containers_queue').canvas, 'buffered::buf')
    expect(card.view).toBe('queue')
    expect(card.views.map((v) => v.view)).toEqual(['queue', 'raw'])
  })

  it('usage wins over the name: a list named stack that is only popped from its front is a queue, the stack second', () => {
    const card = cardByKey(sceneAtEnd('containers_stack').canvas, 'queue_named_stack::stack')
    expect(card.view).toBe('queue')
    expect(card.views.map((v) => v.view)).toEqual(['queue', 'stack', 'array', 'raw'])
  })

  it('a name hint makes a queue of a list named q that has no queue or stack usage', () => {
    const card = cardByKey(sceneAtEnd('containers_queue').canvas, 'named_q::q')
    expect(card.view).toBe('queue')
    expect(card.views.map((v) => v.view)).toEqual(['queue', 'array', 'raw'])
  })
})

describe('stacks (D34 rule 3): append and pop() only, a constant negative read, a name hint', () => {
  it('a list used only with append and pop is a stack, drawn upwards with the top item marked', () => {
    // daily_temperatures keeps the indices of the days still waiting for a warmer one, and reads stack[-1].
    const card = cardByKey(sceneAtEnd('gallery_daily_temperatures').canvas, 'daily_temperatures::stack')
    expect(card.view).toBe('stack')
    const items = rowsOf(card)[0].items
    expect(itemTexts(items)).toEqual(['2', '5'])
    expect(card.views.map((v) => v.view)).toEqual(['stack', 'array', 'raw'])
  })

  it('the stack of valid parentheses is a stack, ahead of the array View', () => {
    const scene = sceneAtEnd('gallery_valid_parentheses')
    expect(cardByKey(scene.canvas, 'is_valid::stack').view).toBe('stack')
  })

  it('a name hint alone makes a stack: stk, with no usage that says otherwise', () => {
    const card = cardByKey(sceneAtEnd('containers_stack').canvas, 'name_only::stk')
    expect(card.view).toBe('stack')
    expect(card.views.map((v) => v.view)).toEqual(['stack', 'array', 'raw'])
  })

  it('a list that is only appended to is an array: a stack needs a pop', () => {
    const card = cardByKey(sceneAtEnd('containers_stack').canvas, 'results_only::result')
    expect(card.view).toBe('array')
  })
})

describe('hash maps (D35): dicts, Counter and defaultdict', () => {
  it('a dict is a hash map, with its entries in insertion order', () => {
    const card = cardByKey(sceneAtEnd('containers_hash').canvas, 'first_seen::seen')
    expect(card.view).toBe('hashMap')
    expect(entriesOf(card).map((entry) => entry.key)).toEqual(["'x'", "'y'"])
    expect(entriesOf(card).map((entry) => (entry.value.kind === 'text' ? entry.value.text : '?'))).toEqual(['0', '1'])
  })

  it('Counter and defaultdict are hash maps too', () => {
    const scene = sceneAtEnd('containers_hash')
    expect(cardByKey(scene.canvas, 'count_words::counts').view).toBe('hashMap')
    expect(cardByKey(scene.canvas, 'group_by_length::groups').view).toBe('hashMap')
  })

  it('a dict of lists draws each list inline as a mini array in its value cell', () => {
    const entries = entriesOf(cardByKey(sceneAtEnd('containers_hash').canvas, 'group_by_length::groups'))
    const first = entries[0].value
    expect(entries[0].key).toBe('2')
    expect(first).toEqual({
      kind: 'seq',
      type: 'list',
      items: [
        { kind: 'text', text: "'ab'" },
        { kind: 'text', text: "'de'" },
      ],
      more: 0,
    })
  })

  it('containers of containers are drawn inline up to two levels; a container at the third level collapses to text', () => {
    // { "k": [[1, [2, 3]]] }: the list is level 1, the inner list level 2, and [2, 3] (level 3) is collapsed.
    const entries = entriesOf(cardByKey(sceneAtEnd('containers_hash').canvas, 'nested_depth::tree'))
    expect(entries).toEqual([
      {
        key: "'k'",
        value: {
          kind: 'seq',
          type: 'list',
          items: [
            {
              kind: 'seq',
              type: 'list',
              items: [
                { kind: 'text', text: '1' },
                { kind: 'text', text: '[…]' },
              ],
              more: 0,
            },
          ],
          more: 0,
        },
      },
    ])
  })
})

describe('sets (D35): items in the order they first appeared', () => {
  it('new items are appended, removed items disappear, and nothing reorders', () => {
    const state = openTrace(loadFixture('containers_sets'))
    // seen.add(3) and seen.add(1) run first; the next line-5 Step is `seen.discard(-e)` with e = -3, before it runs.
    const beforeDiscard = sceneAt(state, stepWhere(state, (frame) => frame.func === 'track' && frame.line === 5 && intOf(frame, 'e') === -3))
    expect(cardByKey(beforeDiscard.canvas, 'track::seen').view).toBe('set')
    expect(itemTexts(rowsOf(cardByKey(beforeDiscard.canvas, 'track::seen'))[0].items)).toEqual(['3', '1'])

    // After 3 is discarded, the set holds 1 alone; adding 2 appends it, and 1 stays where it was.
    const beforeAddTwo = sceneAt(state, stepWhere(state, (frame) => frame.func === 'track' && frame.line === 7 && intOf(frame, 'e') === 2))
    expect(itemTexts(rowsOf(cardByKey(beforeAddTwo.canvas, 'track::seen'))[0].items)).toEqual(['1'])

    const beforeAddFive = sceneAt(state, stepWhere(state, (frame) => frame.func === 'track' && frame.line === 7 && intOf(frame, 'e') === 5))
    expect(itemTexts(rowsOf(cardByKey(beforeAddFive.canvas, 'track::seen'))[0].items)).toEqual(['1', '2'])

    const end = sceneAt(state, state.trace!.length - 1)
    expect(itemTexts(rowsOf(cardByKey(end.canvas, 'track::seen'))[0].items)).toEqual(['1', '2', '5'])
  })
})

describe('priority (D34): # viz: > static usage > runtime shape > name hints > default', () => {
  it('a # viz: comment ranks its View first, above the static usage that would make the list a queue', () => {
    const card = cardByKey(sceneAtEnd('containers_priority').canvas, 'drain::queue')
    expect(card.views.map((v) => v.view)).toEqual(['array', 'queue', 'raw'])
    expect(card.view).toBe('array')
  })

  it('static usage ranks a queue above the default array, with no comment', () => {
    const card = cardByKey(sceneAtEnd('containers_priority').canvas, 'drain_plain::line')
    expect(card.view).toBe('queue')
    expect(card.views.map((v) => v.view)).toEqual(['queue', 'array', 'raw'])
  })

  it('a deque used with append and pop is a stack by static usage, ahead of its queue shape', () => {
    const card = cardByKey(sceneAtEnd('containers_queue').canvas, 'undo_log::undo')
    expect(card.view).toBe('stack')
    expect(card.views.map((v) => v.view)).toEqual(['stack', 'queue', 'raw'])
  })
})

describe('the View a user chooses for a container Card (D9, D38)', () => {
  it('a stack can be drawn as the raw value, and a View the Card does not offer is ignored', () => {
    const state = openTrace(loadFixture('containers_stack'))
    const k = state.trace!.length - 1
    const chosen = reducer(state, { type: 'cardViewChosen', key: 'check_brackets::stack', view: 'raw' })
    expect(cardByKey(sceneAt(chosen, k).canvas, 'check_brackets::stack').view).toBe('raw')
    const offered = reducer(state, { type: 'cardViewChosen', key: 'check_brackets::stack', view: 'hashMap' })
    expect(cardByKey(sceneAt(offered, k).canvas, 'check_brackets::stack').view).toBe('stack')
  })
})
