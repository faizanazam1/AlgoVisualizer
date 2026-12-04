// Swipe to step (DESIGN.md section 10, D45; ticket 28). Pure: it maps the start and end of a one-finger touch to a store
// action, and says which touches a swipe must leave alone. The React hook in useSwipeSteps.ts feeds it the events.
import type { Action } from '../app/store'

// A touch point: where, and when (ms, on the event clock).
export interface TouchPoint {
  readonly x: number
  readonly y: number
  readonly t: number
}

// A swipe must travel this far, this fast, and mostly sideways, so that a scroll or a tap is not a step.
export const SWIPE_MIN_PX = 48
export const SWIPE_MAX_MS = 600
export const SWIPE_DOMINANCE = 2

// Swipe left steps forward (the content moves on, as a page does); swipe right steps back. Null when the touch is not a
// swipe.
export function swipeAction(start: TouchPoint, end: TouchPoint): Action | null {
  if (end.t - start.t > SWIPE_MAX_MS) return null
  const dx = end.x - start.x
  const dy = end.y - start.y
  if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < SWIPE_DOMINANCE * Math.abs(dy)) return null
  return { type: 'stepBy', direction: dx < 0 ? 'forward' : 'back' }
}

// A touch that starts on one of these keeps its own gesture: text selection in the editor, form controls, and a Card or
// tree that scrolls sideways (marked data-no-swipe).
export const SWIPE_IGNORED = '.cm-editor, input, select, textarea, [contenteditable="true"], [data-no-swipe]'

// Whether a touch that starts on `target` is left to that element. `closest` is the DOM method; the caller passes the
// target's closest function (or null for a non-element target), so this stays pure.
export function ignoresSwipe(target: { closest?: (selector: string) => unknown } | null): boolean {
  if (!target || typeof target.closest !== 'function') return false
  return target.closest(SWIPE_IGNORED) !== null
}
