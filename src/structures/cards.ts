// The Cards drawn at one Step (DESIGN.md sections 5 and 10; tickets 11 and 12). Pure: it reads the whole-Trace
// analysis (analysis.ts) and the Step's heap and Frames, and returns a plain, serialisable description for the views.
import { formatValue } from '../app/format'
import type { Frame, HeapObj, Value } from '../trace/types'
import type { TraceStore } from '../trace/traceStore'
import { VIEW_LABEL, type ViewId } from './detect'
import { analysisOf, presentRoots, reachableOwners } from './analysis'
import { clampContent, orderCards, type Size } from './layout'
import { isSequence } from './containers'
import { arrayMarks, NO_ROW_MARKS, type Band, type IndexLabel, type RowId, type RowMarks } from './labels'
import { gridMatrixAt, intKeyCells, pairItemsOf, type GridBody, type GridMatrix, type GridOverlay } from './grid'
import { gridMarksAt, type GridMarks } from './gridMarks'
import { chainNamesOf, layoutLinked, nodeValueAttrs, type LinkedEdge, type LinkedNode } from './linkedList'
import { layoutTree, PARENT, type Instance, type NodeSlots, type TreeContext, type TreeFacts, type TreeKind, type TreeNodePos } from './tree'
import { structureChanges } from './changes'
import { sortedCells } from './settled'
import { slideSources } from './sliding'
import { stringCells, stringItems, stringRefKey, stringStateAt, stringStructuresOf, type StringRun } from './strings'

// What the user chose for a Structure, kept per identity key (D38): the View, and pin or hide.
export interface CardPref {
  readonly view?: ViewId
  readonly pinned?: boolean
  readonly hidden?: boolean
}

export type CardPrefs = Readonly<Record<string, CardPref>>

export interface ArrayRow {
  // A list's Heap object id, or an indexed string's identity key (ticket 13).
  readonly id: RowId
  // The items drawn as cells, one per item, then a "…+N" marker when items were dropped.
  readonly cells: readonly string[]
  // How many items there are; a ghost cell (D37) sits at index `count`, just past the last item.
  readonly count: number
  // Index Labels on this row's cells (or at its edges), and slice bands (ticket 12).
  readonly labels: readonly IndexLabel[]
  readonly bands: readonly Band[]
  // Cells the current line reads, and cells changed at this Step (ticket 12).
  readonly reads: readonly number[]
  readonly writes: readonly number[]
  // The Step this row is drawn at, and the Step before it (null at the first Step). `from[j]` is the cell of the Step
  // before that cell j came from, matched by value when the list was rearranged (ticket 20), or -1 for a new cell.
  readonly step: number
  readonly previous: number | null
  readonly from: readonly number[]
  // Cells that already hold their final value and never change again (ticket 20; the sorted region).
  readonly sorted: readonly number[]
}

// How a list's cells move from the Step before (ticket 20). Worked out per drawn list at each Step.
export interface Slide {
  readonly previous: number | null
  readonly from: readonly number[]
  readonly sorted: readonly number[]
}

export interface ArrayBody {
  readonly kind: 'array'
  readonly rows: readonly ArrayRow[]
}

export interface RawBlock {
  readonly id: number
  readonly lines: readonly string[]
}

export interface RawBody {
  readonly kind: 'raw'
  readonly blocks: readonly RawBlock[]
}

// A value drawn inside a container View (ticket 14; D28): plain text, or a container drawn as a mini View. Level 1 is an
// item of the Card's own container, level 2 an item of that item, and deeper containers collapse to text.
export type Inline =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'seq'; readonly type: 'list' | 'deque' | 'set'; readonly items: readonly Inline[]; readonly more: number }
  | { readonly kind: 'map'; readonly entries: readonly HashEntry[]; readonly more: number }

export interface HashEntry {
  readonly key: string
  readonly value: Inline
}

