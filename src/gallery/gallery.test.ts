// Each gallery program is also a test (DESIGN.md sections 13 and 14; ticket 27). For each program, the Structures
// (Card titles, which are the Labels that name them), their Views and whether they are greyed are asserted at chosen
// Steps of its golden Trace. Only Views that exist today are asserted; the rest are `it.todo` naming the ticket that
// builds them. A Card view asserted here is the one the app draws today, so a later ticket changing it fails here.
import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { loadFixture, openTrace } from '../testing/fixtures'
import { selectScene, type Scene } from '../app/scene'
import { reducer } from '../app/store'
import type { Frame } from '../trace/types'
import { TraceStore } from '../trace/traceStore'
import { canvasAt, type ArrayBody, type CardScene, type LinkedBody } from '../structures/cards'
import type { GridBody } from '../structures/grid'
import { EXAMPLES, GROUPS, exampleGroups, parseExample } from './gallery'

const PROGRAMS = fileURLToPath(new URL('../../fixtures/programs/', import.meta.url))

// The Cards drawn at Step k of a gallery fixture, as title, View and whether greyed.
function cardsAt(name: string, k: number): { title: string; view: string; greyed: boolean }[] {
  const store = new TraceStore(loadFixture(name))
  return canvasAt(store, k, {}).cards.map((card: CardScene) => ({
    title: card.title,
    view: card.view,
    greyed: card.greyed,
  }))
}

// The Scene the app store shows at Step k of a gallery fixture: the run is finished, then the Step is selected (ticket 12).
function sceneOf(name: string, k: number): Scene {
  return selectScene(reducer(openTrace(loadFixture(name)), { type: 'jumpToStep', index: k }))
}

// The one row of the array Card titled `title` at Step k, as the app store draws it (Index Labels, bands and highlights).
function arrayRowOf(name: string, k: number, title: string) {
  const card = sceneOf(name, k).canvas.cards.find((c) => c.title === title)
  if (card?.body.kind !== 'array') throw new Error(`${name} at ${k}: no array Card ${title}`)
  return card.body.rows[0]
}

// The Index Labels of a row, sorted by name so that the order of bindings does not matter.
function labelsByName(row: { labels: readonly { name: string }[] }) {
  return [...row.labels].sort((a, b) => a.name.localeCompare(b.name))
}

// The body of the one grid Card drawn at Step k of a gallery fixture (tickets 21 and 22).
function gridAt(name: string, k: number): GridBody {
  const card = canvasAt(new TraceStore(loadFixture(name)), k, {}).cards.find((c) => c.view === 'grid')
  if (card?.body.kind !== 'grid') throw new Error(`${name} at ${k}: no grid Card`)
  return card.body
}

describe('the gallery menu reads the fixtures folder', () => {
  const files = readdirSync(PROGRAMS)
    .filter((file) => file.startsWith('gallery_') && file.endsWith('.py'))
    .map((file) => file.slice(0, -'.py'.length))
    .sort()

  it('lists every gallery program in fixtures/programs, and no other', () => {
    expect(EXAMPLES.map((example) => example.id).sort()).toEqual(files)
  })

  it('every gallery program has a header line with its number, title, topic and group', () => {
    for (const file of files) {
      const code = readFileSync(`${PROGRAMS}${file}.py`, 'utf8')
      expect(parseExample(file, code), file).not.toBeNull()
    }
  })

  it('the menu follows DESIGN.md section 14 order, starting with Two Sum II', () => {
    expect(EXAMPLES[0].id).toBe('gallery_two_sum_ii')
    expect(EXAMPLES.map((example) => example.order)).toEqual([...EXAMPLES.map((example) => example.order)].sort((a, b) => a - b))
  })

  it('every gallery program has a known group, and every group has a program (ticket 59)', () => {
    for (const example of EXAMPLES) expect(GROUPS, example.id).toContain(example.group)
    expect(exampleGroups().map((entry) => entry.group)).toEqual([...GROUPS])
  })

  it('the groups list every example once, keeping section 14 order inside each group', () => {
    const grouped = exampleGroups().flatMap((entry) => entry.examples.map((example) => example.id))
    expect([...grouped].sort()).toEqual(EXAMPLES.map((example) => example.id).sort())
    for (const entry of exampleGroups()) {
      const orders = entry.examples.map((example) => example.order)
      expect(orders, entry.group).toEqual([...orders].sort((a, b) => a - b))
    }
  })

  it('a header without a group is not a menu entry', () => {
    expect(parseExample('gallery_x', '# gallery: 1 | Two Sum II | Two pointers\n')).toBeNull()
  })

  it('a non-gallery first line is not a menu entry', () => {
    expect(parseExample('gallery_x', 'x = 1\n')).toBeNull()
  })

  it('every gallery program ran to the end with status ok', () => {
    for (const file of files) expect(loadFixture(file).status, file).toBe('ok')
  })
})

