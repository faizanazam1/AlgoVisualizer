// The legend (ticket 62): the marks found over a whole golden Trace, and the Scene's legend.
import { describe, expect, it } from 'vitest'
import { fixtureNames, loadFixture, openTrace } from '../testing/fixtures'
import { TraceStore } from '../trace/traceStore'
import { canvasAt, type CardScene } from '../structures/cards'
import { LEGEND_MARKS, legendMarksOf, type LegendMark } from '../structures/legend'
import { selectScene } from './scene'
import { initialState } from './store'

function marksOf(name: string) {
  return legendMarksOf(new TraceStore(loadFixture(name)))
}

describe('legendMarksOf', () => {
  // The ticket expected a band in binary search and a queue in Number of Islands, but neither program has one: binary
  // search takes no slice, and Number of Islands keeps only a visited set. Those two marks are checked on the fixtures
  // that have them.
  it('finds read in binary search, and no band or write', () => {
    expect(marksOf('gallery_binary_search')).toEqual(['current', 'read'])
  })

  it('finds band in a slice', () => {
    expect(marksOf('labels_slice_band')).toContain('band')
  })

  it('finds write and sorted in insertion sort', () => {
    expect(marksOf('gallery_insertion_sort')).toEqual(expect.arrayContaining(['current', 'write', 'sorted']))
  })

  it('finds visited in Number of Islands, and no queue', () => {
    expect(marksOf('gallery_number_of_islands')).toEqual(['current', 'read', 'visited'])
  })

  it('finds queued and visited in a grid BFS', () => {
    expect(marksOf('grids_overlay_bfs')).toEqual(expect.arrayContaining(['visited', 'queued']))
  })

  // Ticket 64: the graph BFS's dist and queue mark its vertices, and no grid or array is needed for the marks.
  it('finds visited and queued in the BFS over a graph (ticket 64)', () => {
    // With ticket 65 the BFS also writes (graph is built) and reads (graph[node]).
    expect(marksOf('gallery_shortest_path_bfs')).toEqual(['current', 'read', 'write', 'visited', 'queued'])
  })

  it('finds only the current line where nothing is drawn with a mark', () => {
    expect(marksOf('gallery_reverse_linked_list')).toEqual(['current'])
  })

  it('lists the marks in legend order', () => {
    const marks = marksOf('grids_overlay_bfs')
    const order = ['current', 'read', 'write', 'band', 'sorted', 'visited', 'queued']
    expect([...marks]).toEqual([...marks].sort((a, b) => order.indexOf(a) - order.indexOf(b)))
  })
})

// The marks of a walk through every Step: what legendMarksOf finds by visiting only the Steps that can add one.
function fullWalk(store: TraceStore): LegendMark[] {
  const found = new Set<LegendMark>()
  const add = (mark: LegendMark, when: boolean) => when && found.add(mark)
  const collect = (body: CardScene['body']) => {
    if (body.kind === 'array' || body.kind === 'heap') {
      for (const row of body.rows) {
        add('read', row.reads.length > 0)
        add('write', row.writes.length > 0)
        add('band', row.bands.length > 0)
        add('sorted', row.sorted.length > 0)
      }
    }
    if (body.kind === 'grid') {
      add('read', body.reads.length > 0)
      add('write', body.writes.length > 0)
      for (const overlay of body.overlays) found.add(overlay.kind)
    }
    if (body.kind === 'graph') {
      add('read', body.vertices.some((vertex) => vertex.read))
      add('write', body.vertices.some((vertex) => vertex.written) || body.edges.some((edge) => edge.written))
      for (const vertex of body.vertices) {
        add('visited', vertex.visited)
        add('queued', vertex.queued)
      }
    }
  }
  for (let k = 0; k < store.length; k++) {
    add('current', !store.step(k).exception)
    for (const card of canvasAt(store, k, {}).cards) collect(card.body)
  }
  return LEGEND_MARKS.filter((mark) => found.has(mark))
}

describe('legendMarksOf skips only Steps that add no mark', () => {
  it.each(fixtureNames())('%s', (name) => {
    const store = new TraceStore(loadFixture(name))
    expect([...legendMarksOf(store)]).toEqual(fullWalk(store))
  })
})

describe('the Scene legend', () => {
  it('is empty before a run', () => {
    expect(selectScene(initialState('x = 1\n')).legend).toEqual([])
  })

  it('holds the Trace marks after a run, at every Step', () => {
    const state = openTrace(loadFixture('gallery_insertion_sort'))
    const scene = selectScene(state)
    expect(scene.legend).toContain('sorted')
    expect(selectScene({ ...state, step: state.trace!.length - 1 }).legend).toEqual(scene.legend)
  })
})