// One stack, queue or set row per root container, in order. `more` counts the items dropped by the cap (DESIGN.md section 9).
export interface SeqRow {
  readonly id: number
  readonly items: readonly Inline[]
  readonly more: number
}

export interface SeqBody {
  readonly kind: 'stack' | 'queue' | 'set'
  readonly rows: readonly SeqRow[]
}

export interface HashMapBody {
  readonly kind: 'hashMap'
  readonly maps: readonly { readonly id: number; readonly entries: readonly HashEntry[]; readonly more: number }[]
}

export interface LinkedNodeScene extends LinkedNode {
  // The node's values that are not links, as text.
  readonly text: string
  // The Selected Frame's variables that point at this node (D27), in local order.
  readonly labels: readonly string[]
}

export interface LinkedBody {
  readonly kind: 'linked'
  // The content size of the drawing (not clamped: the Card scrolls inside it).
  readonly width: number
  readonly height: number
  readonly doubly: boolean
  readonly nodes: readonly LinkedNodeScene[]
  readonly edges: readonly LinkedEdge[]
}

export interface TreeNodeScene {
  readonly id: number
  readonly x: number
  readonly y: number
  // The node's values as text; a node with none shows its class (as a linked list node does).
  readonly text: string
  // The hover text: the text, and the parent's text when there is a parent (`parent` is never drawn, ticket 16).
  readonly title: string
  // The Selected Frame's variables that point at this node, or at a handle holding it (D27), in local order.
  readonly labels: readonly string[]
}

export interface TreeEdgeScene {
  readonly from: number
  readonly to: number
  readonly d: string
  // The edge label of a trie (the dict key), or null.
  readonly label: string | null
  readonly lx: number
  readonly ly: number
}

export interface TreeBody {
  readonly kind: 'tree'
  readonly shape: TreeKind
  readonly width: number
  readonly height: number
  // What holds the tree, e.g. "Trie" or "BST (size=3)"; null when no handle holds it.
  readonly caption: string | null
  readonly nodes: readonly TreeNodeScene[]
  readonly edges: readonly TreeEdgeScene[]
}

export interface RecordTable {
  readonly id: number
  readonly cls: string
  readonly rows: readonly { readonly name: string; readonly value: Inline }[]
}

export interface RecordBody {
  readonly kind: 'record'
  readonly tables: readonly RecordTable[]
}

export interface CardScene {
  readonly key: string
  readonly index: number
  readonly appearsAt: number
  readonly title: string
  readonly view: ViewId
  // The valid Candidates, best first: the "View as" choices.
  readonly views: readonly { readonly view: ViewId; readonly label: string }[]
  readonly greyed: boolean
  readonly pinned: boolean
  // Whether the Structure changed at an earlier or a later Step: enables the "◀ change" and "change ▶" buttons (ticket 24).
  readonly changes: { readonly back: boolean; readonly forward: boolean }
  // The content size, clamped to the Card maximum (layout.ts); it is the same at every Step.
  readonly size: Size
  readonly body: ArrayBody | RawBody | SeqBody | HashMapBody | LinkedBody | TreeBody | RecordBody | GridBody
}

// A set, queue or stack drawn as the visited overlay on a grid Card (ticket 22). It has no Card of its own while it is
// drawn on the grid; this control sits under that grid's Card, with its View choice.
export interface OverlayControl {
  readonly key: string
  readonly title: string
  // The identity key of the grid Card it is drawn on.
  readonly onto: string
  readonly view: ViewId
  readonly views: readonly { readonly view: ViewId; readonly label: string }[]
}

export interface CanvasScene {
  readonly cards: readonly CardScene[]
  readonly hidden: readonly { readonly key: string; readonly title: string }[]
  // The variables of the Selected Frame drawn at this Step, as Index Labels or as an indexed string's Card (ticket 13):
  // the Value strip leaves them out (D37).
  readonly labelled: readonly string[]
  readonly overlays: readonly OverlayControl[]
}

