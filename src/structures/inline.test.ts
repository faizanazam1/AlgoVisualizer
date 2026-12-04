// Chip text and inline values (DESIGN.md sections 5 and 10; ticket 17): a node is a Chip whose text is the node's value,
// worked out by the node rules of the tree and list Views. Hand-built heaps keep these rules readable.
import { describe, expect, it } from 'vitest'
import type { HeapObj, Value } from '../trace/types'
import { CLASS_CHIP, chipTextAt, inlineAt, inlineText } from './inline'

const ref = (id: number): Value => ({ k: 'ref', id })
const int = (v: number): Value => ({ k: 'prim', v })
const NONE: Value = { k: 'prim', v: null }

// A binary tree node: val, left and right (ids 1 and 2 are children of 1).
const treeNode = (val: number, left: Value = NONE, right: Value = NONE): HeapObj => ({
  t: 'instance',
  cls: 'TreeNode',
  attrs: { val: int(val), left, right },
})
const link = (val: number, next: Value = NONE): HeapObj => ({ t: 'instance', cls: 'Link', attrs: { val: int(val), next } })

const heap = new Map<number, HeapObj>([
  [1, treeNode(1, ref(2), ref(3))],
  [2, treeNode(2)],
  [3, treeNode(3)],
  [4, link(7, ref(5))],
  [5, link(8)],
  [6, { t: 'instance', cls: 'Thing', attrs: { size: int(1) } }],
])
const facts = { classes: new Map(), handleClasses: new Set<string>(), linkClasses: new Set(['Link']) }

describe('chip text: a node shows its value, as in its own View', () => {
  const chip = chipTextAt(heap, facts)

  it('a tree node shows its value; its None children are not values', () => {
    expect(chip(1, heap.get(1) as never)).toBe('1')
    expect(chip(2, heap.get(2) as never)).toBe('2')
  })

  it('a list node shows its value and not its next link', () => {
    expect(chip(4, heap.get(4) as never)).toBe('7')
    expect(chip(5, heap.get(5) as never)).toBe('8')
  })

  it('an instance that is neither shows its class and plain values (ticket 71)', () => {
    expect(chip(6, heap.get(6) as never)).toBe('Thing(1)')
  })

  it('a node with no value shows its class', () => {
    const empty = chipTextAt(new Map([[7, { t: 'instance', cls: 'Link', attrs: { next: NONE } }]]), facts)
    expect(empty(7, { t: 'instance', cls: 'Link', attrs: { next: NONE } })).toBe('Link')
  })
})

describe('inline values: references and tuples', () => {
  const chip = chipTextAt(heap, facts)

  it('an instance reference is a chip carrying its id and text', () => {
    expect(inlineAt(ref(1), heap, 1, chip)).toEqual({ kind: 'chip', id: 1, text: '1' })
  })

  it('a tuple holding a reference is drawn item by item, so (node, depth) keeps its node as a chip', () => {
    const pair: Value = { k: 'tuple', items: [ref(3), int(1)] }
    expect(inlineAt(pair, heap, 1, chip)).toEqual({
      kind: 'tuple',
      items: [
        { kind: 'chip', id: 3, text: '3' },
        { kind: 'text', text: '1' },
      ],
      more: 0,
    })
  })

  it('a tuple with no reference stays plain text', () => {
    expect(inlineAt({ k: 'tuple', items: [int(1), int(2)] }, heap, 1, chip)).toEqual({ kind: 'text', text: '(1, 2)' })
  })

  it('as text, a tuple holding a node shows the node, not an ellipsis', () => {
    expect(inlineText({ k: 'tuple', items: [ref(3), int(1)] }, heap, 0, chip)).toBe('(3, 1)')
  })

  it('without a chip text, a node shows its class, as before ticket 17', () => {
    expect(inlineAt(ref(1), heap, 1)).toEqual({ kind: 'chip', id: 1, text: '<TreeNode>' })
    expect(inlineText(ref(1), heap, 0, CLASS_CHIP)).toBe('<TreeNode>')
  })
})
