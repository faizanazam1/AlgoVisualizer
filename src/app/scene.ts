// The Scene: a plain, serialisable description of what the page draws for the current state (spec module 7;
// ticket 08). React components only draw it and dispatch actions. No functions, Maps or classes in here.
import { RUN_TIMEOUT_MS } from '../runner/config'
import { statusLabel } from '../runner/controller'
import type { Frame, HeapObj } from '../trace/types'
import { analysisOf } from '../structures/analysis'
import { cardKeyOf, focusedCanvasAt, NO_FOCUSED_CANVAS, type FocusedCanvas } from '../structures/focus'
import { argumentText, previewedFrameOf, selectedFrameOf } from '../structures/frames'
import { NO_RECURSION, recursionTreeAt, type RecursionTreeScene } from '../structures/recursionTree'
import { legendMarksOf, type LegendMark } from '../structures/legend'
import { exampleForCode, exampleGroups, exampleLabel } from '../gallery/gallery'
import { codeLimitMessage } from './codeLimit'
import { FILL_IN_MESSAGE, NOT_CALLED_MESSAGE, offeredEntries, placeholderMessage } from './callStub'
import { formatValue } from './format'
import type { AppState } from './store'
import { stepOut, stepOver } from './navigation'
import type { Motion, Speed } from './timeline'
import { LONG_LINK_CHARS, SHARE_ERROR_MESSAGE, shareLinkOf, type ShareLink } from './shareLink'

export type EditorMarkKind = 'current' | 'caught' | 'uncaught' | 'syntax'

export interface EditorMark {
  line: number
  kind: EditorMarkKind
  message?: string
}

export type BannerKind =
  | 'code_too_large'
  | 'timeout'
  | 'crash'
  | 'uncaught'
  | 'syntax'
  | 'step_limit'
  | 'size_limit'
  | 'stale'
  | 'placeholder'
  | 'share_error'
  | 'long_share_link'
  | 'tracing_stopped'
  | 'python_failed'

export interface Banner {
  kind: BannerKind
  tone: 'info' | 'warning' | 'error'
  text: string
}

export interface ValueItem {
  name: string
  text: string
}

export interface CallRow {
  frameId: number
  text: string
  line: number
  innermost: boolean
  // The Selected Frame (ticket 18), and the Frame previewed while the pointer is on it (D61).
  selected: boolean
  previewed: boolean
}

// The Call stub notice (ticket 10): shown when a run called no function and some were defined.
export interface CallStubScene {
  message: string
  button: string
  options: { index: number; label: string }[]
  chosen: number
}

export interface Scene {
  editor: { marks: EditorMark[]; replacement: { code: string; seq: number } | null }
  status: string
  // True while Pyodide or the tracer is loading (ticket 28): the page shows a progress bar for it.
  loading: boolean
  run: { enabled: boolean; label: string }
  banners: Banner[]
  stale: boolean
  step: { index: number; count: number; label: string }
  controls: {
    back: boolean
    forward: boolean
    overBack: boolean
    overForward: boolean
    outBack: boolean
    outForward: boolean
  }
  // The Selected Frame's variables that refer to a Heap object (ticket 48): the names drawn on the canvas, and the names
  // whose Structure's Card the user hid. Both in local order.
  values: { frame: string | null; items: ValueItem[]; objects: { onCanvas: string[]; hidden: string[] } }
  callStack: CallRow[]
  stdout: string
  // The Cards of the Structures drawn at this Step (ticket 11; DESIGN.md section 5), after folding (ticket 79, D106).
  canvas: FocusedCanvas
  callStub: CallStubScene | null
  // Playback (ticket 24): Play/Pause, the speed, and how the current Step was reached. Run to line is offered on a
  // Trace that matches the code (the gutter is not a line of a stale Trace, D42).
  play: { playing: boolean; canPlay: boolean; canRunToLine: boolean; speed: Speed; motion: Motion }
  // The gallery menu (ticket 27): the examples under their group headings (ticket 59), whether one can be loaded now,
  // and whether the editor holds edits that loading an example would replace. `shown` is the example the editor's code
  // is exactly, by id, or null when the box shows YOUR_CODE (ticket 59).
  gallery: {
    enabled: boolean
    dirty: boolean
    shown: string | null
    groups: { group: string; options: { id: string; label: string }[] }[]
  }
  // The share link for the code, Card choices and current Step (ticket 26). Over LONG_LINK_CHARS it is warned about.
  share: ShareLink
  // The recursion tree up to this Step (ticket 18; D61, D62). Empty before a run.
  recursion: RecursionTreeScene
  // The Frame whose Labels are previewed faded (the pointer is on it in the call stack); null when none (D61).
  preview: number | null
  // The marks that occur anywhere in the Trace, in legend order (ticket 62). Empty before a run: then there is no legend.
  legend: readonly LegendMark[]
}

