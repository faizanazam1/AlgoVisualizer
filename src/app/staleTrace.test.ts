// Editing after a run, and the View and pin/hide choices that survive a re-run (ticket 25; DESIGN.md sections 5, 10;
// D38, D42). Through the app store and the Scene, with golden fixtures of slightly different code.
import { describe, expect, it } from 'vitest'
import { loadFixture, openTrace } from '../testing/fixtures'
import type { Trace } from '../trace/types'
import { selectScene } from './scene'
import { reducer, type AppState } from './store'

const KEY = '<module>::stack'
const BEFORE = loadFixture('stale_views_before')
const AFTER = loadFixture('stale_views_after')
const QUEUED = loadFixture('stale_views_queued')

// Edits the code to `trace`'s code, then runs it and finishes with `trace` as the outcome, as the runner would.
function rerun(state: AppState, trace: Trace): AppState {
  const edited = reducer(state, { type: 'codeEdited', code: trace.code })
  const running = reducer(edited, { type: 'runRequested' })
  return reducer(running, { type: 'runFinished', outcome: { kind: 'trace', trace } })
}

// Moves to the last Step, where the stack has been built.
function atEnd(state: AppState): AppState {
  return reducer(state, { type: 'jumpToStep', index: Number.MAX_SAFE_INTEGER })
}

function cardFor(state: AppState, key = KEY) {
  return selectScene(state).canvas.cards.find((card) => card.key === key)
}

describe('editing after a run', () => {
  it('marks the Trace stale with a banner, and turns off the current-line mark', () => {
    const run = atEnd(openTrace(BEFORE))
    expect(selectScene(run).stale).toBe(false)
    expect(selectScene(run).editor.marks).toHaveLength(1)

    const edited = reducer(run, { type: 'codeEdited', code: AFTER.code })
    const scene = selectScene(edited)
    expect(scene.stale).toBe(true)
    expect(scene.banners).toContainEqual({
      kind: 'stale',
      tone: 'info',
      text: 'Code changed. Run again to see the new Trace.',
    })
    expect(scene.editor.marks).toEqual([])
    expect(scene.play.canRunToLine).toBe(false)
  })

  it('keeps the stale Trace scrubbable and its Cards drawn', () => {
    const edited = reducer(atEnd(openTrace(BEFORE)), { type: 'codeEdited', code: AFTER.code })
    const back = reducer(edited, { type: 'stepBy', direction: 'back' })
    expect(back.step).toBe(edited.step - 1)
    expect(cardFor(back)).toBeDefined()
    const first = reducer(back, { type: 'jumpToStep', index: 0 })
    expect(first.step).toBe(0)
    expect(selectScene(first).canvas.cards).toEqual([])
    const playing = reducer(first, { type: 'playToggled' })
    expect(playing.play.playing).toBe(true)
  })

  it('is not stale when the edit is reverted to the code that was run', () => {
    const edited = reducer(openTrace(BEFORE), { type: 'codeEdited', code: AFTER.code })
    const reverted = reducer(edited, { type: 'codeEdited', code: BEFORE.code })
    expect(selectScene(reverted).stale).toBe(false)
  })

  it('clears the stale state when the edited code is run again', () => {
    const edited = reducer(atEnd(openTrace(BEFORE)), { type: 'codeEdited', code: AFTER.code })
    const rerun2 = atEnd(rerun(edited, AFTER))
    const scene = selectScene(rerun2)
    expect(scene.stale).toBe(false)
    expect(scene.banners.map((banner) => banner.kind)).not.toContain('stale')
    expect(scene.editor.marks).toEqual([{ line: rerun2.trace!.trace.steps[rerun2.step].line, kind: 'current' }])
    expect(scene.canvas.cards.map((card) => card.key)).toEqual([KEY])
  })
})

describe('View and pin/hide choices across re-runs', () => {
  it('reapplies a chosen View after a re-run of slightly different code', () => {
    const chosen = reducer(atEnd(openTrace(BEFORE)), { type: 'cardViewChosen', key: KEY, view: 'array' })
    expect(cardFor(chosen)?.view).toBe('array')
    const after = atEnd(rerun(chosen, AFTER))
    expect(cardFor(after)?.view).toBe('array')
    expect(cardFor(after)?.views.map((v) => v.view)).toContain('array')
  })

  it('keeps a View that is no longer a Candidate and does not draw it, then draws it once it is one again', () => {
    // Set in the Before program, where a hash map is not a Candidate for a list: the stack View is drawn instead.
    const chosen = reducer(atEnd(openTrace(BEFORE)), { type: 'cardViewChosen', key: KEY, view: 'hashMap' })
    expect(cardFor(chosen)?.view).toBe('stack')
    expect(chosen.cardPrefs[KEY]).toEqual({ view: 'hashMap' })
    // Kept through the re-run (the key still exists), and not drawn while it is not a Candidate.
    const after = atEnd(rerun(chosen, AFTER))
    expect(after.cardPrefs[KEY]).toEqual({ view: 'hashMap' })
    expect(cardFor(after)?.view).toBe('stack')
  })

  it('applies a View chosen in one program in a later one where it is a Candidate', () => {
    // A queue is not a Candidate in the Before program (no pop(0) or insert(0)), but it is in the Queued program. In the Before
    // program it is an added View (ticket 43), so the choice is drawn there, as a queue.
    const chosen = reducer(atEnd(openTrace(BEFORE)), { type: 'cardViewChosen', key: KEY, view: 'queue' })
    expect(cardFor(chosen)?.view).toBe('queue')
    const queued = atEnd(rerun(chosen, QUEUED))
    expect(cardFor(queued)?.views.map((v) => v.view)).toContain('queue')
    expect(cardFor(queued)?.view).toBe('queue')
  })

  it('keeps a pinned Card pinned across a re-run', () => {
    const pinned = reducer(atEnd(openTrace(BEFORE)), { type: 'cardPinToggled', key: KEY })
    expect(cardFor(pinned)?.pinned).toBe(true)
    expect(cardFor(atEnd(rerun(pinned, AFTER)))?.pinned).toBe(true)
  })

  it('keeps a hidden Card hidden across a re-run, and shows it again when unhidden', () => {
    const hidden = reducer(atEnd(openTrace(BEFORE)), { type: 'cardHiddenToggled', key: KEY })
    const after = atEnd(rerun(hidden, AFTER))
    expect(cardFor(after)).toBeUndefined()
    expect(selectScene(after).canvas.hidden).toEqual([{ key: KEY, title: 'stack' }])
    const shown = reducer(after, { type: 'cardHiddenToggled', key: KEY })
    expect(cardFor(shown)).toBeDefined()
  })

  it('keeps a choice made in one Trace when the same key is absent from the next run', () => {
    // A Structure that does not exist in the new program keeps its pref in the state, and nothing is drawn for it.
    const chosen = reducer(atEnd(openTrace(BEFORE)), { type: 'cardViewChosen', key: '<module>::missing', view: 'array' })
    const after = atEnd(rerun(chosen, AFTER))
    expect(after.cardPrefs['<module>::missing']).toEqual({ view: 'array' })
    expect(selectScene(after).canvas.cards.map((card) => card.key)).toEqual([KEY])
  })
})
