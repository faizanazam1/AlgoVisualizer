// Connects swipes on the page to the store (ticket 28; DESIGN.md section 10). Only one-finger touches count: a second finger
// cancels the swipe. The mapping and the rules about which touches to ignore are in swipe.ts.
import { useEffect, type Dispatch } from 'react'
import type { Action } from '../app/store'
import { ignoresSwipe, swipeAction, type TouchPoint } from './swipe'

export function useSwipeSteps(dispatch: Dispatch<Action>): void {
  useEffect(() => {
    let start: TouchPoint | null = null
    const onTouchStart = (event: TouchEvent) => {
      const touch = event.touches.length === 1 ? event.touches[0] : null
      const element = event.target instanceof Element ? event.target : null
      start = touch && !ignoresSwipe(element) ? { x: touch.clientX, y: touch.clientY, t: event.timeStamp } : null
    }
    const onTouchEnd = (event: TouchEvent) => {
      const from = start
      start = null
      if (!from || event.changedTouches.length !== 1) return
      const touch = event.changedTouches[0]
      const action = swipeAction(from, { x: touch.clientX, y: touch.clientY, t: event.timeStamp })
      if (action) dispatch(action)
    }
    const onCancel = () => {
      start = null
    }
    window.addEventListener('touchstart', onTouchStart, { passive: true })
    window.addEventListener('touchend', onTouchEnd, { passive: true })
    window.addEventListener('touchcancel', onCancel, { passive: true })
    return () => {
      window.removeEventListener('touchstart', onTouchStart)
      window.removeEventListener('touchend', onTouchEnd)
      window.removeEventListener('touchcancel', onCancel)
    }
  }, [dispatch])
}
