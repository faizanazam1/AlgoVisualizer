// The record View (DESIGN.md sections 6 and 7; D36; ticket 16): a table of attributes for an instance that is neither a
// list node nor a tree node, such as a dataclass, a `__slots__` class or an `LRUCache`-style class. Pure: the fit rule
// and the size of the tables. The tables are drawn by views/RecordView.tsx, and cards.ts fills them in.
import type { HeapObj } from '../trace/types'
import { NO_SIZE, type Size } from './layout'

export const RECORD_WIDTH = 360
export const RECORD_ROW_HEIGHT = 24
export const RECORD_GAP = 8
export const RECORD_TABLE_BORDER = 2

// A Structure can be drawn as records when every entry point is an instance; containers it owns are drawn inside the
// tables (their attributes hold them inline, D28).
export function holdsAsRecord(roots: readonly HeapObj[]): boolean {
  return roots.length > 0 && roots.every((obj) => obj.t === 'instance')
}

// The content size of the record View: one table per instance, each with a title row and a row per attribute (or one
// row when it has none). `attrCounts` holds the attribute count of each instance, in order.
export function recordSize(attrCounts: readonly number[]): Size {
  if (attrCounts.length === 0) return NO_SIZE
  const rows = attrCounts.reduce((sum, count) => sum + 1 + Math.max(count, 1), 0)
  // Each table's collapsed border (under its title row) takes 2 px more than its rows (ticket 53, D75).
  return { width: RECORD_WIDTH, height: rows * RECORD_ROW_HEIGHT + attrCounts.length * RECORD_TABLE_BORDER + (attrCounts.length - 1) * RECORD_GAP }
}
