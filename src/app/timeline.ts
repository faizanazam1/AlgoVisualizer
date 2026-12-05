// Play, speeds and animation timing (DESIGN.md sections 10 and 18; ticket 24; D15, D41, D44). Pure: the timer that
// fires the ticks lives in the React layer (useApp), and the reducer only handles `tick`.
import { TRANSITION_MS } from '../structures/layout'

export const SPEEDS = [0.5, 1, 2, 4] as const
export type Speed = (typeof SPEEDS)[number]
export const DEFAULT_SPEED: Speed = 1

// The Step interval at 1× (decided in ticket 24; the spec gives only the ratio between speeds). Ticket 83 (D110) slowed the
// base speed to 0.7× the old one, so 500 ms became 500 / 0.7, rounded.
export const BASE_STEP_MS = 714

// While playing, a Card's transition takes this share of the Step interval, so it lands before the next Step.
export const PLAY_TRANSITION_SHARE = 0.8

// How the current Step was reached. A scrub (dragging the scrubber) never animates; a play tick animates for 80% of
// the Step interval; any other step animates for TRANSITION_MS.
export type Motion = 'scrub' | 'step' | 'play'

export function stepIntervalMs(speed: Speed): number {
  return BASE_STEP_MS / speed
}

// The Card transition duration for a move. A move requested while the previous animation is still running jumps to
// the end state (`interrupted`), so the duration is 0.
export function transitionMs(motion: Motion, speed: Speed, interrupted: boolean): number {
  if (motion === 'scrub' || interrupted) return 0
  if (motion === 'play') return Math.round(PLAY_TRANSITION_SHARE * stepIntervalMs(speed))
  return TRANSITION_MS
}

// The first Step after `k` whose line is `line` (the next time that line runs), or null when it never runs again.
export function nextLineStep(steps: readonly { readonly line: number }[], k: number, line: number): number | null {
  for (let j = k + 1; j < steps.length; j++) if (steps[j].line === line) return j
  return null
}

export function isSpeed(value: number): value is Speed {
  return (SPEEDS as readonly number[]).includes(value)
}