export const NO_CANVAS: CanvasScene = { cards: [], hidden: [], labelled: [], overlays: [] }

const MAX_INLINE_DEPTH = 2 // containers inside containers are drawn inline up to two levels (D28)

// A Heap object as compact text. Containers nest inline up to MAX_INLINE_DEPTH; deeper ones show as "…".
export function objectText(obj: HeapObj, heap: ReadonlyMap<number, HeapObj>, depth: number): string {
  if (obj.t === 'instance') return `<${obj.cls}>`
  const shown = (items: string[], truncated: number | undefined) =>
    truncated === undefined ? items : [...items, `…+${truncated}`]
  if (depth >= MAX_INLINE_DEPTH) {
    if (obj.t === 'dict' || obj.t === 'set') return '{…}'
    return obj.t === 'deque' ? 'deque([…])' : '[…]'
  }
  if (obj.t === 'dict') {
    const entries = obj.entries.map(([k, v]) => `${inlineText(k, heap, depth + 1)}: ${inlineText(v, heap, depth + 1)}`)
    return `{${shown(entries, obj.truncated).join(', ')}}`
  }
  const items = shown(
    obj.items.map((v) => inlineText(v, heap, depth + 1)),
    obj.truncated,
  )
  if (obj.t === 'set') return items.length === 0 ? 'set()' : `{${items.join(', ')}}`
  if (obj.t === 'deque') return `deque([${items.join(', ')}])`
  return `[${items.join(', ')}]`
}

// A Value as text; a reference shows its object inline (containers) or as its class (instances).
export function inlineText(value: Value, heap: ReadonlyMap<number, HeapObj>, depth: number): string {
  if (value.k !== 'ref') return formatValue(value)
  const obj = heap.get(value.id)
  return obj ? objectText(obj, heap, depth) : '<not recorded>'
}

// Containers nest inline up to this level below the Card's own container (ticket 14; D28).
const MAX_NESTED_LEVEL = 2

// A Value drawn at `level` (the Card's own container is level 0): a container at a level up to MAX_NESTED_LEVEL is a
// mini View, deeper ones are text. Instances are never inlined; they show their class (Chips are ticket 17).
export function inlineAt(value: Value, heap: ReadonlyMap<number, HeapObj>, level: number): Inline {
  if (value.k !== 'ref') return { kind: 'text', text: formatValue(value) }
  const obj = heap.get(value.id)
  if (!obj) return { kind: 'text', text: '<not recorded>' }
  if (obj.t === 'instance') return { kind: 'text', text: `<${obj.cls}>` }
  if (level > MAX_NESTED_LEVEL) return { kind: 'text', text: objectText(obj, heap, MAX_INLINE_DEPTH) }
  const more = obj.truncated ?? 0
  if (obj.t === 'dict') {
    const entries = obj.entries.map(([k, v]) => ({
      key: inlineText(k, heap, MAX_INLINE_DEPTH),
      value: inlineAt(v, heap, level + 1),
    }))
    return { kind: 'map', entries, more }
  }
  return { kind: 'seq', type: obj.t, items: obj.items.map((v) => inlineAt(v, heap, level + 1)), more }
}

// A linked list node as text: its values that are not links (ticket 15). Several values show as name=value.
export function nodeText(obj: HeapObj, heap: ReadonlyMap<number, HeapObj>, chain: string | undefined): string {
  if (obj.t !== 'instance') return objectText(obj, heap, 0)
  const values = nodeValueAttrs(obj, heap, chain)
  if (values.length === 0) return obj.cls
  if (values.length === 1) return inlineText(values[0][1], heap, 1)
  return values.map(([name, value]) => `${name}=${inlineText(value, heap, 1)}`).join(' ')
}