function frameRow(frame: Frame, innermost: boolean, heap: ReadonlyMap<number, HeapObj>, selected: number, previewed: number | null): CallRow {
  const args = frame.params
    .filter((name) => name in frame.locals)
    .map((name) => `${name}=${argumentText(frame.locals[name], heap)}`)
    .join(', ')
  const text = frame.func === '<module>' ? '<module>' : `${frame.func}(${args})`
  return { frameId: frame.id, text, line: frame.line, innermost, selected: frame.id === selected, previewed: frame.id === previewed }
}

function stepLabel(index: number, count: number): string {
  return count === 0 ? 'No Steps' : `Step ${index + 1} of ${count}`
}

export function selectScene(state: AppState): Scene {
  const trace = state.trace
  const count = trace?.length ?? 0
  const index = count === 0 ? 0 : state.step
  const stale = trace !== null && trace.trace.code !== state.code
  const limit = codeLimitMessage(state.code)
  const placeholder = placeholderMessage(state.code)
  const error = trace?.trace.error
  const steps = trace?.trace.steps ?? []
  const restarting = state.runner.phase === 'restarting'

  // Editor marks come from the Trace, so they are absent once the code has changed (D42).
  const marks: EditorMark[] = []
  if (trace && count > 0 && !stale) {
    const step = trace.step(index)
    const kind: EditorMarkKind = step.exception
      ? step.exception.caught
        ? 'caught'
        : 'uncaught'
      : 'current'
    marks.push({ line: step.line, kind })
  }
  if (trace && !stale && error?.type === 'SyntaxError') {
    marks.push({ line: error.line, kind: 'syntax', message: error.msg })
  }

  const banners: Banner[] = []
  if (limit !== null) banners.push({ kind: 'code_too_large', tone: 'error', text: limit })
  if (placeholder !== null) banners.push({ kind: 'placeholder', tone: 'warning', text: FILL_IN_MESSAGE })
  if (state.failure.kind === 'timeout') {
    banners.push({
      kind: 'timeout',
      tone: 'warning',
      text: restarting
        ? `Timed out after ${RUN_TIMEOUT_MS / 1000} s. Restarting Python…`
        : `Timed out after ${RUN_TIMEOUT_MS / 1000} s. Python has restarted.`,
    })
  }
  if (state.failure.kind === 'crash') {
    banners.push({
      kind: 'crash',
      tone: 'error',
      text: `The run stopped unexpectedly: ${state.failure.message}${restarting ? ' Restarting Python…' : ''}`,
    })
  }
  if (trace && error) {
    // A message cut at the cap shows the marker the Value strip uses: "…+N" (N characters cut).
    const msg = error.truncated === undefined ? error.msg : `${error.msg}…+${error.truncated}`
    if (error.type === 'SyntaxError') {
      banners.push({ kind: 'syntax', tone: 'error', text: `SyntaxError: ${error.msg} (line ${error.line})` })
    } else if (trace.trace.status === 'error') {
      banners.push({
        kind: 'uncaught',
        tone: 'error',
        text: `${error.type}: ${msg} (line ${error.line})`,
      })
    } else if (trace.trace.status === 'step_limit') {
      banners.push({
        kind: 'step_limit',
        tone: 'warning',
        text: `Stopped after ${steps.length.toLocaleString('en-US')} Steps`,
      })
    } else if (trace.trace.status === 'size_limit') {
      banners.push({ kind: 'size_limit', tone: 'warning', text: error.msg })
    }
  }
  if (trace?.trace.notice) {
    banners.push({
      kind: 'tracing_stopped',
      tone: 'warning',
      text: `Recording stopped at line ${trace.trace.notice.line} after a RecursionError was caught. The code after it ran, but no more Steps were recorded.`,
    })
  }
  if (stale) banners.push({ kind: 'stale', tone: 'info', text: 'Code changed. Run again to see the new Trace.' })
  // The header shows no Python status (D102), so a load failure is a banner (ticket 76, D103).
  if (state.runner.phase === 'failed') {
    banners.push({
      kind: 'python_failed',
      tone: 'error',
      text: `Python failed to load: ${(state.runner.message ?? 'unknown error').replace(/\.$/, '')}. Reload the page to try again.`,
    })
  }
  if (state.shareLinkRejected) banners.push({ kind: 'share_error', tone: 'error', text: SHARE_ERROR_MESSAGE })
  const share = shareLinkOf(state)
  if (share.long) {
    banners.push({
      kind: 'long_share_link',
      tone: 'warning',
      text: `The share link is ${share.length.toLocaleString('en-US')} characters long. Some chat apps cut off links longer than about ${LONG_LINK_CHARS.toLocaleString('en-US')}, so check that the whole link arrives.`,
    })
  }

  const controls = {
    back: count > 0 && index > 0,
    forward: count > 0 && index < count - 1,
    overBack: count > 0 && stepOver(steps, index, 'back') !== index,
    overForward: count > 0 && stepOver(steps, index, 'forward') !== index,
    outBack: count > 0 && stepOut(steps, index, 'back') !== index,
    outForward: count > 0 && stepOut(steps, index, 'forward') !== index,
  }

  let values: Scene['values'] = { frame: null, items: [], objects: { onCanvas: [], hidden: [] } }
  let callStack: CallRow[] = []
  let stdout = ''
  let canvas: FocusedCanvas = NO_FOCUSED_CANVAS
  let recursion: RecursionTreeScene = NO_RECURSION
  let preview: number | null = null
  if (trace && count > 0) {
    const heap = trace.heapAt(index)
    const frames = trace.stackAt(index)
    // The Selected Frame (ticket 18) is the innermost unless the user chose another; titles, the Value strip and the Labels
    // follow it. A Frame previewed in the call stack changes only the Labels, faded (D61).
    const selected = selectedFrameOf(frames, state.selectedFrame)
    const previewed = previewedFrameOf(frames, selected, state.hoveredFrame)
    preview = previewed?.id ?? null
    canvas = focusedCanvasAt(trace, index, state.cardPrefs, state.allCardsShown, state.hoveredNode, selected.id, preview)
    // Drawn first: a variable shown as an Index Label is left out of the Value strip (ticket 12, D37). The strip does not
    // change while a Frame is previewed, so its Labels are those of the Selected Frame.
    const labelled =
      preview === null ? canvas.labelled : focusedCanvasAt(trace, index, state.cardPrefs, state.allCardsShown, state.hoveredNode, selected.id).labelled
    const items: ValueItem[] = []
    const objects: { onCanvas: string[]; hidden: string[] } = { onCanvas: [], hidden: [] }
    const analysis = analysisOf(trace)
    const drawn = new Set(canvas.cards.map((card) => card.key))
    for (const [name, value] of Object.entries(selected.locals)) {
      if (value.k === 'ref') {
        // The Structure holding the object decides whether its Card is hidden (cardPrefs, D38). A Card folded away (ticket 79)
        // is on neither list: the Value strip says only what is drawn or hidden by the user.
        const structure = analysis.structureOf.get(value.id)
        const key = analysis.structures.find((info) => info.index === structure)?.key
        if (key !== undefined && state.cardPrefs[key]?.hidden === true) objects.hidden.push(name)
        else if (key === undefined || drawn.has(cardKeyOf(trace, key))) objects.onCanvas.push(name)
      } else if (!labelled.includes(name)) items.push({ name, text: formatValue(value) })
    }
    values = { frame: selected.func, items, objects }
    callStack = frames
      .map((frame, i) => frameRow(frame, i === frames.length - 1, heap, selected.id, preview))
      .reverse()
    recursion = recursionTreeAt(trace, index, selected.id, state.callToggles)
    stdout = trace.stdoutAt(index)
  }

  const offered = offeredEntries(trace, state.code)
  const busyLabel = state.runner.phase === 'running' ? 'Running…' : 'Waiting for Python…'
  const loading = state.runner.phase === 'loading-pyodide' || state.runner.phase === 'loading-tracer'
  return {
    editor: { marks, replacement: state.codeReplacement },
    status: statusLabel(state.runner),
    loading,
    run: {
      enabled: limit === null && placeholder === null && !state.busy,
      // The header shows no Python status (ticket 75, D102), so Run says when Python is still loading.
      label: state.busy ? busyLabel : loading ? 'Loading Python…' : state.runner.phase === 'failed' ? 'Retry' : 'Run',
    },
    banners,
    stale,
    step: { index, count, label: stepLabel(index, count) },
    controls,
    values,
    callStack,
    stdout,
    canvas,
    callStub: offered.length === 0 ? null : callStubScene(offered, state.callStubChoice),
    play: {
      playing: state.play.playing,
      canPlay: count > 0,
      canRunToLine: count > 0 && !stale,
      speed: state.play.speed,
      motion: state.motion,
    },
    gallery: {
      enabled: !state.busy,
      dirty: state.code !== state.loadedCode,
      shown: exampleForCode(state.code)?.id ?? null,
      groups: GALLERY_GROUPS,
    },
    share,
    recursion,
    preview,
    legend: trace && count > 0 ? legendMarksOf(trace) : [],
  }
}

// The menu entries never change, so they are worked out once.
const GALLERY_GROUPS = exampleGroups().map(({ group, examples }) => ({
  group,
  options: examples.map((example) => ({ id: example.id, label: exampleLabel(example) })),
}))

function callStubScene(offered: ReturnType<typeof offeredEntries>, choice: number): CallStubScene {
  return {
    message: NOT_CALLED_MESSAGE,
    button: 'Insert call',
    options: offered.map((entry, index) => ({ index, label: entry.func })),
    chosen: Math.min(choice, offered.length - 1),
  }
}
