// Focus on the Cards (ticket 79, D106): only the active and the previous Structure, the pinned Cards and, when the user asks,
// every Card. The user's merge sort pipeline (fixtures/programs/user_merge_sort_pipeline.py) is the fixture: the Steps below
// are found from its Frames, not hard-coded.
import { describe, expect, it } from 'vitest'
import type { Frame } from '../trace/types'
import { loadFixture, openTrace } from '../testing/fixtures'
import { TraceStore } from '../trace/traceStore'
import { selectScene } from '../app/scene'
import { reducer } from '../app/store'
import { analysisOf } from './analysis'
import { structureChanges } from './changes'
import { canvasAt } from './cards'
import { focusAt, focusedCanvasAt } from './focus'

const NAME = 'user_merge_sort_pipeline'
const store = new TraceStore(loadFixture(NAME))
const last = store.length - 1

// The Frame at the top of the stack at Step k, and the key of the Structure its local `name` refers to.
function innermost(k: number): Frame {
  return store.stackAt(k).at(-1)!
}

function keyOfLocal(frame: Frame, name: string): string {
  const value = frame.locals[name]
  if (value?.k !== 'ref') throw new Error(`${name} does not refer to an object in ${frame.func}`)
  const analysis = analysisOf(store)
  const index = analysis.structureOf.get(value.id)
  return analysis.structures.find((info) => info.index === index)!.key
}

// The module Frame at Step k (the bottom of the stack).
function moduleFrame(k: number): Frame {
  return store.stackAt(k)[0]
}

const stepsWhere = (test: (k: number) => boolean): number[] => {
  const found: number[] = []
  for (let k = 0; k < store.length; k++) if (test(k)) found.push(k)
  return found
}

describe('focus on the user merge sort pipeline (ticket 79)', () => {
  it('draws the active Card as the call arr inside the deepest merge_sort calls, and at most two Cards', () => {
    const inMerge = stepsWhere((k) => innermost(k).func === 'merge_sort')
    expect(inMerge.length).toBeGreaterThan(0)
    const deepest = Math.max(...inMerge.map((k) => store.stackAt(k).length))
    const at = inMerge.filter((k) => store.stackAt(k).length === deepest)
    expect(at.length).toBeGreaterThan(0)
    for (const k of at) {
      // Cards are drawn in order of appearance, so the active one is found by its key, not by its place.
      const scene = focusedCanvasAt(store, k, {}, false)
      expect(scene.cards.length, `Step ${k}`).toBeLessThanOrEqual(2)
      const active = scene.cards.find((card) => card.key === keyOfLocal(innermost(k), 'arr'))
      // Several Cards are titled `arr`, so each carries its count (ticket 82, D109).
      expect(active?.title, `Step ${k}`).toMatch(/^arr( \(\d+\))?$/)
    }
  })

  it('draws the sorted list as the active Structure inside binary_search', () => {
    const inSearch = stepsWhere((k) => innermost(k).func === 'binary_search')
    expect(inSearch.length).toBeGreaterThan(0)
    for (const k of inSearch) {
      const sorted = keyOfLocal(moduleFrame(k), 'sorted_data')
      expect(keyOfLocal(innermost(k), 'arr'), `Step ${k}`).toBe(sorted)
      expect(focusAt(store, k, {}).active, `Step ${k}`).toBe(sorted)
    }
  })

  it('draws frequencies as active and the sorted list as previous during the frequencies loop', () => {
    const inLoop = stepsWhere((k) => {
      const frame = moduleFrame(k)
      return frame.line === 94 && frame.locals.frequencies?.k === 'ref'
    })
    expect(inLoop.length).toBeGreaterThan(0)
    for (const k of inLoop) {
      const frame = moduleFrame(k)
      const focus = focusAt(store, k, {})
      expect(focus.active, `Step ${k}`).toBe(keyOfLocal(frame, 'frequencies'))
      expect(focus.previous, `Step ${k}`).toBe(keyOfLocal(frame, 'sorted_data'))
    }
  })

  it('draws at most two Cards at the last Step and folds the rest into the row', () => {
    const everyCard = canvasAt(store, last, {}).cards.map((card) => card.key)
    const scene = focusedCanvasAt(store, last, {}, false)
    const drawn = scene.cards.map((card) => card.key)
    expect(drawn.length).toBeLessThanOrEqual(2)
    expect(scene.folded).not.toBeNull()
    expect(scene.folded!.open).toBe(false)
    expect(scene.folded!.cards.map((card) => card.key)).toEqual(everyCard.filter((key) => !drawn.includes(key)))
  })

  // Decided in review (D106): a Structure that is gone (its Card greyed) loses to any live one, so a dead merge half never
  // takes the place of a live list; it is still shown when fewer than two live Structures have been touched.
  it('makes a greyed Card active or previous only when fewer than two live Cards have been touched', () => {
    for (let k = 0; k < store.length; k++) {
      const cards = canvasAt(store, k, {}).cards
      const greyed = new Set(cards.filter((card) => card.greyed).map((card) => card.key))
      const { active, previous } = focusAt(store, k, {})
      const chosen = [active, previous].filter((key): key is string => key !== null)
      const live = cards.filter((card) => !card.greyed && (structureChanges(store).get(card.key)?.[0] ?? Infinity) <= k).length
      if (live >= 2) expect(chosen.filter((key) => greyed.has(key)), `Step ${k}`).toEqual([])
      if (chosen.some((key) => greyed.has(key))) expect(live, `Step ${k}`).toBeLessThan(2)
    }
  })

  it('still shows the greyed Cards at the last Step of a program whose function has returned', () => {
    const kth = new TraceStore(loadFixture('gallery_kth_largest'))
    const end = kth.length - 1
    expect(focusAt(kth, end, {}).active).not.toBeNull()
  })

  it('has no folded row when every Card fits: two or fewer drawn', () => {
    const k = stepsWhere((step) => canvasAt(store, step, {}).cards.length <= 2)[0]
    expect(k).toBeDefined()
    expect(focusedCanvasAt(store, k, {}, false).folded).toBeNull()
  })
})

