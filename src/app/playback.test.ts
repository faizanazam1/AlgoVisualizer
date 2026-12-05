// Play, speeds, run to line and change jumps through the app store (ticket 24). Play runs on fake timers: the React
// layer schedules one `tick` per Step interval (useApp), and `playFor` does the same here against the reducer.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadFixture, openTrace } from '../testing/fixtures'
import { selectScene } from './scene'
import { initialState, reducer, type AppState } from './store'
import { stepIntervalMs, type Speed } from './timeline'
import { keyboardAction } from '../ui/keyboard'

// Plays from `state` for `ms`: schedules a tick every Step interval while playing, as the React layer does.
function playFor(state: AppState, ms: number): AppState {
  // Each call plays from its own start: timers left by an earlier call are dropped.
  vi.clearAllTimers()
  let at = state
  const schedule = (): void => {
    if (!at.play.playing) return
    setTimeout(() => {
      at = reducer(at, { type: 'tick' })
      schedule()
    }, stepIntervalMs(at.play.speed))
  }
  schedule()
  vi.advanceTimersByTime(ms)
  return at
}

const press = (state: AppState, action: Parameters<typeof reducer>[1]) => reducer(state, action)

describe('play and pause', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('Play starts from the current Step and Pause stops it; Space toggles play', () => {
    const start = press(openTrace(loadFixture('nested_calls')), { type: 'jumpToStep', index: 2 })
    const playing = press(start, { type: 'playToggled' })
    expect(playing.play.playing).toBe(true)
    expect(press(playing, { type: 'playToggled' }).play.playing).toBe(false)
    expect(keyboardAction({ key: ' ', shiftKey: false, altKey: false, ctrlKey: false, metaKey: false })).toEqual({
      type: 'playToggled',
    })
  })

  it('plays one Step per interval: 714 ms at 1× (ticket 83)', () => {
    const playing = press(openTrace(loadFixture('nested_calls')), { type: 'playToggled' })
    const after = playFor(playing, 3 * 714 - 1)
    expect(after.step).toBe(2)
    expect(after.play.playing).toBe(true)
    expect(playFor(playing, 3 * 714).step).toBe(3)
  })

  it.each<[Speed, number]>([
    [0.5, 1428],
    [1, 714],
    [2, 357],
    [4, 178.5],
  ])('speed %s× ticks every %d ms', (speed, interval) => {
    const trace = openTrace(loadFixture('nested_calls'))
    const chosen = press(trace, { type: 'speedChosen', speed })
    const playing = press(chosen, { type: 'playToggled' })
    expect(playFor(playing, interval - 1).step).toBe(0)
    expect(playFor(playing, interval).step).toBe(1)
    expect(playFor(playing, interval * 3).step).toBe(3)
  })

  it('refuses speeds that are not offered, and keeps the speed across play and pause', () => {
    const trace = openTrace(loadFixture('nested_calls'))
    expect(press(trace, { type: 'speedChosen', speed: 3 })).toBe(trace)
    const fast = press(trace, { type: 'speedChosen', speed: 4 })
    const playing = press(fast, { type: 'playToggled' })
    expect(press(playing, { type: 'playToggled' }).play.speed).toBe(4)
  })

  it('stops at the last Step and reports that it is no longer playing', () => {
    const playing = press(openTrace(loadFixture('nested_calls')), { type: 'playToggled' })
    const done = playFor(playing, 714 * 20)
    expect(done.step).toBe(11)
    expect(done.play.playing).toBe(false)
    expect(selectScene(done).play).toMatchObject({ playing: false, canPlay: true })
  })

  it('Play from the last Step starts again from the first', () => {
    const atEnd = press(openTrace(loadFixture('nested_calls')), { type: 'jumpToStep', index: 11 })
    const again = press(atEnd, { type: 'playToggled' })
    expect(again).toMatchObject({ step: 0, play: { playing: true } })
  })

  it('a step, a scrub or a change jump by hand pauses playback', () => {
    const playing = press(openTrace(loadFixture('nested_calls')), { type: 'playToggled' })
    expect(press(playing, { type: 'stepBy', direction: 'forward' }).play.playing).toBe(false)
    expect(press(playing, { type: 'stepOver', direction: 'forward' }).play.playing).toBe(false)
    expect(press(playing, { type: 'stepOut', direction: 'forward' }).play.playing).toBe(false)
    expect(press(playing, { type: 'jumpToStep', index: 5 }).play.playing).toBe(false)
  })

  it('a new run stops playback, and a store without Steps cannot play', () => {
    const playing = press(openTrace(loadFixture('nested_calls')), { type: 'playToggled' })
    expect(press(playing, { type: 'runRequested' }).play.playing).toBe(false)
    expect(press(initialState(), { type: 'playToggled' }).play.playing).toBe(false)
    const none = openTrace(loadFixture('syntax_error'))
    expect(press(none, { type: 'playToggled' })).toBe(none)
  })

  it('the Scene offers Play only with Steps, and shows Play or Pause', () => {
    const trace = openTrace(loadFixture('nested_calls'))
    expect(selectScene(initialState()).play.canPlay).toBe(false)
    const playing = press(trace, { type: 'playToggled' })
    expect(selectScene(playing).play).toMatchObject({ playing: true, canPlay: true, motion: 'step' })
  })
})

