// The Cards drawn at one Step (DESIGN.md sections 5 and 10; tickets 11 and 12). Pure: it reads the whole-Trace
// analysis (analysis.ts) and the Step's heap and Frames, and returns a plain, serialisable description for the views.
import { formatValue } from '../app/format'
import type { Frame, HeapObj, Value } from '../trace/types'
import type { TraceStore } from '../trace/traceStore'
import { VIEW_LABEL, type ViewId } from './detect'
import { analysisOf, presentRoots, reachableOwners } from './analysis'
import { clampContent, orderCards, type Size } from './layout'
import { isSequence } from './containers'
import { arrayMarks, NO_ROW_MARKS, type Band, type IndexLabel, type RowMarks } from './labels'
import { chainNamesOf, layoutLinked, nodeValueAttrs, type LinkedEdge, type LinkedNode } from './linkedList'
import { structureChanges } from './changes'

// What the user chose for a Structure, kept per identity key (D38): the View, and pin or hide.
export interface CardPref {
  readonly view?: ViewId
  readonly pinned?: boolean
  readonly hidden?: boolean
}

export type CardPrefs = Readonly<Record<string, CardPref>>

export interface ArrayRow {
  readonly id: number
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
  readonly body: ArrayBody | RawBody | SeqBody | HashMapBody | LinkedBody
}

export interface CanvasScene {
  readonly cards: readonly CardScene[]
  readonly hidden: readonly { readonly key: string; readonly title: string }[]
  // The variables of the Selected Frame drawn as Index Labels at this Step; the Value strip leaves them out (D37).
  readonly labelled: readonly string[]
}

export const NO_CANVAS: CanvasScene = { cards: [], hidden: [], labelled: [] }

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

function bodyAt(
  view: ViewId,
  members: readonly number[],
  roots: readonly number[],
  heap: ReadonlyMap<number, HeapObj>,
  marks: ReadonlyMap<number, RowMarks>,
  selected: Frame | undefined,
): ArrayBody | RawBody | SeqBody | HashMapBody | LinkedBody {
  if (view === 'linked') return linkedBody(members, heap, selected)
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
      if (obj.t !== 'list') continue
      const cells = obj.items.map((v) => inlineText(v, heap, 0))
      if (obj.truncated !== undefined) cells.push(`…+${obj.truncated}`)
      const row = marks.get(id) ?? NO_ROW_MARKS
      rows.push({
        id,
        cells,
        count: obj.items.length,
        labels: row.labels,
        bands: row.bands,
        reads: row.reads,
        writes: row.writes,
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

  // The lists drawn in the array View at this Step, with their items: the rows that Labels and highlights attach to.
  const rows = new Map<number, readonly Value[]>()
  for (const card of pending) {
    if (card.view !== 'array') continue
    for (const id of roots.get(card.key)!) {
      const obj = heap.get(id)!
      if (obj.t === 'list') rows.set(id, obj.items)
    }
  }
  const marks = arrayMarks(store, k, selected, rows)

  const cards: CardScene[] = pending.map((card) => ({
    ...card,
    body: bodyAt(card.view, members.get(card.key)!, roots.get(card.key)!, heap, marks.rows, selected),
  }))
  return { cards: orderCards(cards), hidden, labelled: [...marks.labelled] }
}