describe('pinned and show-all Cards (ticket 79)', () => {
  it('keeps a pinned Card drawn when it is neither active nor previous', () => {
    const everyCard = canvasAt(store, last, {}).cards
    const shown = focusedCanvasAt(store, last, {}, false).cards.map((card) => card.key)
    const other = everyCard.find((card) => !shown.includes(card.key))
    expect(other, 'a Card to pin').toBeDefined()
    const pinned = focusedCanvasAt(store, last, { [other!.key]: { pinned: true } }, false)
    expect(pinned.cards.map((card) => card.key)).toContain(other!.key)
    expect(pinned.cards.length).toBe(shown.length + 1)
  })

  it('draws every Card when the user views all, the focused ones first and the rest below them (ticket 84, D111)', () => {
    const everyCard = canvasAt(store, last, {}).cards
    const focused = focusedCanvasAt(store, last, {}, false).cards.map((card) => card.key)
    const scene = focusedCanvasAt(store, last, {}, true)
    const keys = scene.cards.map((card) => card.key)
    expect([...keys].sort()).toEqual(everyCard.map((card) => card.key).sort())
    expect(keys.slice(0, focused.length)).toEqual(focused)
    // The rest keep their order of appearance.
    const rest = everyCard.map((card) => card.key).filter((key) => !focused.includes(key))
    expect(keys.slice(focused.length)).toEqual(rest)
    expect(scene.folded).not.toBeNull()
    expect(scene.folded!.open).toBe(true)
    expect(scene.folded!.cards.length).toBe(everyCard.length - 2)
  })

  it('keeps a user-hidden Card hidden, apart from the folded row', () => {
    const everyCard = canvasAt(store, last, {}).cards
    const hiddenKey = everyCard[0].key
    const scene = focusedCanvasAt(store, last, { [hiddenKey]: { hidden: true } }, false)
    expect(scene.cards.map((card) => card.key)).not.toContain(hiddenKey)
    expect(scene.hidden.map((card) => card.key)).toEqual([hiddenKey])
    expect(scene.folded!.cards.map((card) => card.key)).not.toContain(hiddenKey)
  })
})

describe('the Scene and the Show all choice (ticket 79)', () => {
  it('folds the Cards until the user shows all, and "Show fewer" folds them again', () => {
    const jumped = reducer(openTrace(loadFixture(NAME)), { type: 'jumpToStep', index: last })
    const folded = selectScene(jumped).canvas
    expect(folded.folded?.open).toBe(false)
    expect(folded.cards.length).toBeLessThanOrEqual(2)

    const all = selectScene(reducer(jumped, { type: 'allCardsToggled' })).canvas
    expect(all.cards.length).toBe(folded.cards.length + folded.folded!.cards.length)
    expect(all.folded?.open).toBe(true)

    const again = selectScene(reducer(reducer(jumped, { type: 'allCardsToggled' }), { type: 'allCardsToggled' })).canvas
    expect(again.cards.map((card) => card.key)).toEqual(folded.cards.map((card) => card.key))
  })
})

// The gallery's shortest path BFS: `for nxt in graph[node]` reads the graph on its line (ticket 79, D106, on the line).
describe('the BFS gallery program (ticket 79)', () => {
  const bfs = new TraceStore(loadFixture('gallery_shortest_path_bfs'))
  const graph = 'shortest_path::graph'
  const queue = 'shortest_path::queue'
  const onLine = (k: number, line: number) => {
    const frame = bfs.stackAt(k).at(-1)!
    return frame.func === 'shortest_path' && frame.line === line
  }
  const stepsOnLine = (line: number) => {
    const found: number[] = []
    for (let k = 0; k < bfs.length; k++) if (onLine(k, line)) found.push(k)
    return found
  }

  it('the graph is active on the for line that reads it, when nothing changed on that Step', () => {
    const forLine = stepsOnLine(15).filter((k) => focusAt(bfs, k, {}).active === graph)
    expect(forLine.length).toBeGreaterThan(0)
    for (const k of forLine) expect(changesAt(bfs, k, graph), `Step ${k}`).toBe(false)
  })

  it('the graph is previous on the for line after the queue changed, the queue being active', () => {
    const after = stepsOnLine(15).filter((k) => focusAt(bfs, k, {}).previous === graph)
    expect(after.length).toBeGreaterThan(0)
    for (const k of after) {
      expect(focusAt(bfs, k, {}).active, `Step ${k}`).toBe(queue)
      expect(changesAt(bfs, k, queue), `Step ${k}`).toBe(true)
    }
  })
})