function linkedBody(members: readonly number[], heap: ReadonlyMap<number, HeapObj>, selected: Frame | undefined): LinkedBody {
  const layout = layoutLinked(members, heap)
  const chains = chainNamesOf(members, heap)
  // The Selected Frame's variables that point at a node are Labels on that node (D27, ticket 15).
  const labels = new Map<number, string[]>()
  for (const [name, value] of Object.entries(selected?.locals ?? {})) {
    if (value.k !== 'ref' || !layout.nodes.some((node) => node.id === value.id)) continue
    labels.set(value.id, [...(labels.get(value.id) ?? []), name])
  }
  return {
    kind: 'linked',
    width: layout.size.width,
    height: layout.size.height,
    doubly: layout.doubly,
    nodes: layout.nodes.map((node) => {
      const obj = heap.get(node.id)!
      return {
        ...node,
        text: nodeText(obj, heap, obj.t === 'instance' ? chains.get(obj.cls) : undefined),
        labels: labels.get(node.id) ?? [],
      }
    }),
    edges: layout.edges,
  }
}

// The text of a tree node: its values that are not children and not `parent`, as a linked list node shows its values
// (ticket 15). A trie node names each value (`is_word=True`), since a bare boolean says nothing about the node.
function treeNodeText(obj: Instance, slots: NodeSlots, heap: ReadonlyMap<number, HeapObj>): string {
  const values = Object.entries(obj.attrs).filter(([name, value]) => {
    const target = value.k === 'ref' ? heap.get(value.id) : undefined
    return !slots.slots.includes(name) && name !== PARENT && target?.t !== 'instance'
  })
  if (values.length === 0) return obj.cls
  if (slots.kind === 'trie' || values.length > 1) return values.map(([name, value]) => `${name}=${inlineText(value, heap, 1)}`).join(' ')
  return inlineText(values[0][1], heap, 1)
}

// What a handle shows above its tree: its class, and its plain attributes, as in `BST (size=3)`.
function captionOf(obj: Instance): string {
  const plain = Object.entries(obj.attrs).filter(([, value]) => value.k === 'prim' || value.k === 'big' || value.k === 'float')
  return plain.length === 0 ? obj.cls : `${obj.cls} (${plain.map(([name, value]) => `${name}=${formatValue(value)}`).join(', ')})`
}

// The binary, n-ary or trie drawing of the members at this Step (tickets 16; DESIGN.md section 7).
function treeBodyAt(
  view: TreeKind,
  members: readonly number[],
  heap: ReadonlyMap<number, HeapObj>,
  facts: TreeFacts,
  selected: Frame | undefined,
): TreeBody {
  const ctx: TreeContext = { heap, classes: facts.classes, handleClasses: facts.handleClasses }
  const layout = layoutTree(members, ctx, view)
  if (layout === null) return { kind: 'tree', shape: view, width: 0, height: 0, caption: null, nodes: [], edges: [] }
  const byId = new Map(layout.nodes.map((node) => [node.id, node]))
  // The Selected Frame's variables: a variable on a node labels it; one on a handle labels the nodes the handle holds (D27).
  const labels = new Map<number, string[]>()
  const handleNodes = new Map(layout.handles.map((handle) => [handle.id, handle.nodes.filter((id) => byId.has(id))]))
  for (const [name, value] of Object.entries(selected?.locals ?? {})) {
    if (value.k !== 'ref') continue
    const targets = byId.has(value.id) ? [value.id] : (handleNodes.get(value.id) ?? [])
    for (const id of targets) labels.set(id, [...(labels.get(id) ?? []), name])
  }
  const textOf = (node: TreeNodePos) => treeNodeText(node.obj, node.slots, heap)
  const nodes: TreeNodeScene[] = layout.nodes.map((node) => {
    const text = textOf(node)
    const parent = node.obj.attrs[PARENT] as Value | undefined
    const parentNode = parent?.k === 'ref' ? byId.get(parent.id) : undefined
    return {
      id: node.id,
      x: node.x,
      y: node.y,
      text,
      title: parentNode === undefined ? text : `${text} (parent ${textOf(parentNode)})`,
      labels: labels.get(node.id) ?? [],
    }
  })
  const captions = layout.handles.flatMap((handle) => {
    const obj = heap.get(handle.id)
    return obj?.t === 'instance' ? [captionOf(obj)] : []
  })
  return {
    kind: 'tree',
    shape: view,
    width: layout.size.width,
    height: layout.size.height,
    caption: captions.length > 0 ? captions.join('; ') : null,
    nodes,
    edges: layout.edges.map((edge) => ({ from: edge.from, to: edge.to, d: edge.d, label: edge.label, lx: edge.lx, ly: edge.ly })),
  }
}

