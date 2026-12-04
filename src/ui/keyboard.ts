// Keyboard shortcuts (DESIGN.md section 10; ticket 08). Pure mapping from a key press to a store action.
// The caller ignores key presses that go to text entry, and Space on a focused button (it clicks that button).
import type { Action } from '../app/store'

export interface KeyPress {
  key: string
  shiftKey: boolean
  altKey: boolean
  ctrlKey: boolean
  metaKey: boolean
}

export function keyboardAction(press: KeyPress): Action | null {
  if (press.altKey || press.ctrlKey || press.metaKey) return null
  if (press.key === 'ArrowLeft') {
    return press.shiftKey ? { type: 'stepOver', direction: 'back' } : { type: 'stepBy', direction: 'back' }
  }
  if (press.key === 'ArrowRight') {
    return press.shiftKey ? { type: 'stepOver', direction: 'forward' } : { type: 'stepBy', direction: 'forward' }
  }
  if (press.key === ' ' && !press.shiftKey) return { type: 'playToggled' }
  return null
}

// A focused button takes Space as its own click (Play, Pin, a Card's change buttons), so the page does not handle it.
export function isButton(target: EventTarget | null): boolean {
  if (!target || typeof (target as Element).closest !== 'function') return false
  return (target as Element).closest('button, [role="button"]') !== null
}

// Key presses that belong to a text field (the editor, a text input or a range input) are left alone.
export function isTextEntry(target: EventTarget | null): boolean {
  if (!target || typeof (target as Element).closest !== 'function') return false
  return (target as Element).closest('.cm-editor, input, textarea, select, [contenteditable="true"]') !== null
}
