// `# viz:` comments (DESIGN.md sections 4 and 6; ticket 23), through the app store: each test loads a golden Trace (the
// fixtures named magic_*), moves to its last Step and asserts on the Scene. The words of every View are checked too.
import { describe, expect, it } from 'vitest'
import { loadFixture, openTrace, withAllCards } from '../testing/fixtures'
import type { CardScene, CanvasScene } from '../structures/cards'
import { VIEW_WORDS, viewNamed } from '../structures/magic'
import type { ViewId } from '../structures/detect'
import { selectScene, type Scene } from './scene'
import { reducer, type AppState } from './store'

function lastSceneOf(name: string): { state: AppState; scene: Scene } {
  const state = openTrace(loadFixture(name))
  return { state, scene: selectScene(reducer(withAllCards(state), { type: 'jumpToStep', index: state.trace!.length - 1 })) }
}

function cardByKey(canvas: CanvasScene, key: string): CardScene {
  const card = canvas.cards.find((c) => c.key === key)
  if (!card) throw new Error(`no Card ${key}; have ${canvas.cards.map((c) => c.key).join(', ')}`)
  return card
}

describe('the words of each View (ticket 23)', () => {
  it('every View has its words, and each word names that View only', () => {
    for (const [view, words] of Object.entries(VIEW_WORDS) as [ViewId, readonly string[]][]) {
      expect(words.length).toBeGreaterThan(0)
      for (const word of words) expect(viewNamed(word)).toBe(view)
    }
  })

  it('words are case-insensitive and tolerant of whitespace; unknown words name no View', () => {
    expect(viewNamed('  Hash   MAP ')).toBe('hashMap')
    expect(viewNamed('N-ary Tree')).toBe('nary')
    expect(viewNamed('raw')).toBe('raw')
    expect(viewNamed('overlay')).toBe('overlay')
    // `graph` is a View word since ticket 52, so an unknown word is used here.
    expect(viewNamed('graph')).toBe('graph')
    expect(viewNamed('hexagon')).toBeNull()
    expect(viewNamed('')).toBeNull()
  })
})

describe('override: a `# viz:` comment forces the View, ahead of every other signal', () => {
  it('a forced queue beats the static stack usage of the same list, and the forced View is the top Candidate', () => {
    const { scene } = lastSceneOf('magic_override')
    const items = cardByKey(scene.canvas, '<module>::items')
    expect(items.view).toBe('queue')
    // The static usage (append and pop) still makes a stack, the next choice; the array is the default after it.
    expect(items.views.map((v) => v.view)).toEqual(['queue', 'stack', 'array', 'raw'])
    expect(items.warnings).toEqual([])
  })

  it('a forced array beats both the static stack usage and the name hint of the same list', () => {
    const { scene } = lastSceneOf('magic_override')
    const stack = cardByKey(scene.canvas, '<module>::stack')
    expect(stack.view).toBe('array')
    expect(stack.views.map((v) => v.view)).toEqual(['array', 'stack', 'raw'])
  })

  it('a forced View ranks above a heap that heapq uses (ticket 19)', () => {
    const { scene } = lastSceneOf('heaps_magic')
    expect(cardByKey(scene.canvas, '<module>::items').view).toBe('array')
  })
})

describe('scope: a comment in a function forces the View only in that function (ticket 37)', () => {
  it('the forced queue is drawn for the list of its function; the same name in another function keeps its own View', () => {
    const { scene } = lastSceneOf('magic_scope')
    const first = cardByKey(scene.canvas, 'first_pass::items')
    expect(first.view).toBe('queue')
    expect(first.warnings).toEqual([])
    const second = cardByKey(scene.canvas, 'second_pass::items')
    expect(second.view).not.toBe('queue')
    expect(second.views.map((v) => v.view)).not.toContain('queue')
    expect(second.warnings).toEqual([])
  })

  it('an ignored comment in a function warns on the Card of that function only', () => {
    const { scene } = lastSceneOf('magic_scope_invalid')
    const first = cardByKey(scene.canvas, 'first_pass::items')
    expect(first.views.map((v) => v.view)).not.toContain('set')
    expect(first.warnings).toEqual([
      'Line 2: "# viz: items as set" is ignored, because it does not hold at every Step of this Structure.',
    ])
    const second = cardByKey(scene.canvas, 'second_pass::items')
    expect(second.warnings).toEqual([])
    expect(scene.canvas.notes).toEqual([])
  })
})

