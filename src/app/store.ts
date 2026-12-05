// The app store (DESIGN.md section 12; spec module 7; ticket 08): a pure reducer over the app state.
// React holds the state with useReducer; components never change it directly. The Scene is selected from
// this state by selectScene (scene.ts). Side effects (starting a run) happen in the hook, not here.
import type { RunOutcome, RunnerStatus } from '../runner/controller'
import type { Step } from '../trace/types'
import { TraceStore } from '../trace/traceStore'
import type { CardPrefs } from '../structures/cards'
import type { ViewId } from '../structures/detect'
import { codeLimitMessage } from './codeLimit'
import { withHiddenToggled, withPinToggled, withView } from './cardPrefs'
import { appendCallStub, offeredEntries, placeholderMessage } from './callStub'
import { type Direction, stepBy, stepOut, stepOver } from './navigation'
import { DEFAULT_SPEED, isSpeed, nextLineStep, type Motion, type Speed } from './timeline'
import { changeTarget } from '../structures/changes'
import type { SharedState } from './shareLink'

export const DEFAULT_CODE = `def add(a, b):
    total = a + b
    return total


x = 2
y = add(x, 3)
print("y is", y)
`

// Why the last run produced no Trace (the Trace itself is in state.trace when there is one).
export type Failure = { kind: 'none' } | { kind: 'timeout' } | { kind: 'crash'; message: string }

// Playback (ticket 24; D41). `until` is the Step index where a run-to-line stops, or null to play to the end.
export interface PlayState {
  readonly playing: boolean
  readonly speed: Speed
  readonly until: number | null
}

export interface AppState {
  code: string
  // The code the app last put in the editor: the starting code or a gallery example (ticket 27). The editor holds
  // unsaved edits when `code` differs from it.
  loadedCode: string
  runner: RunnerStatus
  // A run has been handed to the runner and has not finished yet (the Run button is disabled meanwhile).
  busy: boolean
  trace: TraceStore | null
  // Index of the current Step in the Trace; 0 when there are no Steps.
  step: number
  failure: Failure
  // Per identity key (D38): the View, pin and hide choices of each Card. Kept across runs (D42).
  cardPrefs: CardPrefs
  // Which offered Entry function the Call stub uses (the dropdown; the first defined by default).
  callStubChoice: number
  // The last code the Call stub put into the editor. The editor replaces its document when this changes (ticket 10).
  codeReplacement: { code: string; seq: number } | null
  play: PlayState
  // How the current Step was reached, which decides whether its Cards animate (D44).
  motion: Motion
  // A share link was opened and its run is pending: the Step it saved, which the next finished run lands on (ticket 26).
  landStep: number | null
  // The URL hash named a share link that could not be read (ticket 26). Cleared by the next run.
  shareLinkRejected: boolean
  // The node whose Chip the pointer or focus is on, highlighted on its own Card (ticket 17); null when none.
  hoveredNode: number | null
  // The Frame the user chose in the call stack or the recursion tree (ticket 18; D61): its id, or null for the innermost
  // Frame. A Frame keeps its id for its whole call, so the choice holds while it stays on the stack.
  selectedFrame: number | null
  // The Frame the pointer or focus is on in the call stack, whose Labels are previewed faded; null when none (D61).
  hoveredFrame: number | null
  // The calls whose open or closed state the user has flipped in the recursion tree (D62), by Frame id.
  callToggles: readonly number[]
  // Whether every Card is drawn (ticket 79, D106), or only the active, previous and pinned ones with the others folded. Not
  // saved in share links, and not reset by a run.
  allCardsShown: boolean
  // The call stack and the recursion tree are shown beneath the Cards (ticket 78, D105). Closed on every page load; a run
  // keeps the choice.
  framesOpen: boolean
}

export type Action =
  | { type: 'codeEdited'; code: string }
  | { type: 'runnerStatus'; status: RunnerStatus }
  | { type: 'runRequested' }
  | { type: 'runFinished'; outcome: RunOutcome }
  | { type: 'stepBy'; direction: Direction }
  | { type: 'stepOver'; direction: Direction }
  | { type: 'stepOut'; direction: Direction }
  | { type: 'jumpToStep'; index: number }
  | { type: 'cardViewChosen'; key: string; view: ViewId }
  | { type: 'cardPinToggled'; key: string }
  | { type: 'cardHiddenToggled'; key: string }
  | { type: 'chooseEntry'; index: number }
  | { type: 'insertCallStub' }
  | { type: 'exampleLoaded'; code: string }
  | { type: 'playToggled' }
  | { type: 'speedChosen'; speed: number }
  | { type: 'tick' }
  | { type: 'runToLine'; line: number }
  | { type: 'changeJumped'; key: string; direction: Direction }
  | { type: 'shareOpened'; shared: SharedState }
  | { type: 'shareRejected' }
  // The pointer or focus reached a Chip (or left it, with null): the node it stands for (ticket 17).
  | { type: 'chipHovered'; id: number | null }
  | { type: 'frameSelected'; id: number }
  | { type: 'frameHovered'; id: number | null }
  | { type: 'callToggled'; id: number }
  | { type: 'allCardsToggled' }
  | { type: 'framesToggled' }

