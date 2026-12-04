// Values as text and as inline Views inside a Card (DESIGN.md sections 5 and 6; D28, D29; tickets 14, 16 and 17).
// Pure: it turns a Value into the text, or the Inline model (cards.ts), that a View draws.
//
// A reference to an instance is a Chip (ticket 17): a small box inside a Card that shows the node's value, and that
// highlights the node on its own Card when hovered. The Chip's text is worked out here, by the same node rules the
// tree and linked-list Views use (tree.ts, linkedList.ts), so a Chip reads like the node it stands for. Containers
// nest inline up to MAX_NESTED_LEVEL below the Card's own container (D28); deeper ones are text.
import { formatValue } from '../app/format'
import type { HeapObj, Value } from '../trace/types'
import type { Inline } from './cards'
import { chainNamesOf, isLinkNode, nodeValueAttrs } from './linkedList'
import { nodeSlotsOf, PARENT, type Instance, type NodeSlots, type TreeContext, type TreeFacts } from './tree'

// The text of the Chip for an instance: its Heap id and object. The default is the class, as before ticket 17.
export type ChipText = (id: number, obj: Instance) => string
export const CLASS_CHIP: ChipText = (_id, obj) => `<${obj.cls}>`

export const MAX_INLINE_DEPTH = 2 // containers inside containers are drawn inline up to two levels (D28)
export const MAX_NESTED_LEVEL = 2

// Whether a Value is, or holds in a tuple or frozenset, a reference (a tuple can hold a node: `(node, depth)`).
export function containsRef(value: Value): boolean {
  if (value.k === 'ref') return true
  if (value.k === 'tuple' || value.k === 'frozenset') return value.items.some(containsRef)
  return false
}

// A Heap object as compact text. Containers nest inline up to MAX_INLINE_DEPTH; deeper ones show as "…".
export function objectText(obj: HeapObj, heap: ReadonlyMap<number, HeapObj>, depth: number, chip: ChipText = CLASS_CHIP): string {
  if (obj.t === 'instance') return `<${obj.cls}>`
  const shown = (items: string[], truncated: number | undefined) =>
    truncated === undefined ? items : [...items, `…+${truncated}`]
  if (depth >= MAX_INLINE_DEPTH) {
    if (obj.t === 'dict' || obj.t === 'set') return '{…}'
    return obj.t === 'deque' ? 'deque([…])' : '[…]'
  }
  if (obj.t === 'dict') {
    const entries = obj.entries.map(
      ([k, v]) => `${inlineText(k, heap, depth + 1, chip)}: ${inlineText(v, heap, depth + 1, chip)}`,
    )
    return `{${shown(entries, obj.truncated).join(', ')}}`
  }
  const items = shown(
    obj.items.map((v) => inlineText(v, heap, depth + 1, chip)),
    obj.truncated,
  )
  if (obj.t === 'set') return items.length === 0 ? 'set()' : `{${items.join(', ')}}`
  if (obj.t === 'deque') return `deque([${items.join(', ')}])`
  return `[${items.join(', ')}]`
}

// A Value as text; a reference shows its object inline (containers) or its Chip text (instances). A tuple that holds a
// reference is written out, so `(node, 1)` reads as `(9, 1)` instead of `(…, 1)`.
export function inlineText(value: Value, heap: ReadonlyMap<number, HeapObj>, depth: number, chip: ChipText = CLASS_CHIP): string {
  if (value.k === 'ref') {
    const obj = heap.get(value.id)
    if (!obj) return '<not recorded>'
    return obj.t === 'instance' ? chip(value.id, obj) : objectText(obj, heap, depth, chip)
  }
  if (value.k === 'tuple' && containsRef(value)) {
    const items = value.items.map((item) => inlineText(item, heap, depth, chip))
    if (value.truncated !== undefined) items.push(`…+${value.truncated}`)
    if (items.length === 0) return '()'
    if (items.length === 1 && value.truncated === undefined) return `(${items[0]},)`
    return `(${items.join(', ')})`
  }
  return formatValue(value)
}

// A Value drawn at `level` (the Card's own container is level 0): a container at a level up to MAX_NESTED_LEVEL is a
// mini View, deeper ones are text. An instance is a Chip (ticket 17), and a tuple holding a reference is a tuple of
// Inline items.
export function inlineAt(value: Value, heap: ReadonlyMap<number, HeapObj>, level: number, chip: ChipText = CLASS_CHIP): Inline {
  if (value.k === 'tuple' && containsRef(value)) {
    return { kind: 'tuple', items: value.items.map((item) => inlineAt(item, heap, level + 1, chip)), more: value.truncated ?? 0 }
  }
  if (value.k !== 'ref') return { kind: 'text', text: formatValue(value) }
  const obj = heap.get(value.id)
  if (!obj) return { kind: 'text', text: '<not recorded>' }
  if (obj.t === 'instance') return { kind: 'chip', id: value.id, text: chip(value.id, obj) }
  if (level > MAX_NESTED_LEVEL) return { kind: 'text', text: objectText(obj, heap, MAX_INLINE_DEPTH, chip) }
  const more = obj.truncated ?? 0
  if (obj.t === 'dict') {
    const entries = obj.entries.map(([k, v]) => ({
      key: inlineText(k, heap, MAX_INLINE_DEPTH, chip),
      value: inlineAt(v, heap, level + 1, chip),
    }))
    return { kind: 'map', entries, more }
  }
  return { kind: 'seq', type: obj.t, items: obj.items.map((v) => inlineAt(v, heap, level + 1, chip)), more }
}