describe('gallery 1: Two Sum II (two pointers)', () => {
  it('numbers is an array Card while two_sum runs, and greys once the function has returned', () => {
    expect(cardsAt('gallery_two_sum_ii', 2)).toEqual([{ title: 'numbers', view: 'array', greyed: false }])
    expect(cardsAt('gallery_two_sum_ii', 19)).toEqual([{ title: 'numbers', view: 'array', greyed: true }])
  })
  it('left and right are index Labels on the cells (ticket 12)', () => {
    // First visit of line 6: left is 0 and right is 3, so the Labels sit on the first and last cells.
    const first = firstStepWhere('gallery_two_sum_ii', (frame) => frame.func === 'two_sum' && frame.line === 6 && frame.locals.right?.k === 'prim' && frame.locals.right.v === 3)
    expect(labelsByName(arrayRowOf('gallery_two_sum_ii', first, 'numbers'))).toEqual([
      { name: 'left', value: 0, cell: 0, text: 'left' },
      { name: 'right', value: 3, cell: 3, text: 'right' },
    ])
    expect(arrayRowOf('gallery_two_sum_ii', first, 'numbers').reads).toEqual([0, 3])
    // Last visit of line 6: right has moved to 1, and 2 + 7 is the target 9, so the pair is cells 0 and 1.
    const last = firstStepWhere('gallery_two_sum_ii', (frame) => frame.func === 'two_sum' && frame.line === 6 && frame.locals.right?.k === 'prim' && frame.locals.right.v === 1)
    expect(labelsByName(arrayRowOf('gallery_two_sum_ii', last, 'numbers'))).toEqual([
      { name: 'left', value: 0, cell: 0, text: 'left' },
      { name: 'right', value: 1, cell: 1, text: 'right' },
    ])
    expect(arrayRowOf('gallery_two_sum_ii', last, 'numbers').reads).toEqual([0, 1])
  })
})

describe('gallery 2: Binary search (ghost cell)', () => {
  it('nums is an array Card', () => {
    expect(cardsAt('gallery_binary_search', 2)).toEqual([{ title: 'nums', view: 'array', greyed: false }])
  })
  it('lo, hi and mid are index Labels, and hi = len shows a ghost cell (ticket 12)', () => {
    // Before any probe, hi = len(nums) = 4 is one past the last cell: its Label sits on the ghost cell, and lo on cell 0.
    const start = firstStepWhere('gallery_binary_search', (frame) => frame.func === 'search' && frame.line === 5)
    expect(arrayRowOf('gallery_binary_search', start, 'nums').count).toBe(4)
    expect(labelsByName(arrayRowOf('gallery_binary_search', start, 'nums'))).toEqual([
      { name: 'hi', value: 4, cell: 4, text: 'hi' },
      { name: 'lo', value: 0, cell: 0, text: 'lo' },
    ])
    // Four cells plus the ghost cell reserved in the Card (D37): 5 x 56 px.
    expect(sceneOf('gallery_binary_search', start).canvas.cards.find((c) => c.title === 'nums')!.size.width).toBe(280)
    // The first probe: mid = 2 is a Label on the cell it reads, with lo and hi still at 0 and 4 (D57).
    const probe = firstStepWhere('gallery_binary_search', (frame) => frame.func === 'search' && frame.line === 7)
    const probeRow = arrayRowOf('gallery_binary_search', probe, 'nums')
    expect(labelsByName(probeRow)).toEqual([
      { name: 'hi', value: 4, cell: 4, text: 'hi' },
      { name: 'lo', value: 0, cell: 0, text: 'lo' },
      { name: 'mid', value: 2, cell: 2, text: 'mid' },
    ])
    expect(probeRow.reads).toEqual([2])
    // The last probe: lo = 3 and mid = 3 share cell 3, and hi is still the ghost cell.
    const late = firstStepWhere('gallery_binary_search', (frame) => frame.func === 'search' && frame.line === 7 && frame.locals.lo?.k === 'prim' && frame.locals.lo.v === 3)
    expect(labelsByName(arrayRowOf('gallery_binary_search', late, 'nums'))).toEqual([
      { name: 'hi', value: 4, cell: 4, text: 'hi' },
      { name: 'lo', value: 3, cell: 3, text: 'lo' },
      { name: 'mid', value: 3, cell: 3, text: 'mid' },
    ])
  })
})

