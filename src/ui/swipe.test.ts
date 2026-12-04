// Swipe to step (ticket 28): the mapping from a touch to a store action, and the touches that keep their own gesture.
import { describe, expect, it } from 'vitest'
import { ignoresSwipe, SWIPE_MAX_MS, SWIPE_MIN_PX, swipeAction, type TouchPoint } from './swipe'

const at = (x: number, y: number, t = 0): TouchPoint => ({ x, y, t })

describe('swipeAction', () => {
  it('a swipe left steps forward, and a swipe right steps back', () => {
    expect(swipeAction(at(300, 200), at(200, 205, 100))).toEqual({ type: 'stepBy', direction: 'forward' })
    expect(swipeAction(at(100, 200), at(220, 190, 100))).toEqual({ type: 'stepBy', direction: 'back' })
  })

  it('a short move is a tap, not a swipe', () => {
    expect(swipeAction(at(100, 200), at(100 + SWIPE_MIN_PX - 1, 200, 100))).toBeNull()
    expect(swipeAction(at(100, 200), at(100 + SWIPE_MIN_PX, 200, 100))).toEqual({ type: 'stepBy', direction: 'back' })
  })

  it('a mostly vertical move is a scroll, not a swipe', () => {
    expect(swipeAction(at(100, 100), at(160, 260, 100))).toBeNull()
    // Sideways enough: the horizontal move is at least twice the vertical one.
    expect(swipeAction(at(100, 100), at(180, 120, 100))).toEqual({ type: 'stepBy', direction: 'back' })
    expect(swipeAction(at(100, 100), at(180, 150, 100))).toBeNull()
  })

  it('a slow drag is not a swipe', () => {
    expect(swipeAction(at(300, 200, 0), at(100, 200, SWIPE_MAX_MS + 1))).toBeNull()
    expect(swipeAction(at(300, 200, 0), at(100, 200, SWIPE_MAX_MS))).toEqual({ type: 'stepBy', direction: 'forward' })
  })
})

describe('ignoresSwipe', () => {
  // A stand-in for an element: `closest` finds the ancestor kinds listed in `within`.
  const inside = (...within: string[]) => ({
    closest: (selector: string) => (selector.split(', ').some((part) => within.includes(part.trim())) ? {} : null),
  })

  it('leaves editor, form control and no-swipe touches to their own gesture', () => {
    expect(ignoresSwipe(inside('.cm-editor'))).toBe(true)
    expect(ignoresSwipe(inside('input'))).toBe(true)
    expect(ignoresSwipe(inside('[data-no-swipe]'))).toBe(true)
  })

  it('takes touches on the Cards, the Value strip and the bare page', () => {
    expect(ignoresSwipe(inside('[data-testid="value-strip"]'))).toBe(false)
    expect(ignoresSwipe(null)).toBe(false)
    expect(ignoresSwipe({})).toBe(false)
  })
})