// The record View (ticket 16): one table per instance, its attributes as rows; containers are drawn inline (D28).
function recordBodyAt(members: readonly number[], heap: ReadonlyMap<number, HeapObj>): RecordBody {
  const tables = members.flatMap((id): RecordTable[] => {
    const obj = heap.get(id)
    if (obj?.t !== 'instance') return []
    const rows = Object.entries(obj.attrs).map(([name, value]) => ({ name, value: inlineAt(value, heap, 1) }))
    return [{ id, cls: obj.cls, rows }]
  })
  return { kind: 'record', tables }
}

// A dict with int keys drawn as an array (D59): cell i is the value of key i, and an empty cell where the key is missing.
function intKeyRow(id: number, obj: HeapObj & { t: 'dict' }, heap: ReadonlyMap<number, HeapObj>, k: number): ArrayRow {
  const count = intKeyCells(obj) ?? 0
  const cells = Array.from({ length: count }, () => '')
  for (const [key, value] of obj.entries) {
    if (key.k === 'prim' && typeof key.v === 'number') cells[key.v] = inlineText(value, heap, 0)
  }
  return {
    id,
    cells,
    count,
    labels: [],
    bands: [],
    reads: [],
    writes: [],
    step: k,
    previous: null,
    from: [],
    sorted: [],
  }
}

// The body of a grid Card (tickets 21 and 22): each cell's text, the Labels, the highlights and the overlay cells.
// `grid` is undefined only when the Structure is not a grid at this Step, which the shape rules do not allow.
function gridBodyAt(
  grid: GridMatrix | undefined,
  marks: GridMarks | undefined,
  overlays: readonly GridOverlay[],
  heap: ReadonlyMap<number, HeapObj>,
): GridBody {
  const cells = (grid?.cells ?? []).map((row) => row.map((value) => (value === undefined ? '' : inlineText(value, heap, 0))))
  const inside = (labels: readonly IndexLabel[] = []) =>
    labels.flatMap((label) => (label.edge === undefined ? [{ at: label.cell ?? 0, text: label.text }] : []))
  const edges = [...(marks?.rows ?? []), ...(marks?.cols ?? [])].flatMap((label) => (label.edge === undefined ? [] : [label.text]))
  return {
    kind: 'grid',
    rowCount: cells.length,
    colCount: grid?.cols ?? 0,
    cells,
    rowLabels: inside(marks?.rows),
    colLabels: inside(marks?.cols),
    edges,
    reads: marks?.reads ?? [],
    writes: marks?.writes ?? [],
    overlays,
  }
}