describe('run to line', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('plays forward and stops on the Step where that line next runs', () => {
    // nested_calls: line 2 first runs at Step 4, after Step 0 (line 1).
    const start = openTrace(loadFixture('nested_calls'))
    const running = press(start, { type: 'runToLine', line: 2 })
    expect(running.play).toMatchObject({ playing: true, until: 4 })
    const stopped = playFor(running, 714 * 10)
    expect(stopped.step).toBe(4)
    expect(stopped.play.playing).toBe(false)
    expect(stopped.play.until).toBeNull()
  })

  it('finds the next run of the line after the current Step, not the current one', () => {
    // From Step 4 (line 2), the next Step on line 2 is Step 5 (its return); from Step 5 it is Step 6.
    const at = press(openTrace(loadFixture('nested_calls')), { type: 'jumpToStep', index: 4 })
    expect(press(at, { type: 'runToLine', line: 2 }).play.until).toBe(5)
    const later = press(at, { type: 'jumpToStep', index: 5 })
    expect(press(later, { type: 'runToLine', line: 2 }).play.until).toBe(6)
  })

  it('plays to the end when the line never runs again', () => {
    const running = press(openTrace(loadFixture('nested_calls')), { type: 'runToLine', line: 99 })
    expect(running.play).toMatchObject({ playing: true, until: null })
    expect(playFor(running, 714 * 20).step).toBe(11)
  })

  it('does nothing from the last Step, without Steps, or on a Trace that no longer matches the code', () => {
    const last = press(openTrace(loadFixture('nested_calls')), { type: 'jumpToStep', index: 11 })
    expect(press(last, { type: 'runToLine', line: 2 })).toBe(last)
    const none = openTrace(loadFixture('syntax_error'))
    expect(press(none, { type: 'runToLine', line: 1 })).toBe(none)
    const trace = openTrace(loadFixture('nested_calls'))
    const stale = press(trace, { type: 'codeEdited', code: `${trace.code}# edited\n` })
    expect(press(stale, { type: 'runToLine', line: 2 })).toBe(stale)
    expect(selectScene(stale).play.canRunToLine).toBe(false)
  })

  it('keeps the chosen speed', () => {
    const fast = press(openTrace(loadFixture('nested_calls')), { type: 'speedChosen', speed: 2 })
    expect(press(fast, { type: 'runToLine', line: 2 }).play.speed).toBe(2)
  })
})

describe('change jumps', () => {
  // containers_stack: the list `check_brackets::stack` changes at Steps 6, 9, 12, 17 and 22.
  const KEY = 'check_brackets::stack'

  it('jumps to the previous and next Step where the Structure changed', () => {
    const at = press(openTrace(loadFixture('containers_stack')), { type: 'jumpToStep', index: 10 })
    const next = press(at, { type: 'changeJumped', key: KEY, direction: 'forward' })
    expect(next.step).toBe(12)
    expect(press(at, { type: 'changeJumped', key: KEY, direction: 'back' }).step).toBe(9)
  })

  it('a jump from a change Step goes to the neighbouring change, not the same one', () => {
    const at = press(openTrace(loadFixture('containers_stack')), { type: 'jumpToStep', index: 12 })
    expect(press(at, { type: 'changeJumped', key: KEY, direction: 'forward' }).step).toBe(17)
    expect(press(at, { type: 'changeJumped', key: KEY, direction: 'back' }).step).toBe(9)
  })

  it('does nothing past the last change or before the first one', () => {
    const last = press(openTrace(loadFixture('containers_stack')), { type: 'jumpToStep', index: 22 })
    expect(press(last, { type: 'changeJumped', key: KEY, direction: 'forward' })).toBe(last)
    expect(selectScene(last).canvas.cards.find((card) => card.key === KEY)?.changes).toEqual({
      back: true,
      forward: false,
    })
    const first = press(openTrace(loadFixture('containers_stack')), { type: 'jumpToStep', index: 6 })
    expect(press(first, { type: 'changeJumped', key: KEY, direction: 'back' })).toBe(first)
  })

  it('a change jump pauses playback and is a step, so it animates', () => {
    const at = press(openTrace(loadFixture('containers_stack')), { type: 'jumpToStep', index: 10 })
    const jumped = press(at, { type: 'changeJumped', key: KEY, direction: 'forward' })
    expect(jumped).toMatchObject({ motion: 'step', play: { playing: false } })
  })

  it('an unknown Structure key has no change to jump to', () => {
    const at = press(openTrace(loadFixture('containers_stack')), { type: 'jumpToStep', index: 10 })
    expect(press(at, { type: 'changeJumped', key: 'nope::nothing', direction: 'forward' })).toBe(at)
  })
})

describe('animation motion', () => {
  it('scrubbing is recorded as a scrub, and stepping as a step', () => {
    const trace = openTrace(loadFixture('nested_calls'))
    expect(press(trace, { type: 'jumpToStep', index: 3 }).motion).toBe('scrub')
    expect(press(trace, { type: 'stepBy', direction: 'forward' }).motion).toBe('step')
  })
})