// A linked list node as text: its values that are not links (ticket 15). Several values show as name=value.
export function nodeText(obj: HeapObj, heap: ReadonlyMap<number, HeapObj>, chain: string | undefined, chip: ChipText = CLASS_CHIP): string {
  if (obj.t !== 'instance') return objectText(obj, heap, 0, chip)
  const values = nodeValueAttrs(obj, heap, chain)
  if (values.length === 0) return obj.cls
  if (values.length === 1) return inlineText(values[0][1], heap, 1, chip)
  return values.map(([name, value]) => `${name}=${inlineText(value, heap, 1, chip)}`).join(' ')
}

// The text of a tree node: its values that are not children and not `parent`, as a linked list node shows its values
// (ticket 15). A trie node names each value (`is_word=True`), since a bare boolean says nothing about the node.
export function treeNodeText(obj: Instance, slots: NodeSlots, heap: ReadonlyMap<number, HeapObj>, chip: ChipText = CLASS_CHIP): string {
  const values = Object.entries(obj.attrs).filter(([name, value]) => {
    const target = value.k === 'ref' ? heap.get(value.id) : undefined
    return !slots.slots.includes(name) && name !== PARENT && target?.t !== 'instance'
  })
  if (values.length === 0) return obj.cls
  if (slots.kind === 'trie' || values.length > 1) {
    return values.map(([name, value]) => `${name}=${inlineText(value, heap, 1, chip)}`).join(' ')
  }
  return inlineText(values[0][1], heap, 1, chip)
}

// The text of a node of a graph (ticket 52): a tree node by its values (treeNodeText), else its values that are not
// references, as a linked list node shows them, so that a neighbours list is not drawn inside the vertex.
export function graphNodeText(obj: HeapObj, heap: ReadonlyMap<number, HeapObj>, facts: TreeFacts, chip: ChipText = CLASS_CHIP): string {
  if (obj.t !== 'instance') return objectText(obj, heap, 0, chip)
  const slots = nodeSlotsOf(obj, { heap, classes: facts.classes, handleClasses: facts.handleClasses })
  if (slots !== null) return treeNodeText(obj, slots, heap, chip)
  const plain = Object.fromEntries(Object.entries(obj.attrs).filter(([, value]) => value.k !== 'ref'))
  return nodeText({ t: 'instance', cls: obj.cls, attrs: plain }, heap, undefined, chip)
}

// The Chip text of an instance that is no node (ticket 71): its class and its plain values, as Python prints a dataclass but
// without the names, `Task(1, 'plan')`, so a list or heap of records shows what orders it. Values that refer to other objects
// are left out; at most three are shown, then `…`. With no plain value it stays `<Task>`.
const RECORD_CHIP_VALUES = 3

export function recordChipText(obj: HeapObj, heap: ReadonlyMap<number, HeapObj>): string {
  if (obj.t !== 'instance') return objectText(obj, heap, 0)
  const values = Object.values(obj.attrs).filter((value) => value.k !== 'ref')
  if (values.length === 0) return `<${obj.cls}>`
  const shown = values.slice(0, RECORD_CHIP_VALUES).map((value) => inlineText(value, heap, 1))
  if (values.length > RECORD_CHIP_VALUES) shown.push('…')
  return `${obj.cls}(${shown.join(', ')})`
}

// The Chip text of every node, for one Step (ticket 17). A tree node shows as a tree node, a list node as a list node,
// a graph node as a graph vertex (ticket 52), and any other instance as its class and plain values (ticket 71). The Trace-wide facts (tree classes, list
// node classes, graph node classes) are passed in, so the text of a node does not depend on the Step it is drawn at,
// beyond its values.
export function chipTextAt(
  heap: ReadonlyMap<number, HeapObj>,
  facts: TreeFacts & { readonly linkClasses: ReadonlySet<string>; readonly graphClasses?: ReadonlySet<string> },
): ChipText {
  const memo = new Map<number, string>()
  let chains: ReadonlyMap<string, string> | null = null
  const ctx: TreeContext = { heap, classes: facts.classes, handleClasses: facts.handleClasses }
  return (id, obj) => {
    const known = memo.get(id)
    if (known !== undefined) return known
    let text: string
    const slots = nodeSlotsOf(obj, ctx)
    if (slots !== null) {
      text = treeNodeText(obj, slots, heap)
    } else if (facts.linkClasses.has(obj.cls) || isLinkNode(obj, heap)) {
      chains ??= chainNamesOf([...heap.keys()], heap)
      text = nodeText(obj, heap, chains.get(obj.cls))
    } else if (facts.graphClasses?.has(obj.cls)) {
      text = graphNodeText(obj, heap, facts)
    } else {
      text = recordChipText(obj, heap)
    }
    memo.set(id, text)
    return text
  }
}