function bodyAt(
  view: ViewId,
  members: readonly number[],
  roots: readonly number[],
  heap: ReadonlyMap<number, HeapObj>,
  marks: ReadonlyMap<RowId, RowMarks>,
  selected: Frame | undefined,
  trees: TreeFacts,
  k: number,
  slides: ReadonlyMap<number, Slide>,
): CardScene['body'] {
  if (view === 'linked') return linkedBody(members, heap, selected)
  if (view === 'binary' || view === 'nary' || view === 'trie') return treeBodyAt(view, members, heap, trees, selected)
  if (view === 'record') return recordBodyAt(members, heap)
  if (view === 'stack' || view === 'queue' || view === 'set') {
    const rows = roots.flatMap((id): SeqRow[] => {
      const obj = heap.get(id)!
      const holds = view === 'set' ? obj.t === 'set' : isSequence(obj)
      if (!holds || obj.t === 'instance' || obj.t === 'dict') return []
      return [{ id, items: obj.items.map((v) => inlineAt(v, heap, 1)), more: obj.truncated ?? 0 }]
    })
    return { kind: view, rows }
  }
  if (view === 'hashMap') {
    const maps = roots.flatMap((id) => {
      const obj = heap.get(id)!
      if (obj.t !== 'dict') return []
      const entries = obj.entries.map(([k, v]) => ({ key: inlineText(k, heap, MAX_INLINE_DEPTH), value: inlineAt(v, heap, 1) }))
      return [{ id, entries, more: obj.truncated ?? 0 }]
    })
    return { kind: 'hashMap', maps }
  }
  if (view === 'array') {
    const rows: ArrayRow[] = []
    for (const id of roots) {
      const obj = heap.get(id)!
      if (obj.t === 'dict') {
        rows.push(intKeyRow(id, obj, heap, k))
        continue
      }
      if (obj.t !== 'list') continue
      const cells = obj.items.map((v) => inlineText(v, heap, 0))
      if (obj.truncated !== undefined) cells.push(`…+${obj.truncated}`)
      const row = marks.get(id) ?? NO_ROW_MARKS
      const slide = slides.get(id) ?? { previous: null, from: [], sorted: [] }
      rows.push({
        id,
        cells,
        count: obj.items.length,
        labels: row.labels,
        bands: row.bands,
        reads: row.reads,
        writes: row.writes,
        step: k,
        previous: slide.previous,
        from: slide.from,
        sorted: slide.sorted,
      })
    }
    return { kind: 'array', rows }
  }
  const blocks = members.map((id) => {
    const obj = heap.get(id)!
    if (obj.t !== 'instance') return { id, lines: [objectText(obj, heap, 0)] }
    const attrs = Object.entries(obj.attrs).map(([name, v]) => `${name} = ${inlineText(v, heap, 1)}`)
    return { id, lines: [obj.cls, ...attrs] }
  })
  return { kind: 'raw', blocks }
}

// Whether a sorted list of change Steps has a change before and after Step k (its first and last entries decide).
function changesAround(steps: readonly number[], k: number): { back: boolean; forward: boolean } {
  return { back: steps.length > 0 && steps[0] < k, forward: steps.length > 0 && steps[steps.length - 1] > k }
}

// The cell movement of a list drawn at Step k: value-matched sources and the sorted region (ticket 20). A list that did
// not change at this Step keeps its cells in place.
function slideOf(store: TraceStore, k: number, id: number, items: readonly Value[]): Slide {
  const previous = k > 0 ? k - 1 : null
  const sorted = sortedCells(store, id, k, items.length)
  // An unchanged list keeps its cells; only a changed one is matched against the Step before.
  if (!(String(id) in store.step(k).heapDelta)) return { previous, from: items.map((_, j) => j), sorted }
  const before = previous === null ? undefined : store.heapAt(previous).get(id)
  const prior = before?.t === 'list' ? before.items : null
  return { previous, from: prior === null ? items.map(() => -1) : slideSources(prior, items), sorted }
}

