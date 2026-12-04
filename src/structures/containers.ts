// Sizes of the container Views: stack, queue, set and hash map (DESIGN.md sections 6, 7 and 10; ticket 14). Pure numbers
// in CSS pixels, like layout.ts, which they extend: the Views draw with these constants, so a Card's size is worked out
// once over the Trace and never changes while the user scrubs. Items are fixed boxes; a nested container inside one
// is drawn on one row and scrolls, so the size does not depend on what the nesting holds.
import type { HeapObj } from '../trace/types'
import { ROW_GAP } from './layout'

export const ITEM_HEIGHT = 40 // one stack item, one hash map row, one queue or set cell's box
export const ITEM_GAP = 6 // between stack items and hash map rows
export const STACK_WIDTH = 160 // a stack column (its items are this wide)
export const QUEUE_CELL_WIDTH = 72 // a queue or set cell with its gap
export const LABEL_HEIGHT = 16 // the "front" and "back" labels under a queue cell
export const HASH_KEY_WIDTH = 120
export const HASH_VALUE_WIDTH = 200
export const HASH_GAP = 8 // between the key and the value of a hash map row

// Whether a Heap object is a sequence a stack or queue can show: a list or a deque.
export function isSequence(obj: HeapObj): boolean {
  return obj.t === 'list' || obj.t === 'deque'
}

// The number of entries a Heap object draws: its items or dict entries, plus one marker when some were dropped
// (DESIGN.md section 9). A set or dict has no ghost cell, unlike an array.
export function itemCount(obj: HeapObj): number {
  if (obj.t === 'instance') return 0
  const entries = obj.t === 'dict' ? obj.entries.length : obj.items.length
  return entries + (obj.truncated !== undefined ? 1 : 0)
}

const EMPTY_LINE = 1 // an empty container shows one placeholder row

// The content size of a stack View: one column of items per root, one above the other.
export function stackSize(counts: readonly number[]): { width: number; height: number } {
  if (counts.length === 0) return { width: 0, height: 0 }
  const rows = counts.reduce((sum, n) => sum + Math.max(n, EMPTY_LINE), 0)
  return {
    width: STACK_WIDTH,
    height: rows * ITEM_HEIGHT + (rows - 1) * ITEM_GAP + (counts.length - 1) * ROW_GAP,
  }
}

// The content size of a queue or set View: one horizontal row of cells per root, one above the other.
export function rowsSize(counts: readonly number[]): { width: number; height: number } {
  if (counts.length === 0) return { width: 0, height: 0 }
  const width = Math.max(...counts.map((n) => Math.max(n, EMPTY_LINE) * QUEUE_CELL_WIDTH))
  return {
    width,
    height: counts.length * (ITEM_HEIGHT + LABEL_HEIGHT) + (counts.length - 1) * ROW_GAP,
  }
}

// A set row is drawn with its two braces and the gap on either side of each item and brace (SetView.tsx). The braces are
// about 9 px wide in the UI font, so the row is widened by this much; without it the last cell wraps onto a second line,
// which the Card does not have room for (ticket 53, D75).
const SET_BRACE_WIDTH = 12
const SET_ROW_GAP = 8
export const SET_ROW_FRAME = 2 * SET_BRACE_WIDTH + 2 * SET_ROW_GAP

// The content size of a set View: the queue's rows, each wide enough for its braces and gaps.
export function setSize(counts: readonly number[]): { width: number; height: number } {
  const size = rowsSize(counts)
  return counts.length === 0 ? size : { ...size, width: size.width + SET_ROW_FRAME }
}

// The content size of a hash map View: one key and value table per root, one above the other.
export function hashSize(counts: readonly number[]): { width: number; height: number } {
  if (counts.length === 0) return { width: 0, height: 0 }
  const rows = counts.reduce((sum, n) => sum + Math.max(n, EMPTY_LINE), 0)
  return {
    width: HASH_KEY_WIDTH + HASH_GAP + HASH_VALUE_WIDTH,
    height: rows * ITEM_HEIGHT + (rows - 1) * ITEM_GAP + (counts.length - 1) * ROW_GAP,
  }
}