describe('invalid override: a forced View that does not hold at every Step is ignored, with a warning on the Card', () => {
  it('a forced set on a list is ignored for its whole lifetime, and the Card says so', () => {
    const { scene } = lastSceneOf('magic_invalid')
    const nums = cardByKey(scene.canvas, '<module>::nums')
    expect(nums.views.map((v) => v.view)).not.toContain('set')
    expect(nums.view).toBe('array')
    expect(nums.warnings).toEqual(['Line 7: "# viz: nums as set" is ignored, because it does not hold at every Step of this Structure.'])
  })

  it('a forced hash map is ignored for the Structure whose Step breaks it, and the other Structure keeps it', () => {
    const { scene } = lastSceneOf('magic_invalid')
    // The dict holds only primitives, so the hash map holds for it at every Step.
    const counts = cardByKey(scene.canvas, '<module>::counts')
    expect(counts.view).toBe('hashMap')
    expect(counts.warnings).toEqual([])
    // The Box it holds from line 6 is a Structure of its own (a container of nodes, ADR-0001), where the hash map does not hold.
    const box = cardByKey(scene.canvas, '<module>::counts#2')
    expect(box.views.map((v) => v.view)).not.toContain('hashMap')
    expect(box.warnings).toEqual([
      'Line 5: "# viz: counts as hash map" is ignored, because it does not hold at every Step of this Structure.',
    ])
  })

  it('an ignored override does not stop the run: the trace is ok and nothing else is warned about', () => {
    const { scene } = lastSceneOf('magic_invalid')
    expect(scene.banners).toEqual([])
    expect(scene.canvas.notes).toEqual([])
  })
})

describe('unknown names: a warning for the Trace, not a failure (ticket 23)', () => {
  it('an unknown View word and a variable no Structure holds each get one note, with their line', () => {
    const { scene } = lastSceneOf('magic_unknown')
    expect(scene.canvas.notes).toEqual([
      'Line 1: "# viz: nums as banana" names no View this app knows ("banana"), so it is ignored.',
      'Line 2: "# viz: count as array" names "count", which no Structure in this run holds, so it is ignored.',
    ])
    // The run itself is fine, and the list it names is still drawn, by its default View.
    expect(scene.banners).toEqual([])
    expect(cardByKey(scene.canvas, '<module>::nums').view).toBe('array')
    expect(cardByKey(scene.canvas, '<module>::nums').warnings).toEqual([])
  })

  it('the notes are the same at every Step, since they are about the whole Trace', () => {
    const state = openTrace(loadFixture('magic_unknown'))
    const first = selectScene(reducer(state, { type: 'jumpToStep', index: 0 }))
    expect(first.canvas.notes).toHaveLength(2)
  })
})

describe('overlay: `# viz:` names the grid overlay, and a forced View keeps a set as its own Card', () => {
  it('a forced overlay draws its queue on the grid, and the forced set stays a Card of its own', () => {
    const { scene } = lastSceneOf('magic_overlay')
    expect(scene.canvas.overlays.map((o) => [o.key, o.onto, o.view])).toEqual([['flood::queue', 'flood::grid', 'overlay']])
    expect(cardByKey(scene.canvas, 'flood::seen').view).toBe('set')
    expect(cardByKey(scene.canvas, 'flood::seen').warnings).toEqual([])
    expect(scene.canvas.cards.map((c) => c.key)).not.toContain('flood::queue')
  })
})