// The Cards at Step k, in the order they are drawn, and the hidden ones that can be shown again.
export function canvasAt(store: TraceStore, k: number, prefs: CardPrefs): CanvasScene {
  const analysis = analysisOf(store)
  const heap = store.heapAt(k)
  const stack = store.stackAt(k)
  const selected = stack[stack.length - 1]
  const reached = reachableOwners(heap, stack)

  // First pass: which Cards are drawn and how (their bodies need the Index Labels of the array rows below).
  const pending: Omit<CardScene, 'body'>[] = []
  const roots = new Map<string, readonly number[]>()
  const members = new Map<string, readonly number[]>()
  const hidden: { key: string; title: string }[] = []
  for (const info of analysis.structures) {
    if (info.appearsAt > k) continue
    const { present, roots: rootIds } = presentRoots(info.members, heap)
    const rootSet = new Set(rootIds)
    const names = selected ? Object.entries(selected.locals).filter(([, v]) => v.k === 'ref' && rootSet.has(v.id)).map(([name]) => name) : []
    const title = names.length > 0 ? names.join(' = ') : info.keyVar
    const pref = prefs[info.key] ?? {}
    if (pref.hidden) {
      hidden.push({ key: info.key, title })
      continue
    }
    const view = pref.view !== undefined && info.candidates.some((c) => c.view === pref.view) ? pref.view : info.candidates[0].view
    pending.push({
      key: info.key,
      index: info.index,
      appearsAt: info.appearsAt,
      title,
      view,
      views: info.candidates.map((c) => ({ view: c.view, label: VIEW_LABEL[c.view] })),
      greyed: !present.some((id) => reached.has(id)),
      pinned: pref.pinned === true,
      changes: changesAround(structureChanges(store).get(info.key) ?? [], k),
      size: clampContent(info.size[view]),
    })
    roots.set(info.key, rootIds)
    members.set(info.key, present)
  }

  // Indexed strings (ticket 13): one array Card per string variable, drawn while a run of it is current or after it has
  // left the stack (greyed, with the text it last held).
  const strings = new Map<string, { run: StringRun; present: boolean }>()
  for (const structure of stringStructuresOf(store)) {
    const state = stringStateAt(structure, k)
    if (state === null) continue
    const pref = prefs[structure.key] ?? {}
    if (pref.hidden) {
      hidden.push({ key: structure.key, title: structure.keyVar })
      continue
    }
    strings.set(structure.key, state)
    pending.push({
      key: structure.key,
      index: structure.index,
      appearsAt: structure.runs[0].from,
      title: structure.keyVar,
      view: 'array',
      views: [{ view: 'array', label: VIEW_LABEL.array }],
      greyed: !state.present,
      pinned: pref.pinned === true,
      changes: changesAround(structureChanges(store).get(structure.key) ?? [], k),
      size: clampContent(structure.size),
    })
  }
  const stringOf = new Map(stringStructuresOf(store).map((s) => [s.key, s]))

  // Ticket 22: a set, queue or stack of int pairs is drawn as the visited overlay on a grid Card that holds all its pairs
  // (analysis.ts), unless its View is chosen otherwise. Overlaid, it has no Card: the control under the grid offers the
  // overlay and its own View. Not overlaid, its Card offers the overlay among its Views.
  const pendingByKey = new Map(pending.map((card) => [card.key, card]))
  const overlays: OverlayControl[] = []
  const overlayCells = new Map<string, GridOverlay[]>()
  const option = { view: 'overlay' as const, label: VIEW_LABEL.overlay }
  for (const info of analysis.structures) {
    const target = info.overlayOn === undefined ? undefined : pendingByKey.get(info.overlayOn)
    const own = pendingByKey.get(info.key)
    if (!target || target.view !== 'grid' || !own) continue
    const pref = prefs[info.key] ?? {}
    const index = pending.indexOf(own)
    if (pref.view !== undefined && pref.view !== 'overlay') {
      pending[index] = { ...own, views: [...own.views, option] }
      continue
    }
    pending.splice(index, 1)
    const natural = info.candidates[0].view
    overlays.push({
      key: info.key,
      title: own.title,
      onto: target.key,
      view: 'overlay',
      views: [option, { view: natural, label: VIEW_LABEL[natural] }],
    })
    // Visited cells (a set) are shaded; a queue's or stack's cells are numbered in their order.
    const kind = natural === 'set' ? 'visited' : 'queued'
    const cells = overlayCells.get(target.key) ?? []
    for (const id of presentRoots(info.members, heap).present) {
      ;(pairItemsOf(heap.get(id)!) ?? []).forEach(([row, col], i) => cells.push({ row, col, kind, order: i + 1, key: info.key }))
    }
    overlayCells.set(target.key, cells)
  }

  // The lists drawn in the array View at this Step, with their items: the rows that Labels and highlights attach to.
  const rows = new Map<RowId, readonly Value[]>()
  const slides = new Map<number, Slide>()
  const stringKeys = new Map<string, string>()
  for (const card of pending) {
    if (card.view !== 'array') continue
    const string = strings.get(card.key)
    if (string) {
      rows.set(card.key, stringItems(string.run))
      const structure = stringOf.get(card.key)!
      if (string.present) stringKeys.set(stringRefKey(structure.func, structure.keyVar), card.key)
      continue
    }
    for (const id of roots.get(card.key)!) {
      const obj = heap.get(id)!
      if (obj.t === 'list') {
        rows.set(id, obj.items)
        slides.set(id, slideOf(store, k, id, obj.items))
      }
    }
  }
  const marks = arrayMarks(store, k, selected, rows, stringKeys)

  // The grids drawn at this Step, by root id (ticket 21), and their Labels, highlights and writes.
  const grids = new Map<number, GridMatrix>()
  for (const card of pending) {
    if (card.view !== 'grid') continue
    const ids = roots.get(card.key)!
    const matrix = gridMatrixAt(ids, heap)
    if (matrix !== null) grids.set(ids[0], matrix)
  }
  const gridMarks = gridMarksAt(store, k, selected, grids)

  const cards: CardScene[] = pending.map((card) => {
    const string = strings.get(card.key)
    if (string) return { ...card, body: stringBodyAt(card.key, string.run, k, marks.rows) }
    if (card.view === 'grid') {
      const rootId = roots.get(card.key)![0]
      const body = gridBodyAt(grids.get(rootId), gridMarks.marks.get(rootId), overlayCells.get(card.key) ?? [], heap)
      return { ...card, body }
    }
    return {
      ...card,
      body: bodyAt(card.view, members.get(card.key)!, roots.get(card.key)!, heap, marks.rows, selected, analysis.trees, k, slides),
    }
  })
  // A drawn indexed string's variable is shown in its Card, so the Value strip leaves it out (ticket 13).
  const labelled = new Set([...marks.labelled, ...gridMarks.labelled])
  for (const card of cards) {
    const structure = stringOf.get(card.key)
    if (structure && strings.get(card.key)?.present && holdsString(selected, structure.func, structure.keyVar)) labelled.add(structure.keyVar)
  }
  return { cards: orderCards(cards), hidden, labelled: [...labelled].sort(), overlays }
}

// Whether the Selected Frame itself holds a string in `name` (ticket 13): an outer Frame of the same function may hold
// one that the Selected Frame does not.
function holdsString(selected: Frame | undefined, func: string, name: string): boolean {
  const value = selected?.locals[name]
  return selected?.func === func && value?.k === 'prim' && typeof value.v === 'string'
}

// The body of an indexed string's Card: one array row of characters (ticket 13).
function stringBodyAt(key: string, run: StringRun, k: number, marks: ReadonlyMap<RowId, RowMarks>): ArrayBody {
  const row = marks.get(key) ?? NO_ROW_MARKS
  const count = Array.from(run.text).length
  return {
    kind: 'array',
    rows: [
      {
        id: key,
        cells: stringCells(run),
        count,
        labels: row.labels,
        bands: row.bands,
        reads: row.reads,
        writes: row.writes,
        step: k,
        previous: k > 0 ? k - 1 : null,
        // A string is rebound, not rearranged, so its cells keep their positions (ticket 20).
        from: Array.from({ length: count }, (_, j) => j),
        sorted: [],
      },
    ],
  }
}