export function initialState(code: string = DEFAULT_CODE): AppState {
  return {
    code,
    loadedCode: code,
    runner: { phase: 'loading-pyodide', steps: 0 },
    busy: false,
    trace: null,
    step: 0,
    failure: { kind: 'none' },
    cardPrefs: {},
    callStubChoice: 0,
    codeReplacement: null,
    play: { playing: false, speed: DEFAULT_SPEED, until: null },
    motion: 'step',
    landStep: null,
    shareLinkRejected: false,
    hoveredNode: null,
    selectedFrame: null,
    hoveredFrame: null,
    callToggles: [],
    allCardsShown: false,
    framesOpen: false,
  }
}

// Playback is paused by anything that moves the Step by hand, and by a new run.
const PAUSED: PlayState = { playing: false, speed: DEFAULT_SPEED, until: null }

// True when the Trace has Steps. A stale Trace is still scrubbable and playable (D42).
function hasSteps(state: AppState): boolean {
  return state.trace !== null && state.trace.length > 0
}

// Moves the current Step with a navigation function; a no-op without Steps. A move by hand pauses playback.
function move(state: AppState, to: (steps: readonly Step[], k: number) => number): AppState {
  if (!state.trace || state.trace.length === 0) return state
  const next = to(state.trace.trace.steps, state.step)
  return next === state.step ? state : { ...state, step: next, motion: 'step', play: PAUSED }
}

