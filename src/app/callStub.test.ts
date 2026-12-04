import { describe, expect, it } from 'vitest'
import {
  HINT_ROWS,
  NAME_SAMPLES,
  PLACEHOLDER,
  appendCallStub,
  argumentSample,
  callLine,
  entryCandidates,
  offeredEntries,
  placeholderMessage,
  type CallStubHints,
  type CallStubRun,
  type EntryCandidate,
} from './callStub'

// Hand-written hints in the shape the tracer produces (DESIGN.md §4).
// Every parameter is positional unless a test gives kinds (the tracer records one kind per parameter).
const fn = (func: string, params: EntryCandidate['params'] = [], line = 1, kinds?: EntryCandidate['kinds']): EntryCandidate => ({
  func,
  params,
  kinds: kinds ?? params.map(() => 'positional'),
  line,
})
const method = (name: string, params: EntryCandidate['params'] = [], line = 1): EntryCandidate => ({
  func: `Solution.${name}`,
  cls: 'Solution',
  params,
  kinds: params.map(() => 'positional'),
  line,
})
const hints = (entry: EntryCandidate[]): CallStubHints => ({ entry })
const run = (code: string, entry: EntryCandidate[], userFunctionCalled = false): CallStubRun => ({
  length: 1,
  trace: { code, hints: hints(entry) },
  userFunctionCalled,
})

describe('hint table', () => {
  // One test per row: every spelling of the row maps to its sample.
  it.each(HINT_ROWS.flatMap(([spellings, sample]) => spellings.map((s) => [s, sample] as const)))(
    'maps the hint %s',
    (spelling, sample) => {
      expect(argumentSample({ name: 'x', hint: spelling })).toBe(sample)
    },
  )

  it('has the ten rows of DESIGN.md section 8', () => {
    expect(HINT_ROWS).toHaveLength(10)
  })

  it('strips typing. prefixes and whitespace before matching', () => {
    expect(argumentSample({ name: 'x', hint: 'typing.List[ int ]' })).toBe('[2, 7, 11, 15]')
    expect(argumentSample({ name: 'x', hint: ' typing.Optional[ typing.ListNode ] ' })).toBe(
      'build_list([1, 2, 3, 4])',
    )
    expect(argumentSample({ name: 'x', hint: 'ListNode | None' })).toBe('build_list([1, 2, 3, 4])')
  })

  it('leaves unknown hints to the name fallback', () => {
    expect(argumentSample({ name: 'nums', hint: 'Dict[str, int]' })).toBe('[2, 7, 11, 15]')
    expect(argumentSample({ name: 'weird', hint: 'Dict[str, int]' })).toBe(PLACEHOLDER)
  })

  it('does not treat prototype names as hints or parameter names', () => {
    expect(argumentSample({ name: 'constructor', hint: 'constructor' })).toBe(PLACEHOLDER)
    expect(argumentSample({ name: 'toString' })).toBe(PLACEHOLDER)
  })
})

describe('name fallbacks', () => {
  it.each([
    ['nums', '[2, 7, 11, 15]'],
    ['target', '9'],
    ['head', 'build_list([1, 2, 3, 4])'],
    ['root', 'build_tree([3, 9, 20, None, None, 15, 7])'],
    ['grid', '[[1, 2, 3], [4, 5, 6], [7, 8, 9]]'],
    ['s', '"abcabcbb"'],
    ['k', '2'],
  ])('maps the parameter name %s without a hint', (name, sample) => {
    expect(argumentSample({ name })).toBe(sample)
  })

  it('covers exactly the seven names in DESIGN.md section 8', () => {
    expect([...NAME_SAMPLES.keys()].sort()).toEqual(['grid', 'head', 'k', 'nums', 'root', 's', 'target'])
  })

  it('gives a placeholder for an unknown name without a hint', () => {
    expect(argumentSample({ name: 'matrix' })).toBe(PLACEHOLDER)
  })

  it('lets a matching hint win over a name', () => {
    expect(argumentSample({ name: 'nums', hint: 'str' })).toBe('"abcabcbb"')
    expect(argumentSample({ name: 'grid', hint: 'List[List[str]]' })).toBe(
      '[["1", "1", "0"], ["1", "1", "0"], ["0", "0", "1"]]',
    )
    expect(argumentSample({ name: 'k', hint: 'int' })).toBe('9')
  })
})

describe('entry selection', () => {
  it('offers the stub only when no user function ran and there is a candidate', () => {
    const code = 'def twoSum(nums): pass'
    expect(offeredEntries(run(code, [fn('twoSum')]), code)).toHaveLength(1)
    expect(offeredEntries(run(code, [fn('twoSum')], true), code)).toEqual([])
    expect(offeredEntries(run(code, []), code)).toEqual([])
  })

  it('offers nothing for a stale run, an empty run or no run', () => {
    const code = 'def twoSum(nums): pass'
    expect(offeredEntries(run(code, [fn('twoSum')]), `${code}\n`)).toEqual([])
    expect(offeredEntries({ ...run(code, [fn('twoSum')]), length: 0 }, code)).toEqual([])
    expect(offeredEntries(null, code)).toEqual([])
  })

  it('orders candidates by source line, so the first defined is the default', () => {
    const later = fn('second', [], 9)
    const earlier = fn('first', [], 2)
    expect(entryCandidates(hints([later, earlier])).map((e) => e.func)).toEqual(['first', 'second'])
  })

  it('does not reorder the hints it was given', () => {
    const input = [fn('b', [], 5), fn('a', [], 1)]
    entryCandidates(hints(input))
    expect(input.map((e) => e.func)).toEqual(['b', 'a'])
  })
})