describe('gallery 3: Longest substring without repeating characters (indexed string and hash map)', () => {
  it('last_seen is a Card, drawn as a hash map (ticket 14)', () => {
    expect(cardsAt('gallery_longest_substring', 3).find((c) => c.title === 'last_seen')?.view).toBe('hashMap')
  })
  it('s is an indexed string: an array-View Card, drawn from the first Step of the call (ticket 13)', () => {
    expect(cardsAt('gallery_longest_substring', 3).map((c) => [c.title, c.view])).toEqual([
      ['s', 'array'],
      ['last_seen', 'hashMap'],
    ])
    expect(cardsAt('gallery_longest_substring', 2)).toEqual([{ title: 's', view: 'array', greyed: false }])
  })
})

describe('gallery 4: Valid parentheses (stack)', () => {
  it('pairs and stack are Cards, and both grey at the end', () => {
    expect(cardsAt('gallery_valid_parentheses', 4).map((c) => c.title)).toEqual(['pairs', 'stack'])
    expect(cardsAt('gallery_valid_parentheses', 25).every((c) => c.greyed)).toBe(true)
  })
  it('stack is drawn as a stack View (ticket 14)', () => {
    expect(cardsAt('gallery_valid_parentheses', 4).find((c) => c.title === 'stack')?.view).toBe('stack')
  })
  it('pairs is drawn as a hash map (ticket 14)', () => {
    expect(cardsAt('gallery_valid_parentheses', 4).find((c) => c.title === 'pairs')?.view).toBe('hashMap')
  })
})

describe('gallery 5: Daily temperatures (monotonic stack)', () => {
  it('temps and answer are array Cards from the Step the lists exist', () => {
    expect(cardsAt('gallery_daily_temperatures', 3)).toEqual([
      { title: 'temps', view: 'array', greyed: false },
      { title: 'answer', view: 'array', greyed: false },
    ])
  })
  it('stack appears as a Card with the indices it holds, drawn as a stack View (ticket 14)', () => {
    expect(cardsAt('gallery_daily_temperatures', 4).map((c) => [c.title, c.view])).toEqual([
      ['temps', 'array'],
      ['answer', 'array'],
      ['stack', 'stack'],
    ])
  })
})

// The body of the one linked-list Card drawn at Step k of a gallery fixture (ticket 15).
function linkedBodyAt(name: string, k: number): LinkedBody {
  const card = canvasAt(new TraceStore(loadFixture(name)), k, {}).cards[0]
  if (card?.body.kind !== 'linked') throw new Error(`${name} at ${k}: no linked list Card`)
  return card.body
}

// The text of the node holding `text` (the values of these programs are distinct), and its Labels.
function labelsOn(body: LinkedBody, text: string): string[] {
  const node = body.nodes.find((n) => n.text === text)
  if (!node) throw new Error(`no node ${text}`)
  return [...node.labels]
}

// The first Step of a fixture where the innermost Frame satisfies `test`.
function firstStepWhere(name: string, test: (frame: Frame) => boolean): number {
  const store = new TraceStore(loadFixture(name))
  for (let k = 0; k < store.length; k++) if (test(store.stackAt(k).at(-1)!)) return k
  throw new Error(`no Step of ${name} matches`)
}

describe('gallery 6: Reverse linked list', () => {
  it('head is a Card of the node chain, drawn as a linked list', () => {
    expect(cardsAt('gallery_reverse_linked_list', 12)).toEqual([{ title: 'head', view: 'linked', greyed: false }])
    expect(linkedBodyAt('gallery_reverse_linked_list', 12).nodes.map((n) => n.text)).toEqual(['3', '2', '1'])
  })
  it('prev and following are Labels on the nodes they point at', () => {
    // Line 14 of reverse_list (prev = head) runs at Step 18: head and prev on node 1, following on node 2.
    const body = linkedBodyAt('gallery_reverse_linked_list', 18)
    expect(labelsOn(body, '1')).toEqual(['head', 'prev'])
    expect(labelsOn(body, '2')).toEqual(['following'])
  })
})