// Whether a Structure changes at Step k (changes.ts).
function changesAt(store: TraceStore, k: number, key: string): boolean {
  return (structureChanges(store).get(key) ?? []).includes(k)
}

describe('a hidden Card in the ranking (ticket 79, D106)', () => {
  it('a hidden active Card is skipped: the two next most recent Cards are active and previous', () => {
    const last = store.length - 1
    const focus = focusAt(store, last, {})
    expect(focus.active).not.toBeNull()
    const hidden = focusAt(store, last, { [focus.active!]: { hidden: true } })
    expect(hidden.active).toBe(focus.previous)
    expect(hidden.previous).not.toBe(focus.active)
    expect(hidden.previous).not.toBeNull()
    const drawn = focusedCanvasAt(store, last, { [focus.active!]: { hidden: true } }, false).cards.map((card) => card.key)
    expect(drawn).not.toContain(focus.active)
    expect(drawn).toContain(hidden.active)
  })
})

describe('an overlay on a grid (ticket 79, D106)', () => {
  // Number of Islands draws the visited set on the grid (ticket 22): the set's changes are the grid's touches.
  const islands = new TraceStore(loadFixture('gallery_number_of_islands'))
  const overlay = analysisOf(islands).structures.find((info) => info.overlayOn !== undefined)!

  it('an overlaid set changing at a Step makes its grid the active Card there', () => {
    const changes = structureChanges(islands).get(overlay.key) ?? []
    expect(changes.length).toBeGreaterThan(0)
    for (const k of changes) {
      expect(focusAt(islands, k, {}).active, `Step ${k}`).toBe(overlay.overlayOn)
      expect(focusedCanvasAt(islands, k, {}, false).cards.map((card) => card.key), `Step ${k}`).toContain(overlay.overlayOn)
    }
  })
})

describe('the hidden-Cards menu (ticket 85, D112)', () => {
  it('numbers hidden Cards with the drawn ones, so the menu and the headers agree', () => {
    const shown = focusedCanvasAt(store, last, {}, true).cards
    const repeated = shown.find((card) => /^arr \(\d+\)$/.test(card.title))
    expect(repeated, 'a numbered arr Card').toBeDefined()
    const scene = focusedCanvasAt(store, last, { [repeated!.key]: { hidden: true } }, false)
    expect(scene.hidden).toEqual([{ key: repeated!.key, title: repeated!.title }])
  })

  it('a Card shown again from the menu goes back to its place: drawn when active, folded otherwise', () => {
    const before = focusedCanvasAt(store, last, {}, false)
    const active = focusAt(store, last, {}).active!
    const folded = before.folded!.cards[0].key
    for (const key of [active, folded]) {
      const hidden = focusedCanvasAt(store, last, { [key]: { hidden: true } }, false)
      expect(hidden.cards.map((card) => card.key)).not.toContain(key)
      const again = focusedCanvasAt(store, last, { [key]: { hidden: false } }, false)
      expect(again.cards.map((card) => card.key)).toEqual(before.cards.map((card) => card.key))
      expect(again.folded!.cards.map((card) => card.key)).toEqual(before.folded!.cards.map((card) => card.key))
    }
  })
})

describe('the active Card on top (ticket 87, D114)', () => {
  it.each(['user_merge_sort_pipeline', 'gallery_shortest_path_bfs', 'gallery_kth_largest', 'gallery_number_of_islands'])(
    '%s: at every Step the active Card is drawn first and the previous one second, folded or with every Card',
    (name) => {
      const trace = new TraceStore(loadFixture(name))
      const table = analysisOf(trace)
      const cardOf = (key: string | null) => {
        if (key === null) return null
        return table.structures.find((info) => info.key === key)?.overlayOn ?? key
      }
      let checked = 0
      for (let k = 0; k < trace.length; k++) {
        const { active, previous } = focusAt(trace, k, {})
        for (const open of [false, true]) {
          const keys = focusedCanvasAt(trace, k, {}, open).cards.map((card) => card.key)
          const expected = [cardOf(active), cardOf(previous)].filter((key, i, all): key is string => key !== null && all.indexOf(key) === i)
          expect(keys.slice(0, expected.length), `Step ${k}`).toEqual(expected)
          checked++
        }
      }
      expect(checked).toBeGreaterThan(0)
    },
  )

  it('a pinned Card that is neither active nor previous is drawn after them', () => {
    const shown = focusedCanvasAt(store, last, {}, false).cards.map((card) => card.key)
    const other = canvasAt(store, last, {}).cards.find((card) => !shown.includes(card.key))!
    const keys = focusedCanvasAt(store, last, { [other.key]: { pinned: true } }, false).cards.map((card) => card.key)
    expect(keys).toEqual([...shown, other.key])
  })
})
