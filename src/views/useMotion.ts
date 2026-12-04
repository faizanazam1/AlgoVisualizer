// Node motion in the Views (DESIGN.md section 10, D44; ticket 61). A View hands over where its nodes go at this Step and
// draws them, and their edges and arrows, from the places this hook returns: every frame of the motion it renders again,
// so an arrow is always drawn from the same in-between places as its nodes. The duration comes from the canvas (250 ms
// for a step, 80% of the interval while playing, 0 for a scrub or a Step that interrupts a motion).
import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { isDone, positionsAt, retarget, samePlaces, type Point, type Tween } from '../structures/motion'

// The motion duration for the current Step, in ms. Without a provider nothing moves (a View drawn on its own).
export const MotionMs = createContext(0)

const clock = () => performance.now()

export function useMotion<K>(targets: ReadonlyMap<K, Point>): ReadonlyMap<K, Point> {
  const ms = useContext(MotionMs)
  const tween = useRef<Tween<K> | null>(null)
  // A new motion only when the places change, so a render for any other reason (a hover) leaves the motion running.
  if (tween.current === null || !samePlaces(tween.current.to, targets)) tween.current = retarget(tween.current, targets, clock(), ms)
  const current = tween.current
  const [, setFrame] = useState(0)
  useEffect(() => {
    if (isDone(current, clock())) return
    let id = requestAnimationFrame(function frame() {
      setFrame((n) => n + 1)
      if (!isDone(current, clock())) id = requestAnimationFrame(frame)
    })
    return () => cancelAnimationFrame(id)
  }, [current])
  return positionsAt(current, clock())
}
