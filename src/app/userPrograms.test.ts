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

// A general program written without the app in mind (ticket 71). In `schedule`, the three Task records are held by `tasks`
// and `heap` before any variable points at one: their Cards are titled where `tasks` holds them, and their Chips show the
// values that order the heap.
describe('user program with a heap of dataclass records (ticket 71)', () => {
  const trace = loadFixture('user_general_program')
  const store = new TraceStore(trace)
  const heapified = trace.steps.findIndex((_step, k) => {
    const frame = store.stackAt(k).at(-1)
    return frame?.func === 'schedule' && frame.line === 70
  })

  it('titles the Task Cards tasks[0], tasks[1] and tasks[2] while no variable points at them', () => {
    const titles = canvasAt(store, heapified, {}).cards.filter((card) => card.view === 'record').map((card) => card.title)
    expect(titles).toEqual(['tasks[0]', 'tasks[1]', 'tasks[2]'])
  })

  it('titles a Task Card task once the loop pops it', () => {
    const popped = trace.steps.findIndex((_step, k) => {
      const frame = store.stackAt(k).at(-1)
      return frame?.func === 'schedule' && frame.line === 73
    })
    expect(canvasAt(store, popped, {}).cards.map((card) => card.title)).toContain('task')
  })

  it("draws each Task in the heap as its class and values, Task(1, 'plan'), not <Task>", () => {
    const heapCard = canvasAt(store, heapified, {}).cards.find((card) => card.title === 'heap')!
    const text = JSON.stringify(heapCard.body)
    expect(text).toContain("Task(1, 'plan')")
    expect(text).toContain("Task(2, 'test')")
    expect(text).toContain("Task(3, 'write')")
    expect(text).not.toContain('<Task>')
  })

  it('draws no Card for the typing names, the dataclass helpers or the Task class', () => {
    for (let k = 0; k < trace.steps.length; k += 5) {
      const titles = canvasAt(store, k, {}).cards.map((card) => card.title)
      for (const name of ['Dict', 'List', 'Optional', 'Tuple', 'dataclass', 'field', 'Task']) expect(titles, `Step ${k}`).not.toContain(name)
    }
  })
})

// The Task records are held by the global `tasks` while `run` is the Selected Frame: no local holds them, so their Cards are
// titled where the global holds them, as Python resolves the name (ticket 71, D77).
describe('records held by a global container while another function runs (ticket 71)', () => {
  const trace = loadFixture('titles_held_global')
  const store = new TraceStore(trace)

  it('titles the Task Cards tasks[0] and tasks[1] inside run', () => {
    const inRun = trace.steps.findIndex((_step, k) => store.stackAt(k).at(-1)?.func === 'run')
    expect(inRun).toBeGreaterThan(0)
    const records = canvasAt(store, inRun, {}).cards.filter((card) => card.view === 'record').map((card) => card.title)
    expect(records).toEqual(['tasks[0]', 'tasks[1]'])
  })
})