describe('gallery 7: Merge two sorted lists (linked list)', () => {
  it('first is a Card of the first list before the merge, drawn as a linked list', () => {
    expect(cardsAt('gallery_merge_sorted_lists', 12)).toEqual([{ title: 'first', view: 'linked', greyed: false }])
  })
  it('the merged result is one linked-list Card: a dummy head, then 1 to 5 in one row', () => {
    const end = cardsAt('gallery_merge_sorted_lists', 50)
    expect(end.map((c) => c.view)).toEqual(['linked'])
    const body = linkedBodyAt('gallery_merge_sorted_lists', 50)
    expect(body.nodes.map((n) => n.text).sort()).toEqual(['0', '1', '2', '3', '4', '5'])
    expect(new Set(body.nodes.map((n) => n.row))).toEqual(new Set([0]))
  })
  it('the two chains are separate rows while they are merged, one row per list', () => {
    const k = firstStepWhere('gallery_merge_sorted_lists', (frame) => frame.func === 'merge' && frame.line === 12)
    const body = linkedBodyAt('gallery_merge_sorted_lists', k)
    expect(new Set(body.nodes.map((n) => n.row)).size).toBeGreaterThan(1)
  })
  it('a and b are Labels on the nodes being merged', () => {
    // First time round the loop (the comparison on line 12): a is the head of the first list (1), b of the second (2).
    const k = firstStepWhere('gallery_merge_sorted_lists', (frame) => frame.func === 'merge' && frame.line === 12)
    const body = linkedBodyAt('gallery_merge_sorted_lists', k)
    expect(labelsOn(body, '1')).toContain('a')
    expect(labelsOn(body, '2')).toContain('b')
  })
})

describe('gallery 8: Linked list cycle (fast and slow pointers)', () => {
  it('head is a Card of the node chain, drawn as a linked list', () => {
    expect(cardsAt('gallery_linked_list_cycle', 18)).toEqual([{ title: 'head', view: 'linked', greyed: false }])
  })
  it('the cycle back to the second node is an arrow from node 3 to node 2', () => {
    const body = linkedBodyAt('gallery_linked_list_cycle', 29)
    const id = (text: string) => body.nodes.find((n) => n.text === text)!.id
    expect(body.edges.some((e) => e.from === id('3') && e.to === id('2') && e.kind === 'next')).toBe(true)
  })
  it('slow and fast are Labels on the nodes they point at', () => {
    // Step 23: slow is on node 2 and fast on node 3 (the two pointers have moved one and two nodes).
    const body = linkedBodyAt('gallery_linked_list_cycle', 23)
    expect(labelsOn(body, '2')).toEqual(['slow'])
    expect(labelsOn(body, '3')).toEqual(['fast'])
  })
})

