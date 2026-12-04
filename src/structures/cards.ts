// The Cards drawn at one Step (DESIGN.md sections 5 and 10; ticket 11). Pure: it reads the whole-Trace analysis
// (analysis.ts) and the Step's heap and Frames, and returns a plain, serialisable description for the views.
import { formatValue } from '../app/format'
import type { HeapObj, Value } from '../trace/types'
import type { TraceStore } from '../trace/traceStore'
import { VIEW_LABEL, type ViewId } from './detect'
import { analysisOf, presentRoots, reachableOwners } from './analysis'
import { clampContent, orderCards, type Size } from './layout'

// What the user chose for a Structure, kept per identity key (D38): the View, and pin or hide.
export interface CardPref {
  readonly view?: ViewId
  readonly pinned?: boolean
  readonly hidden?: boolean
}

export type CardPrefs = Readonly<Record<string, CardPref>>

export interface ArrayRow {
  readonly id: number
  readonly cells: readonly string[]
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
  // The content size, clamped to the Card maximum (layout.ts); it is the same at every Step.
  readonly size: Size
  readonly body: ArrayBody | RawBody
}

export interface CanvasScene {
  readonly cards: readonly CardScene[]
  readonly hidden: readonly { readonly key: string; readonly title: string }[]
}

export const NO_CANVAS: CanvasScene = { cards: [], hidden: [] }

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

function bodyAt(view: ViewId, members: readonly number[], roots: readonly number[], heap: ReadonlyMap<number, HeapObj>): ArrayBody | RawBody {
  if (view === 'array') {
    const rows: ArrayRow[] = []
    for (const id of roots) {
      const obj = heap.get(id)!
      if (obj.t !== 'list') continue
      const cells = obj.items.map((v) => inlineText(v, heap, 0))
      if (obj.truncated !== undefined) cells.push(`…+${obj.truncated}`)
      rows.push({ id, cells })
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

// The Cards at Step k, in the order they are drawn, and the hidden ones that can be shown again.
export function canvasAt(store: TraceStore, k: number, prefs: CardPrefs): CanvasScene {
  const analysis = analysisOf(store)
  const heap = store.heapAt(k)
  const stack = store.stackAt(k)
  const selected = stack[stack.length - 1]
  const reached = reachableOwners(heap, stack)

  const cards: CardScene[] = []
  const hidden: { key: string; title: string }[] = []
  for (const info of analysis.structures) {
    if (info.appearsAt > k) continue
    const { present, roots } = presentRoots(info.members, heap)
    const rootSet = new Set(roots)
    const names = selected ? Object.entries(selected.locals).filter(([, v]) => v.k === 'ref' && rootSet.has(v.id)).map(([name]) => name) : []
    const title = names.length > 0 ? names.join(' = ') : info.keyVar
    const pref = prefs[info.key] ?? {}
    if (pref.hidden) {
      hidden.push({ key: info.key, title })
      continue
    }
    const view = pref.view !== undefined && info.candidates.some((c) => c.view === pref.view) ? pref.view : info.candidates[0].view
    cards.push({
      key: info.key,
      index: info.index,
      appearsAt: info.appearsAt,
      title,
      view,
      views: info.candidates.map((c) => ({ view: c.view, label: VIEW_LABEL[c.view] })),
      greyed: !present.some((id) => reached.has(id)),
      pinned: pref.pinned === true,
      size: clampContent(info.size[view]),
      body: bodyAt(view, present, roots, heap),
    })
  }
  return { cards: orderCards(cards), hidden }
}
