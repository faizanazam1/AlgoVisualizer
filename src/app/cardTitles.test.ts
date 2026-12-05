// Card titles (tickets 81 and 82; D108, D109), on the user's merge sort pipeline (fixtures/programs/user_merge_sort_pipeline.py).
import { describe, expect, it } from 'vitest'
import { loadFixture } from '../testing/fixtures'
import { TraceStore } from '../trace/traceStore'
import { analysisOf } from '../structures/analysis'
import { canvasAt } from '../structures/cards'
import { focusedCanvasAt } from '../structures/focus'

const store = new TraceStore(loadFixture('user_merge_sort_pipeline'))

// The key of the Structure a Frame's local refers to.
function keyOf(k: number, frameIndex: number, name: string): string | null {
  const value = store.stackAt(k)[frameIndex]?.locals[name]
  if (value?.k !== 'ref') return null
  const analysis = analysisOf(store)
  const index = analysis.structureOf.get(value.id)
  return analysis.structures.find((info) => info.index === index)?.key ?? null
}

describe('a Card held only by a global variable is titled by it (ticket 81, D108)', () => {
  it('titles the list `original` while merge_sort runs, not `result` from to_list', () => {
    let checked = 0
    for (let k = 0; k < store.length; k++) {
      const stack = store.stackAt(k)
      if (stack.at(-1)!.func !== 'merge_sort') continue
      const key = keyOf(k, 0, 'original')
      if (key === null) continue
      const card = canvasAt(store, k, {}).cards.find((c) => c.key === key)!
      // The outermost merge_sort call names it `arr` when it is the Selected Frame; deeper calls do not name it at all.
      if (stack.length === 2) continue
      expect(card.title.replace(/ \(\d+\)$/, ''), `Step ${k}`).toBe('original')
      checked++
    }
    expect(checked).toBeGreaterThan(50)
  })
})

describe('repeated titles are numbered by creation order (ticket 82, D109)', () => {
  // The titles of every Card at Step k, shown and folded, in order of creation.
  function titlesAt(k: number): string[] {
    const canvas = focusedCanvasAt(store, k, {}, false)
    const all = [...canvas.cards.map((c) => c.key), ...(canvas.folded?.cards.map((c) => c.key) ?? [])]
    const titleOf = new Map([...canvas.cards.map((c) => [c.key, c.title] as const), ...(canvas.folded?.cards.map((c) => [c.key, c.title] as const) ?? [])])
    const order = new Map(analysisOf(store).structures.map((info) => [info.key, [info.appearsAt, info.index]]))
    all.sort((a, b) => order.get(a)![0] - order.get(b)![0] || order.get(a)![1] - order.get(b)![1])
    return all.map((key) => titleOf.get(key)!)
  }

  it('makes every title unique deep in merge_sort, numbering the arr ones 1, 2, 3… in order of creation', () => {
    const deep = [...Array(store.length).keys()].find((k) => store.stackAt(k).length === 5)!
    const titles = titlesAt(deep)
    expect(new Set(titles).size).toBe(titles.length)
    const arrs = titles.filter((title) => title.startsWith('arr'))
    expect(arrs.length).toBeGreaterThan(1)
    expect(arrs).toEqual(arrs.map((_, i) => `arr (${i + 1})`))
  })

  it('leaves a title that is unique at its Step without a count', () => {
    const titles = titlesAt(20)
    expect(titles).toContain('data')
    expect(titles.every((title) => !/\(\d+\)$/.test(title))).toBe(true)
  })
})
