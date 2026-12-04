// Programs reported by the user (ticket 70): their Cards are what a reader expects, not artefacts of the imports or of
// a returned wrapper.
import { describe, expect, it } from 'vitest'
import { loadFixture } from '../testing/fixtures'
import { TraceStore } from '../trace/traceStore'
import { analysisOf } from '../structures/analysis'
import { canvasAt } from '../structures/cards'

const NAME = 'user_typing_and_return'

function topViews(): Map<string, string> {
  const analysis = analysisOf(new TraceStore(loadFixture(NAME)))
  return new Map(analysis.structures.filter((s) => s.candidates.length > 0).map((s) => [s.key, s.candidates[0].view]))
}

describe('user program with typing imports and a returned wrapper (ticket 70)', () => {
  it('draws no Card for Dict, List, Optional or Tuple, at any Step', () => {
    const trace = loadFixture(NAME)
    const store = new TraceStore(trace)
    for (let k = 0; k < trace.steps.length; k += 7) {
      const titles = canvasAt(store, k, {}).cards.map((card) => card.title)
      for (const hint of ['Dict', 'List', 'Optional', 'Tuple']) expect(titles, `Step ${k}`).not.toContain(hint)
    }
  })

  it('draws stack as a stack and queue as a queue, though the function returns a dict wrapping stack', () => {
    const views = topViews()
    expect(views.get('simulate_stack_and_queue::stack')).toBe('stack')
    expect(views.get('simulate_stack_and_queue::queue')).toBe('queue')
  })

  it('draws the rest as before: arrays, the graph, the visited set, the parent map and the BFS frontier', () => {
    const views = topViews()
    expect(views.get('<module>::sample')).toBe('array')
    expect(views.get('bubble_sort_trace::nums')).toBe('array')
    expect(views.get('<module>::adj_graph')).toBe('graph')
    expect(views.get('bfs_shortest_path::visited')).toBe('set')
    expect(views.get('bfs_shortest_path::parent')).toBe('hashMap')
    expect(views.get('bfs_shortest_path::frontier')).toBe('queue')
  })
})