export function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'codeEdited':
      return action.code === state.code ? state : { ...state, code: action.code }

    case 'runnerStatus':
      return { ...state, runner: action.status }

    case 'runRequested':
      // The Run button is disabled in these cases; the reducer refuses them too.
      if (state.busy || codeLimitMessage(state.code) !== null || placeholderMessage(state.code) !== null) return state
      return { ...state, busy: true, play: PAUSED, shareLinkRejected: false }

    case 'runFinished': {
      // A run opened from a share link lands on the Step the link saved, clamped to the Trace (ticket 26).
      const base = {
        ...state,
        busy: false,
        step: 0,
        callStubChoice: 0,
        motion: 'step' as const,
        play: PAUSED,
        landStep: null,
        // A node id belongs to one run's Trace, so a hover does not carry over to the next run (ticket 17).
        hoveredNode: null,
        // Frame ids belong to one run too (ticket 18).
        selectedFrame: null,
        hoveredFrame: null,
        callToggles: [],
      }
      const { outcome } = action
      if (outcome.kind === 'trace') {
        const trace = new TraceStore(outcome.trace)
        const land = state.landStep ?? 0
        const step = Math.min(Math.max(trace.length - 1, 0), land)
        return { ...base, trace, step, failure: { kind: 'none' } }
      }
      // A timeout or crash loses the run in progress (ADR-0004), so no Trace is kept.
      if (outcome.kind === 'timeout') return { ...base, trace: null, failure: { kind: 'timeout' } }
      return { ...base, trace: null, failure: { kind: 'crash', message: outcome.message } }
    }

    case 'stepBy':
      return move(state, (steps, k) => stepBy(steps, k, action.direction))

    case 'stepOver':
      return move(state, (steps, k) => stepOver(steps, k, action.direction))

    case 'stepOut':
      return move(state, (steps, k) => stepOut(steps, k, action.direction))

    case 'jumpToStep': {
      if (!state.trace || state.trace.length === 0) return state
      const index = Math.min(state.trace.length - 1, Math.max(0, Math.trunc(action.index)))
      return index === state.step ? state : { ...state, step: index, motion: 'scrub', play: PAUSED }
    }

    case 'playToggled': {
      if (state.play.playing) return { ...state, play: { ...state.play, playing: false, until: null } }
      if (!hasSteps(state)) return state
      // Playing from the last Step starts again from the first.
      const step = state.step === state.trace!.length - 1 ? 0 : state.step
      return { ...state, step, motion: 'step', play: { ...state.play, playing: true, until: null } }
    }

    case 'speedChosen': {
      if (!isSpeed(action.speed) || action.speed === state.play.speed) return state
      return { ...state, play: { ...state.play, speed: action.speed } }
    }

    case 'tick': {
      if (!state.play.playing || !hasSteps(state)) return state
      const last = state.trace!.length - 1
      const next = Math.min(last, state.step + 1)
      const reached = next === state.play.until || next === last
      return {
        ...state,
        step: next,
        motion: 'play',
        play: { ...state.play, playing: !reached, until: reached ? null : state.play.until },
      }
    }

    case 'runToLine': {
      // Only a Trace that matches the code has lines to run to (D42).
      if (!hasSteps(state) || state.trace!.trace.code !== state.code) return state
      const steps = state.trace!.trace.steps
      if (state.step >= steps.length - 1) return state
      const until = nextLineStep(steps, state.step, action.line)
      return { ...state, play: { playing: true, speed: state.play.speed, until } }
    }

    case 'changeJumped': {
      if (!hasSteps(state)) return state
      const target = changeTarget(state.trace!, action.key, state.step, action.direction)
      return target === null ? state : { ...state, step: target, motion: 'step', play: PAUSED }
    }

    case 'cardViewChosen':
      return { ...state, cardPrefs: withView(state.cardPrefs, action.key, action.view) }

    case 'cardPinToggled':
      return { ...state, cardPrefs: withPinToggled(state.cardPrefs, action.key) }

    case 'cardHiddenToggled':
      return { ...state, cardPrefs: withHiddenToggled(state.cardPrefs, action.key) }

    case 'chipHovered':
      return state.hoveredNode === action.id ? state : { ...state, hoveredNode: action.id }

    // Choosing a Frame does not move the Step, so it does not pause playback.
    case 'frameSelected':
      return state.selectedFrame === action.id ? state : { ...state, selectedFrame: action.id }

    case 'frameHovered':
      return state.hoveredFrame === action.id ? state : { ...state, hoveredFrame: action.id }

    case 'allCardsToggled':
      return { ...state, allCardsShown: !state.allCardsShown }
    // Closing the panels clears the chosen Frame and the preview (ticket 78, D105): the Selected Frame is the innermost again,
    // so the Card titles and Labels follow it. Opening them changes nothing else.
    case 'framesToggled':
      return state.framesOpen
        ? { ...state, framesOpen: false, selectedFrame: null, hoveredFrame: null }
        : { ...state, framesOpen: true }

    case 'callToggled': {
      const toggled = state.callToggles.includes(action.id)
      const callToggles = toggled ? state.callToggles.filter((id) => id !== action.id) : [...state.callToggles, action.id]
      return { ...state, callToggles }
    }

    case 'chooseEntry': {
      const count = offeredEntries(state.trace, state.code).length
      if (count === 0) return state
      const index = Math.min(count - 1, Math.max(0, Math.trunc(action.index)))
      return index === state.callStubChoice ? state : { ...state, callStubChoice: index }
    }

    case 'insertCallStub': {
      const entries = offeredEntries(state.trace, state.code)
      if (entries.length === 0) return state
      const entry = entries[Math.min(state.callStubChoice, entries.length - 1)]
      const { code } = appendCallStub(state.code, entry)
      const seq = (state.codeReplacement?.seq ?? 0) + 1
      return { ...state, code, codeReplacement: { code, seq } }
    }

    case 'shareOpened': {
      // The editor takes the shared code (through the same replacement as the example), and the caller starts its run.
      // The Card choices are the link's own (a page opened from a link has none of its own).
      if (state.busy) return state
      const seq = (state.codeReplacement?.seq ?? 0) + 1
      const { code, cardPrefs, step } = action.shared
      return {
        ...state,
        code,
        loadedCode: code,
        cardPrefs,
        callStubChoice: 0,
        codeReplacement: { code, seq },
        landStep: step,
        shareLinkRejected: false,
      }
    }

    case 'shareRejected':
      return { ...state, shareLinkRejected: true }

    case 'exampleLoaded': {
      // The editor takes the example as its document (through the same replacement as the Call stub); the caller
      // starts the run, since a run reads the code it is given.
      const seq = (state.codeReplacement?.seq ?? 0) + 1
      return {
        ...state,
        code: action.code,
        loadedCode: action.code,
        callStubChoice: 0,
        codeReplacement: { code: action.code, seq },
      }
    }
  }
}
