// Pure rules of ticket 11 read from golden Trace fixtures: grouping over the whole Trace, the Candidate ranking,
// and the layout numbers (DESIGN.md sections 5, 6 and 10).
import { describe, expect, it } from 'vitest'
import { loadFixture } from '../testing/fixtures'
import { groupHeap } from './grouping'
import { DETECTORS, rankCandidates, type ViewId } from './detect'
import { viewNamed } from './magic'
import { arraySize, clampContent, gridSize, orderCards, rawLineCount, rawSize, CARD_MAX_HEIGHT, CARD_MAX_WIDTH } from './layout'

function groupOf(name: string, id: number): number[] | undefined {
  const { structureOf, members } = groupHeap(loadFixture(name).steps)
  const index = structureOf.get(id)
  return index === undefined ? undefined : [...members[index]]
}

describe('grouping over the whole Trace (ADR-0001)', () => {
  it('an instance and the instances it links to form one group, whatever the Step', () => {
    expect(groupOf('structures_merge', 1)).toEqual([1, 2, 3, 4])
    expect(groupOf('structures_merge', 4)).toEqual([1, 2, 3, 4])
  })

  it('a container of containers is one group, and a free-standing list of nodes is not', () => {
    expect(groupOf('structures_nested', 1)).toEqual([1, 2, 3])
    expect(groupOf('structures_nodes_in_list', 3)).toEqual([3])
    expect(groupOf('structures_nodes_in_list', 1)).toEqual([1, 2])
  })

  it('a container owned by an instance joins the instance group', () => {
    expect(groupOf('structures_children', 2)).toEqual([1, 2, 3, 4, 5, 6])
    expect(groupOf('structures_attr_list', 2)).toEqual([1, 2])
  })

  // Ticket 70: build() returns {"stack": stack} straight to print, so the dict (2) is only a return value and links
  // nothing; keep() returns {"items": items} to `res`, so that dict (4) holds items (3) as one group, as before (D28).
  it('a dict that only a return value refers to links nothing; one the caller binds still holds what it refers to', () => {
    expect(groupOf('structures_return_wrapper', 1)).toEqual([1])
    expect(groupOf('structures_return_wrapper', 2)).toEqual([2])
    expect(groupOf('structures_return_wrapper', 3)).toEqual([3, 4])
  })
})

describe('Candidates (D34)', () => {
  const none = { ops: new Set<string>(), names: new Set<string>(), deque: false, nodes: false, twoD: false, dict: false, tuples: false, rowsMax: 0 }
  // The shape results, one per detector in DETECTORS order, for the Views named. The array of a dict (ticket 21, D59) is
  // a second array detector with a fallback tier; the views named here mean the list array.
  const fits = (...views: ViewId[]) => DETECTORS.map((d) => views.includes(d.view) && !(d.view === 'array' && d.tierOf(none) === 'fallback'))

  it('ranks by tier, then by detector order, and drops the ones that failed', () => {
    // The heap (ticket 19) sits after the queue, and the grid (tickets 21 and 22) after the trie; the array of an int-keyed
    // dict is the second array detector, behind the hash map. The graph (ticket 52) sits between the trie and the grid.
    expect(DETECTORS.map((d) => d.view)).toEqual([
      'stack', 'queue', 'heap', 'array', 'hashMap', 'set', 'linked', 'binary', 'nary', 'trie', 'graph', 'grid', 'array', 'record', 'raw',
    ])
    expect(rankCandidates(fits('array', 'raw'), none, [])).toEqual([
      { view: 'array', tier: 'default' },
      { view: 'raw', tier: 'fallback' },
    ])
    expect(rankCandidates(fits('raw'), none, [])).toEqual([{ view: 'raw', tier: 'fallback' }])
    expect(rankCandidates(fits('array', 'raw'), none, ['raw'])[0]).toEqual({ view: 'raw', tier: 'magic' })
    // A linked list is a runtime shape: it needs only its shape, and it ranks above the default array.
    expect(rankCandidates(fits('array', 'linked', 'raw'), none, [])).toEqual([
      { view: 'linked', tier: 'runtime' },
      { view: 'array', tier: 'default' },
      { view: 'raw', tier: 'fallback' },
    ])
    expect(rankCandidates(fits('array', 'linked', 'raw'), none, ['array'])[0]).toEqual({ view: 'array', tier: 'magic' })
  })

  it('a Candidate needs its evidence as well as its shape, and a magic comment needs only its shape', () => {
    const stackUsage = { ...none, ops: new Set(['append', 'pop']) }
    expect(rankCandidates(fits('stack', 'array'), stackUsage, [])[0]).toEqual({ view: 'stack', tier: 'static' })
    expect(rankCandidates(fits('array'), stackUsage, [])).toEqual([{ view: 'array', tier: 'default' }])
    expect(rankCandidates(fits('array', 'stack'), none, ['stack'])[0]).toEqual({ view: 'stack', tier: 'magic' })
  })

  it('reads the view words of a magic comment and ignores words this app does not know', () => {
    expect(viewNamed('array')).toBe('array')
    expect(viewNamed('  Raw   Value ')).toBe('raw')
    expect(viewNamed('hash   map')).toBe('hashMap')
    expect(viewNamed('stack')).toBe('stack')
    expect(viewNamed('linked list')).toBe('linked')
    expect(viewNamed('grid')).toBe('grid')
    // `graph` is a View word since ticket 52, so an unknown word is used here.
    expect(viewNamed('graph')).toBe('graph')
    expect(viewNamed('hexagon')).toBeNull()
  })
})

