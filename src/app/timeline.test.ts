import { describe, expect, it } from 'vitest'
import { TRANSITION_MS } from '../structures/layout'
import { BASE_STEP_MS, SPEEDS, isSpeed, nextLineStep, stepIntervalMs, transitionMs } from './timeline'

describe('timing', () => {
  // Ticket 83 (D110): the base speed is 0.7× the old one, so the old 500 ms and 250 ms are divided by 0.7.
  it('a Step interval is 714 ms at 1× and scales with the speed', () => {
    expect(BASE_STEP_MS).toBe(714)
    expect(SPEEDS.map((speed) => stepIntervalMs(speed))).toEqual([1428, 714, 357, 178.5])
  })

  it('a step takes 357 ms, and a play tick 80% of the Step interval', () => {
    expect(TRANSITION_MS).toBe(357)
    expect(transitionMs('step', 1, false)).toBe(357)
    expect(transitionMs('play', 1, false)).toBe(571)
    expect(transitionMs('play', 4, false)).toBe(143)
    expect(transitionMs('play', 0.5, false)).toBe(1142)
  })

  it('a scrub never animates, and a step that interrupts an animation jumps to the end state', () => {
    expect(transitionMs('scrub', 1, false)).toBe(0)
    expect(transitionMs('step', 1, true)).toBe(0)
    expect(transitionMs('play', 2, true)).toBe(0)
  })

  it('only the offered speeds are speeds', () => {
    expect([0.5, 1, 2, 4].every(isSpeed)).toBe(true)
    expect(isSpeed(3)).toBe(false)
    expect(isSpeed(0)).toBe(false)
  })
})

describe('nextLineStep', () => {
  const steps = [{ line: 1 }, { line: 2 }, { line: 2 }, { line: 5 }]

  it('finds the next Step on the line after the current one', () => {
    expect(nextLineStep(steps, 0, 2)).toBe(1)
    expect(nextLineStep(steps, 1, 2)).toBe(2)
    expect(nextLineStep(steps, 2, 5)).toBe(3)
  })

  it('is null when the line does not run again', () => {
    expect(nextLineStep(steps, 0, 9)).toBeNull()
    expect(nextLineStep(steps, 3, 5)).toBeNull()
  })
})