describe('stub text', () => {
  it('calls a top-level function with sample arguments', () => {
    const entry = fn('twoSum', [{ name: 'nums', hint: 'List[int]' }, { name: 'target', hint: 'int' }], 1)
    expect(callLine(entry)).toEqual({ text: 'print(twoSum([2, 7, 11, 15], 9))', unknown: [] })
  })

  it('creates Solution() for a method entry', () => {
    const entry = method('twoSum', [{ name: 'nums' }, { name: 'target' }])
    expect(callLine(entry).text).toBe('print(Solution().twoSum([2, 7, 11, 15], 9))')
  })

  it('calls a function with no parameters', () => {
    expect(callLine(fn('main')).text).toBe('print(main())')
  })

  it('uses the placeholder for unknown arguments and lists them', () => {
    const entry = fn('solve', [{ name: 'nums' }, { name: 'matrix' }, { name: 'q', hint: 'Dict[str, int]' }])
    expect(callLine(entry)).toEqual({
      text: 'print(solve([2, 7, 11, 15], ___, ___))',
      unknown: ['matrix', 'q'],
    })
  })

  it('passes no argument for *args and **kwargs', () => {
    const entry = fn(
      'f',
      [{ name: 'nums' }, { name: 'args' }, { name: 'kw' }],
      1,
      ['positional', 'varargs', 'varkw'],
    )
    expect(callLine(entry)).toEqual({ text: 'print(f([2, 7, 11, 15]))', unknown: [] })
  })

  it('gives a stub that runs for a function with only *args or only **kwargs', () => {
    expect(callLine(fn('f', [{ name: 'args' }], 1, ['varargs'])).text).toBe('print(f())')
    expect(callLine(fn('g', [{ name: 'kw' }], 1, ['varkw'])).unknown).toEqual([])
  })

  it('passes a keyword-only parameter by keyword, after the positional ones', () => {
    const entry = fn(
      'f',
      [{ name: 'a' }, { name: 'b', hint: 'int' }, { name: 'c' }, { name: 'd' }],
      1,
      ['positional', 'positional', 'kwonly', 'kwonly'],
    )
    expect(callLine(entry)).toEqual({ text: 'print(f(___, 9, c=___, d=___))', unknown: ['a', 'c', 'd'] })
  })
})

describe('Run guard', () => {
  it('reports the fill-in message while a placeholder remains anywhere in the code', () => {
    expect(placeholderMessage('print(f(___))')).toBe('Fill in the highlighted arguments')
    expect(placeholderMessage('print(f(1))')).toBeNull()
  })

  it('stays blocked for a placeholder on a line other than the stub, after the stub is filled in', () => {
    const result = appendCallStub('def f(matrix):\n    pass', fn('f', [{ name: 'matrix' }]))
    const filled = result.code.replace(PLACEHOLDER, '[[1]]')
    expect(placeholderMessage(filled)).toBeNull()
    expect(placeholderMessage(`___ = 1\n${filled}`)).toBe('Fill in the highlighted arguments')
    expect(placeholderMessage(filled.replace('pass', '___'))).toBe('Fill in the highlighted arguments')
  })
})

describe('inserting the stub', () => {
  it('appends after a blank line and reports the stub line', () => {
    const code = 'def twoSum(nums, target):\n    return 0\n'
    const result = appendCallStub(code, fn('twoSum', [{ name: 'nums' }, { name: 'target' }]))
    expect(result.code).toBe('def twoSum(nums, target):\n    return 0\n\nprint(twoSum([2, 7, 11, 15], 9))')
    expect(result.line).toBe(4)
    expect(result.unknown).toEqual([])
    expect(result.code.split('\n')[result.line - 1]).toBe('print(twoSum([2, 7, 11, 15], 9))')
  })

  it('trims trailing blank lines before adding the blank separator', () => {
    const result = appendCallStub('x = 1\n\n\n', fn('f'))
    expect(result.code).toBe('x = 1\n\nprint(f())')
    expect(result.line).toBe(3)
  })

  it('puts the stub on line 1 for empty code', () => {
    const result = appendCallStub('', fn('f'))
    expect(result).toEqual({ code: 'print(f())', line: 1, unknown: [] })
  })

  it('leaves the stub with a placeholder for each unknown argument', () => {
    const result = appendCallStub('def f(matrix):\n    pass', fn('f', [{ name: 'matrix' }]))
    expect(result.unknown).toEqual(['matrix'])
    expect(placeholderMessage(result.code)).not.toBeNull()
  })
})