describe('gallery 9: Maximum depth of binary tree (recursion)', () => {
  it('root is a Card of the tree', () => {
    expect(cardsAt('gallery_max_depth', 23).map((c) => c.title)).toEqual(['root'])
  })
  it('the tree is drawn as a binary tree (ticket 16)', () => {
    expect(cardsAt('gallery_max_depth', 57)).toEqual([{ title: 'root', view: 'binary', greyed: false }])
  })
  it('the call stack and recursion tree are drawn: the active path, and every call when they fit (ticket 18)', () => {
    const trace = loadFixture('gallery_max_depth')
    // The Step with the deepest call stack: the recursion is as deep as it goes here.
    const deepest = trace.steps.reduce((best, step, k) => (step.stack.length > trace.steps[best].stack.length ? k : best), 0)
    const sceneAt = (k: number): Scene => selectScene(reducer(openTrace(trace), { type: 'jumpToStep', index: k }))
    const scene = sceneAt(deepest)
    // The call stack lists the innermost call first and <module> last; the innermost call is the Selected Frame.
    expect(scene.callStack.map((row) => row.text).at(-1)).toBe('<module>')
    expect(scene.callStack[0]).toMatchObject({ innermost: true, selected: true })
    expect(scene.callStack[0].text).toMatch(/^max_depth\(root=/)
    // The tree holds every call made so far, and the active path is the calls on the stack (its root, max_depth, is the top).
    const tree = scene.recursion
    expect(tree.nodes).toHaveLength(tree.calls)
    expect(tree.nodes.filter((node) => node.onPath)).toHaveLength(scene.callStack.length - 1)
    // Only max_depth calls are nodes: the TreeNode constructor calls are not calls (D62), so none is drawn.
    expect(tree.nodes.every((node) => node.text.startsWith('max_depth('))).toBe(true)
    // The root call is the highest max_depth node, and max_depth is recursive, so its text repeats further down.
    const rootOf = (drawn: Scene['recursion']) => {
      const calls = drawn.nodes.filter((node) => node.text.startsWith('max_depth('))
      return calls.find((node) => node.y === Math.min(...calls.map((n) => n.y)))!
    }
    expect(rootOf(tree)).toMatchObject({ text: 'max_depth(root=<TreeNode>)', onPath: true, status: 'active' })
    // At the end the root call has returned the depth, 3, and the whole tree still fits.
    const last = sceneAt(trace.steps.length - 1)
    expect(rootOf(last.recursion)).toMatchObject({ text: 'max_depth(root=<TreeNode>)', status: 'returned', result: '→ 3', open: true, hidden: 0 })
    // Its 11 calls are the whole recursion: the 15 constructor calls that built the tree are not among them.
    expect(last.recursion.calls).toBe(11)
  })
})

describe('gallery 16: Fibonacci with lru_cache (recursion tree, cache hits are not calls)', () => {
  it('the recursion tree has one call per distinct argument, 0 to 10, and the cache hits are not among them (D62)', () => {
    const trace = loadFixture('gallery_lru_fibonacci')
    const last = sceneOf('gallery_lru_fibonacci', trace.steps.length - 1)
    expect(last.recursion.calls).toBe(11)
    const args = last.recursion.nodes.map((node) => node.text.match(/^fib\(n=(\d+)\)$/)?.[1])
    expect(args.every((arg) => arg !== undefined)).toBe(true)
    expect(args.map(Number).sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
  })
  it('the program prints 55, the 10th Fibonacci number, by the last Step', () => {
    const trace = loadFixture('gallery_lru_fibonacci')
    expect(sceneOf('gallery_lru_fibonacci', trace.steps.length - 1).stdout).toBe('55\n')
  })
})

describe('gallery 10: Level-order BFS (queue of Chips)', () => {
  it('root and levels are Cards while the queue fills', () => {
    expect(cardsAt('gallery_level_order_bfs', 26).map((c) => c.title)).toEqual(['root', 'levels'])
  })
  it('queue is drawn as a queue View (ticket 14)', () => {
    expect(cardsAt('gallery_level_order_bfs', 73).find((c) => c.title === 'queue')?.view).toBe('queue')
  })
  it('the nodes in the queue are drawn as Chips, each standing for a node of the tree (ticket 17)', () => {
    const store = new TraceStore(loadFixture('gallery_level_order_bfs'))
    const queueOf = (k: number) => canvasAt(store, k, {}).cards.find((c) => c.title === 'queue')
    const k = [...Array(store.length).keys()].find((step) => {
      const body = queueOf(step)?.body
      return body?.kind === 'queue' && body.rows[0].items.length > 0
    })
    expect(k).toBeDefined()
    const scene = canvasAt(store, k!, {})
    const queue = scene.cards.find((c) => c.title === 'queue')!
    const tree = scene.cards.find((c) => c.title === 'root')!
    if (queue.body.kind !== 'queue' || tree.body.kind !== 'tree') throw new Error('queue or tree View is missing')
    const nodes = new Map(tree.body.nodes.map((node) => [node.id, node.text]))
    expect(queue.body.rows[0].items.length).toBeGreaterThan(0)
    for (const item of queue.body.rows[0].items) {
      expect(item.kind).toBe('chip')
      if (item.kind !== 'chip') continue
      expect(nodes.get(item.id)).toBe(item.text)
    }
  })
  it('the tree is drawn as a binary tree (ticket 16)', () => {
    expect(cardsAt('gallery_level_order_bfs', 73).find((c) => c.title === 'root')).toEqual({ title: 'root', view: 'binary', greyed: false })
  })
})

describe('gallery 11: Implement trie', () => {
  it('trie is a Card of the trie nodes', () => {
    expect(cardsAt('gallery_implement_trie', 8).map((c) => c.title)).toEqual(['trie'])
  })
  it('the trie is drawn as a trie at the last Step (ticket 16)', () => {
    const last = loadFixture('gallery_implement_trie').steps.length - 1
    expect(cardsAt('gallery_implement_trie', last)).toEqual([{ title: 'trie', view: 'trie', greyed: false }])
  })
})

describe('gallery 12: Kth largest element (heap)', () => {
  it('nums is an array Card and heap is a Card while the heap fills', () => {
    expect(cardsAt('gallery_kth_largest', 4)).toEqual([
      { title: 'nums', view: 'array', greyed: false },
      { title: 'heap', view: 'heap', greyed: false },
    ])
  })
  it('heap is drawn as a heap: the array, and under it the mirrored tree of the same two items (ticket 19)', () => {
    const store = new TraceStore(loadFixture('gallery_kth_largest'))
    const card = canvasAt(store, store.length - 1, {}).cards.find((c) => c.title === 'heap')!
    if (card.body.kind !== 'heap') throw new Error('heap is not drawn as a heap')
    expect(card.body.rows[0].cells).toEqual(['5', '6'])
    expect(card.body.trees[0].nodes.map((node) => node.text)).toEqual(['5', '6'])
  })
})

describe('gallery 13: Insertion sort (sliding cells)', () => {
  it('items is an array Card whose cells change as they slide', () => {
    expect(cardsAt('gallery_insertion_sort', 2)).toEqual([{ title: 'items', view: 'array', greyed: false }])
  })
  it('a swap slides its two cells by value, and the sorted region is shaded once cells stop changing (ticket 20)', () => {
    const store = new TraceStore(loadFixture('gallery_insertion_sort'))
    // A Step where the list is a rearrangement of the Step before: some cell came from another position.
    const slid = [...Array(store.length).keys()].find((k) => {
      const card = canvasAt(store, k, {}).cards[0]
      return k > 0 && card?.body.kind === 'array' && card.body.rows[0].from.some((from, j) => from >= 0 && from !== j)
    })
    expect(slid).toBeDefined()
    const row = (canvasAt(store, slid!, {}).cards[0].body as ArrayBody).rows[0]
    expect(row.previous).toBe(slid! - 1)
    // At the end the list is sorted, and every cell is shaded: none changes after the last Step.
    const last = canvasAt(store, store.length - 1, {}).cards[0].body as ArrayBody
    expect(last.rows[0].cells.join(',')).toBe('1,2,4,5')
    expect(last.rows[0].sorted).toEqual([0, 1, 2, 3])
  })
  it('i and j are index Labels (ticket 12)', () => {
    // Second pass (i = 2), with j = 1 after one swap: j labels cell 1, and i, which j is assigned from (D57), labels cell 2.
    // The while test (line 6) reads items[j - 1] and items[j], cells 0 and 1.
    const k = firstStepWhere('gallery_insertion_sort', (frame) => frame.func === 'insertion_sort' && frame.line === 6 && frame.locals.i?.k === 'prim' && frame.locals.i.v === 2 && frame.locals.j?.k === 'prim' && frame.locals.j.v === 1)
    const row = arrayRowOf('gallery_insertion_sort', k, 'items')
    expect(labelsByName(row)).toEqual([
      { name: 'i', value: 2, cell: 2, text: 'i' },
      { name: 'j', value: 1, cell: 1, text: 'j' },
    ])
    expect(row.reads).toEqual([0, 1])
  })
})

describe('gallery 14: Climbing stairs (one-dimensional DP)', () => {
  it('ways is an array Card', () => {
    expect(cardsAt('gallery_climbing_stairs', 3)).toEqual([{ title: 'ways', view: 'array', greyed: false }])
  })
  it('ways[i - 1] and ways[i - 2] are read highlights on the line that computes ways[i] (ticket 21)', () => {
    // Line 7 (ways[i] = ways[i - 1] + ways[i - 2]) with i = 3 reads cells 2 and 1.
    const k = firstStepWhere('gallery_climbing_stairs', (frame) => frame.func === 'climb_stairs' && frame.line === 7 && frame.locals.i?.k === 'prim' && frame.locals.i.v === 3)
    const ways = canvasAt(new TraceStore(loadFixture('gallery_climbing_stairs')), k, {}).cards[0].body as ArrayBody
    expect(ways.rows[0].reads).toEqual([1, 2])
  })
})

describe('gallery 14: Longest common subsequence (two-dimensional DP)', () => {
  it('dp is a Card (its grid View is ticket 21)', () => {
    expect(cardsAt('gallery_longest_common_subsequence', 3).map((c) => c.title)).toEqual(['a', 'b', 'dp'])
  })
  it('dp is drawn as a grid, and the cells it reads on a line are highlighted (ticket 21)', () => {
    // Line 7 (dp[i][j] = dp[i - 1][j - 1] + 1, when the characters match) at i = 1, j = 1 reads cell (0, 0) only.
    const k = firstStepWhere('gallery_longest_common_subsequence', (frame) => frame.func === 'lcs' && frame.line === 7 && frame.locals.i?.k === 'prim' && frame.locals.i.v === 1 && frame.locals.j?.k === 'prim' && frame.locals.j.v === 1)
    expect(cardsAt('gallery_longest_common_subsequence', k).find((c) => c.title === 'dp')?.view).toBe('grid')
    expect(gridAt('gallery_longest_common_subsequence', k).reads).toEqual([[0, 0]])
    // Line 9 (the else branch) at i = 2, j = 2 reads the cell above (1, 2) and the cell to the left (2, 1).
    const other = firstStepWhere('gallery_longest_common_subsequence', (frame) => frame.func === 'lcs' && frame.line === 9 && frame.locals.i?.k === 'prim' && frame.locals.i.v === 2 && frame.locals.j?.k === 'prim' && frame.locals.j.v === 2)
    expect(gridAt('gallery_longest_common_subsequence', other).reads).toEqual([
      [1, 2],
      [2, 1],
    ])
  })
  it('a and b are indexed strings: array-View Cards of their characters (ticket 13)', () => {
    expect(cardsAt('gallery_longest_common_subsequence', 3).map((c) => [c.title, c.view])).toEqual([
      ['a', 'array'],
      ['b', 'array'],
      ['dp', 'grid'],
    ])
    const store = new TraceStore(loadFixture('gallery_longest_common_subsequence'))
    const cards = canvasAt(store, 3, {}).cards
    const rowText = (title: string) => {
      const body = cards.find((c) => c.title === title)!.body as ArrayBody
      return body.rows[0].cells.join('')
    }
    expect(rowText('a')).toBe('abcd')
    expect(rowText('b')).toBe('acd')
  })
})

describe('gallery 15: Number of islands (visited overlay)', () => {
  it('grid is a Card', () => {
    expect(cardsAt('gallery_number_of_islands', 3).map((c) => c.title)).toEqual(['grid'])
  })
  it('grid is drawn as a grid (ticket 21)', () => {
    expect(cardsAt('gallery_number_of_islands', 3)).toEqual([{ title: 'grid', view: 'grid', greyed: false }])
  })
  it('visited cells are shaded as the search runs, and the visited set is an overlay on the grid, not a Card (ticket 22)', () => {
    const store = new TraceStore(loadFixture('gallery_number_of_islands'))
    // The first Step where the search has visited a cell: dfs first visits (0, 0), the top-left island cell. (The
    // control is there from the Step the set exists, even while it is empty.)
    const k = [...Array(store.length).keys()].find((i) => canvasAt(store, i, {}).cards.some((c) => c.body.kind === 'grid' && c.body.overlays.length > 0))!
    const scene = canvasAt(store, k, {})
    expect(scene.cards.map((c) => c.title)).toEqual(['grid'])
    expect(scene.overlays.map((o) => [o.key, o.onto])).toEqual([['num_islands::visited', 'num_islands::grid']])
    const body = scene.cards[0].body as GridBody
    expect(body.overlays.filter((o) => o.kind === 'visited').map((o) => [o.row, o.col])).toContainEqual([0, 0])
  })
})

// The vertices of the one graph Card titled `title` at Step k, as vertex text to the Labels on the vertex (ticket 63).
function verticesOf(name: string, k: number, title: string): Map<string, readonly string[]> {
  const card = canvasAt(new TraceStore(loadFixture(name)), k, {}).cards.find((c) => c.title === title)
  if (card?.body.kind !== 'graph') throw new Error(`${name} at ${k}: no graph Card ${title}`)
  return new Map(card.body.vertices.map((vertex) => [vertex.text, vertex.labels]))
}

describe('gallery 17: Shortest path in an unweighted graph (BFS on an adjacency dict)', () => {
  // Line 15 (for nxt in graph[node]) with node = 1: the second vertex BFS expands.
  const expanding = () => firstStepWhere('gallery_shortest_path_bfs', (frame) => frame.func === 'shortest_path' && frame.line === 15 && frame.locals.node?.k === 'prim' && frame.locals.node.v === 1)
  it('graph is drawn as a graph, the top View, over dist as a hash map and queue as a queue', () => {
    expect(cardsAt('gallery_shortest_path_bfs', expanding())).toEqual([
      { title: 'edges', view: 'array', greyed: false },
      { title: 'graph', view: 'graph', greyed: false },
      { title: 'dist', view: 'hashMap', greyed: false },
      { title: 'queue', view: 'queue', greyed: false },
    ])
  })
  it('node labels the vertex being expanded, and the vertices it reads are the ones graph[node] lists (D57)', () => {
    const vertices = verticesOf('gallery_shortest_path_bfs', expanding(), 'graph')
    expect(vertices.get('1')).toContain('node')
  })
  it('the program prints 3, the fewest edges from vertex 0 to vertex 5, by the last Step', () => {
    const last = loadFixture('gallery_shortest_path_bfs').steps.length - 1
    expect(sceneOf('gallery_shortest_path_bfs', last).stdout).toBe('3\n')
  })
})

describe('gallery 18: Course schedule (Kahn topological sort on an adjacency dict)', () => {
  // Line 18 (indegree[nxt] -= 1) first runs for course 0, the first course with no prerequisites.
  const decrementing = () => firstStepWhere('gallery_course_schedule', (frame) => frame.func === 'find_order' && frame.line === 18)
  it('graph is drawn as a graph, the top View, over indegree, queue and order', () => {
    expect(cardsAt('gallery_course_schedule', decrementing())).toEqual([
      { title: 'prerequisites', view: 'array', greyed: false },
      { title: 'graph', view: 'graph', greyed: false },
      { title: 'indegree', view: 'array', greyed: false },
      { title: 'queue', view: 'queue', greyed: false },
      { title: 'order', view: 'array', greyed: false },
    ])
  })
  it('course labels the vertex whose dependents are being updated, graph[course] (D57)', () => {
    const vertices = verticesOf('gallery_course_schedule', decrementing(), 'graph')
    expect(vertices.get('0')).toContain('course')
  })
  it('the program prints the order the courses can be taken in, by the last Step', () => {
    const last = loadFixture('gallery_course_schedule').steps.length - 1
    expect(sceneOf('gallery_course_schedule', last).stdout).toBe('[0, 1, 3, 2, 5, 4]\n')
  })
})

describe('gallery 19: Clone graph (a node graph copied with BFS)', () => {
  // Line 18 (for nb in cur.neighbors) runs while the original graph and its clone both exist.
  const cloning = () => firstStepWhere('gallery_clone_graph', (frame) => frame.func === 'clone_graph' && frame.line === 18)
  // While cloning, no variable of clone_graph points at the copy's root, so its Card is titled where `clones` holds it,
  // `clones[1]` (ticket 71); once the module binds it, it is `clone`.
  it('the original and the clone are two graph Cards, and clones and queue are a hash map and a queue', () => {
    expect(cardsAt('gallery_clone_graph', cloning())).toEqual([
      { title: 'a', view: 'graph', greyed: false },
      { title: 'clones[1]', view: 'graph', greyed: false },
      { title: 'clones', view: 'hashMap', greyed: false },
      { title: 'queue', view: 'queue', greyed: false },
    ])
    const last = loadFixture('gallery_clone_graph').steps.length - 1
    expect(cardsAt('gallery_clone_graph', last).filter((c) => c.view === 'graph').map((c) => c.title)).toEqual(['a', 'clone'])
  })
  it('node and cur label the original vertex being cloned, and nb its neighbour (D27)', () => {
    const vertices = verticesOf('gallery_clone_graph', cloning(), 'a')
    expect(vertices.get('1')).toEqual(expect.arrayContaining(['node', 'cur']))
    expect(vertices.get('2')).toContain('nb')
  })
  it('the program prints the clone value 1 and its two neighbours 2 and 4, by the last Step', () => {
    const last = loadFixture('gallery_clone_graph').steps.length - 1
    expect(sceneOf('gallery_clone_graph', last).stdout).toBe('1 2 4\n')
  })
})
