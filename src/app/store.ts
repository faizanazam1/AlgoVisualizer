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

export const DEFAULT_CODE = `def add(a, b):
    total = a + b
    return total


x = 2
y = add(x, 3)
print("y is", y)
`

// Why the last run produced no Trace (the Trace itself is in state.trace when there is one).
export type Failure = { kind: 'none' } | { kind: 'timeout' } | { kind: 'crash'; message: string }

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
  }
}

// Moves the current Step with a navigation function; a no-op without Steps.
function move(state: AppState, to: (steps: readonly Step[], k: number) => number): AppState {
  if (!state.trace || state.trace.length === 0) return state
  const next = to(state.trace.trace.steps, state.step)
  return next === state.step ? state : { ...state, step: next }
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
      return { ...state, busy: true }

    case 'runFinished': {
      const base = { ...state, busy: false, step: 0, callStubChoice: 0 }
      const { outcome } = action
      if (outcome.kind === 'trace') {
        return { ...base, trace: new TraceStore(outcome.trace), failure: { kind: 'none' } }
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
      return index === state.step ? state : { ...state, step: index }
    }

    case 'cardViewChosen':
      return { ...state, cardPrefs: withView(state.cardPrefs, action.key, action.view) }

    case 'cardPinToggled':
      return { ...state, cardPrefs: withPinToggled(state.cardPrefs, action.key) }

    case 'cardHiddenToggled':
      return { ...state, cardPrefs: withHiddenToggled(state.cardPrefs, action.key) }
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
