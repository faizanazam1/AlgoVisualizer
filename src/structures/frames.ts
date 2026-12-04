// The Selected Frame and the Frame preview (DESIGN.md sections 5 and 10; D27, D61; ticket 18). Pure: it picks a Frame of
// the Step's stack, and it shows a value as text for the call stack and the recursion tree. Nothing here runs user code.
//
// A Frame keeps its id for the whole call, so the user's choice (a Frame id) survives every Step in which that Frame is
// still on the stack. A chosen Frame that has returned is no longer on the stack, and the innermost Frame is selected then.
import { formatValue } from '../app/format'
import type { Frame, HeapObj, Value } from '../trace/types'

// The Frame whose variables are drawn: the chosen one when it is on the stack at this Step, otherwise the innermost.
export function selectedFrameOf(frames: readonly Frame[], chosen: number | null): Frame {
  const found = chosen === null ? undefined : frames.find((frame) => frame.id === chosen)
  return found ?? frames[frames.length - 1]
}

// The module Frame of a stack: the `<module>` Frame, whose locals are the globals (D77). Undefined when it is not on the stack.
export function moduleFrameOf(frames: readonly Frame[]): Frame | undefined {
  return frames.find((frame) => frame.func === '<module>')
}

// The Frame whose Labels are previewed (faded) while the pointer is on it: the hovered Frame, when it is on the stack and is
// not the Selected Frame. Null when there is nothing to preview.
export function previewedFrameOf(frames: readonly Frame[], selected: Frame, hovered: number | null): Frame | null {
  if (hovered === null || hovered === selected.id) return null
  return frames.find((frame) => frame.id === hovered) ?? null
}

// How a value shows in the call stack and the recursion tree: inline values as Python-like text, and a reference as its
// class (`<ListNode>`), since the object's contents are drawn on the canvas.
export function argumentText(value: Value, heap: ReadonlyMap<number, HeapObj>): string {
  if (value.k !== 'ref') return formatValue(value)
  const obj = heap.get(value.id)
  if (!obj) return '<not recorded>'
  if (obj.t === 'instance') return `<${obj.cls}>`
  if (obj.t === 'dict') return `<${obj.cls ?? 'dict'}>`
  return `<${obj.t}>`
}
