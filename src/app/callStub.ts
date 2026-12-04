// Call stub choice logic (ticket 10, D11, D23, ADR-0003).
// The tracer records static facts only (StaticHints.entry).
// Everything here is pure: which Entry function to call, which sample to use
// for each argument, and the text of the stub line. No Python runs here.

import type { ParamKind } from '../trace/types'

/** Placeholder token for an argument with no sample. Run is blocked while any remains in the code. */
export const PLACEHOLDER = '___'

export interface EntryParam {
  name: string
  hint?: string
}

export interface EntryCandidate {
  /** "twoSum" for a function, "Solution.twoSum" for a Solution method. */
  func: string
  cls?: string
  params: EntryParam[]
  /** One per param, in the same order (ticket 33). */
  kinds: ParamKind[]
  line: number
}

/** The part of StaticHints (DESIGN.md §4) that the Call stub needs. */
export interface CallStubHints {
  entry: EntryCandidate[]
}

/** A finished run, as far as the Call stub is concerned (a TraceStore has this shape). */
export interface CallStubRun {
  length: number
  trace: { code: string; hints: CallStubHints }
  userFunctionCalled: boolean
}

const GRID_3X3_STR = '[["1", "1", "0"], ["1", "1", "0"], ["0", "0", "1"]]'
const TREE_SAMPLE = 'build_tree([3, 9, 20, None, None, 15, 7])'
const LIST_SAMPLE = 'build_list([1, 2, 3, 4])'

/**
 * Type-hint text → sample argument (DESIGN.md §8). Each row lists every
 * spelling that maps to the sample. Hint text is normalised before matching:
 * `typing.` prefixes removed, all whitespace removed.
 */
export const HINT_ROWS: ReadonlyArray<readonly [readonly string[], string]> = [
  [['List[int]', 'list[int]'], '[2, 7, 11, 15]'],
  [['int'], '9'],
  [['str'], '"abcabcbb"'],
  [['float'], '2.5'],
  [['bool'], 'True'],
  [['List[str]', 'list[str]'], '["eat", "tea", "tan"]'],
  [['List[List[int]]', 'list[list[int]]'], '[[1, 2, 3], [4, 5, 6], [7, 8, 9]]'],
  [['List[List[str]]', 'list[list[str]]'], GRID_3X3_STR],
  [['Optional[ListNode]', 'ListNode|None', 'ListNode'], LIST_SAMPLE],
  [['Optional[TreeNode]', 'TreeNode|None', 'TreeNode'], TREE_SAMPLE],
]

/** Parameter name → sample, used only when no hint matches (DESIGN.md §8). */
export const NAME_SAMPLES: ReadonlyMap<string, string> = new Map([
  ['nums', '[2, 7, 11, 15]'],
  ['target', '9'],
  ['head', LIST_SAMPLE],
  ['root', TREE_SAMPLE],
  ['grid', '[[1, 2, 3], [4, 5, 6], [7, 8, 9]]'],
  ['s', '"abcabcbb"'],
  ['k', '2'],
])

export function normalizeHint(hint: string): string {
  return hint.replace(/\btyping\./g, '').replace(/\s+/g, '')
}

const HINT_SAMPLES: ReadonlyMap<string, string> = new Map(
  HINT_ROWS.flatMap(([spellings, sample]) => spellings.map((s) => [normalizeHint(s), sample] as const)),
)

/** The sample for one parameter. A matching hint wins over a name; no match gives PLACEHOLDER. */
export function argumentSample(param: EntryParam): string {
  const fromHint = param.hint === undefined ? undefined : HINT_SAMPLES.get(normalizeHint(param.hint))
  if (fromHint !== undefined) return fromHint
  return NAME_SAMPLES.get(param.name) ?? PLACEHOLDER
}

/** Entry candidates in source order, so the first defined is the default. */
export function entryCandidates(hints: CallStubHints): EntryCandidate[] {
  return [...hints.entry].sort((a, b) => a.line - b.line)
}

/**
 * The Entry candidates to offer for the code in the editor, or [] when no Call stub is offered. Offered only for
 * the run that matches the current code (not stale) when no user-defined function ran. That is a runtime fact
 * (Frames), not a static one: static facts also count calls inside bodies that never run.
 */
export function offeredEntries(run: CallStubRun | null, code: string): EntryCandidate[] {
  if (run === null || run.length === 0 || run.trace.code !== code || run.userFunctionCalled) return []
  return entryCandidates(run.trace.hints)
}

/** The Run blocker for unfilled arguments, or null. */
export function placeholderMessage(code: string): string | null {
  return code.includes(PLACEHOLDER) ? FILL_IN_MESSAGE : null
}

export interface CallLine {
  /** For example `print(twoSum([2, 7, 11, 15], 9))` or `print(Solution().twoSum(...))`. */
  text: string
  /** Names of the parameters that got PLACEHOLDER. */
  unknown: string[]
}

/**
 * The stub's call. `*args` and `**kwargs` get no argument (Python fills them from nothing); a keyword-only
 * parameter is passed by keyword, because it cannot be passed by position.
 */
export function callLine(entry: EntryCandidate): CallLine {
  const callee = entry.cls === undefined
    ? entry.func
    : `${entry.cls}().${entry.func.slice(entry.cls.length + 1)}`
  const passed = entry.params.flatMap((param, i) => {
    const kind = entry.kinds[i] ?? 'positional'
    if (kind === 'varargs' || kind === 'varkw') return []
    return [{ name: param.name, kind, sample: argumentSample(param) }]
  })
  const args = passed.map(({ name, kind, sample }) => (kind === 'kwonly' ? `${name}=${sample}` : sample))
  const unknown = passed.filter(({ sample }) => sample === PLACEHOLDER).map(({ name }) => name)
  return { text: `print(${callee}(${args.join(', ')}))`, unknown }
}

export interface AppendedCallStub {
  code: string
  /** 1-based line number of the stub. */
  line: number
  unknown: string[]
}

/** Appends the stub after a blank line at the end of the code, as ordinary editable text. */
export function appendCallStub(code: string, entry: EntryCandidate): AppendedCallStub {
  const { text, unknown } = callLine(entry)
  const base = code.replace(/\s+$/, '')
  const head = base === '' ? '' : `${base}\n\n`
  const line = (head.match(/\n/g)?.length ?? 0) + 1
  return { code: head + text, line, unknown }
}

export const FILL_IN_MESSAGE = 'Fill in the highlighted arguments'
export const NOT_CALLED_MESSAGE = 'None of your functions were called.'