describe('layout (DESIGN.md section 10)', () => {
  it('an array is 56 px a cell, wrapping after 14 cells, and an empty list is one cell', () => {
    // A cell is 64 px tall with its Index Label line (layout.ts).
    expect(arraySize([3])).toEqual({ width: 168, height: 64 })
    expect(arraySize([30])).toEqual({ width: 784, height: 192 })
    expect(arraySize([0])).toEqual({ width: 56, height: 64 })
    expect(arraySize([])).toEqual({ width: 0, height: 0 })
  })

  it('an array that can draw an Index Label past its end reserves a 20 px line under each row (ticket 53, D75)', () => {
    expect(arraySize([3], true)).toEqual({ width: 168, height: 64 + 20 })
    expect(arraySize([3, 3], true)).toEqual({ width: 168, height: 2 * (64 + 20) + 8 })
  })

  it('an array reserves room under each cell for the most Index Label tags one cell can stack (ticket 60, D83)', () => {
    // One tag fits the 16 px Label line; three tags are 3 × 16 px with two 2 px gaps.
    expect(arraySize([3], false, 1)).toEqual({ width: 168, height: 64 })
    expect(arraySize([3], false, 3)).toEqual({ width: 168, height: 40 + 52 + 8 })
    expect(arraySize([30], true, 2)).toEqual({ width: 784, height: 3 * (40 + 34 + 8) + 20 })
  })

  it('a grid reserves a row and a column past its end when it can draw an Index Label on the end (ticket 53, D75)', () => {
    expect(gridSize(2, 3)).toEqual({ width: 32 + 3 * 48 - 8, height: 16 + 2 * 48 - 8 })
    expect(gridSize(2 + 1, 3 + 1)).toEqual({ width: 32 + 4 * 48 - 8, height: 16 + 3 * 48 - 8 })
  })

  it('a raw block is its lines, with the attribute lines of an instance counted', () => {
    expect(rawLineCount({ t: 'list', items: [] })).toBe(1)
    expect(rawLineCount({ t: 'instance', cls: 'Node', attrs: { val: { k: 'prim', v: 1 }, next: { k: 'prim', v: null } } })).toBe(3)
    expect(rawSize([3, 1])).toEqual({ width: 360, height: 4 * 20 + 8 })
  })

  it('a Card content is clamped to the maximum, and Cards flow pinned first, then by first appearance', () => {
    expect(clampContent({ width: 1000, height: 1000 })).toEqual({ width: CARD_MAX_WIDTH, height: CARD_MAX_HEIGHT })
    expect(clampContent({ width: 10, height: 20 })).toEqual({ width: 10, height: 20 })
    const ordered = orderCards([
      { pinned: false, appearsAt: 1, index: 0, name: 'a' },
      { pinned: true, appearsAt: 9, index: 2, name: 'b' },
      { pinned: false, appearsAt: 4, index: 1, name: 'c' },
    ]).map((c) => c.name)
    expect(ordered).toEqual(['b', 'a', 'c'])
  })
})
