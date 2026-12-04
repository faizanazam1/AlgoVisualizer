// `# viz: <var> as <view>` comments (DESIGN.md sections 4 and 6; tickets 14 to 19 and 23). The tracer records each comment
// as a static fact with its view words as written (`hints.magic`); this module is the one place that knows which words
// name which View, and what the comments do: which Structure they force, and the warnings for the ones that cannot
// take effect (ADR-0003: the tracer records words, TypeScript decides).
//
// Rules (ticket 23, D63):
// - A comment forces the View of every Structure with a Label named by its variable, if that View holds at every Step
//   of the Structure's lifetime (D25). Otherwise the comment is ignored for that Structure, with a warning on its Card.
// - Forced Views rank first, in the order the comments appear in the code. They beat every other detection signal.
// - `overlay` forces the set, queue or stack to be drawn on a grid that holds its pairs (ticket 22), and is accepted
//   only when such a grid exists at every Step.
// - A variable that no Structure in the run holds, or a view word this app does not know, gives a warning for the whole
//   Trace and changes nothing else.
import type { Trace } from '../trace/types'
import type { ViewId } from './detect'

// The words of each View, as a `# viz:` comment writes them. The first word is the one shown in the warnings; words are
// compared case-insensitively, after runs of whitespace are collapsed.
export const VIEW_WORDS: Readonly<Record<ViewId, readonly string[]>> = {
  array: ['array'],
  stack: ['stack'],
  queue: ['queue'],
  heap: ['heap'],
  hashMap: ['hash map'],
  set: ['set'],
  linked: ['linked list'],
  binary: ['binary tree'],
  nary: ['n-ary tree'],
  trie: ['trie'],
  graph: ['graph'],
  grid: ['grid'],
  record: ['record'],
  raw: ['raw value', 'raw'],
  overlay: ['overlay'],
}

const VIEW_OF_WORD: ReadonlyMap<string, ViewId> = new Map(
  (Object.entries(VIEW_WORDS) as [ViewId, readonly string[]][]).flatMap(([view, words]) => words.map((w) => [w, view] as const)),
)

// The View a `# viz:` view phrase names, or null when this app has no such View.
export function viewNamed(text: string): ViewId | null {
  return VIEW_OF_WORD.get(text.trim().toLowerCase().replace(/\s+/g, ' ')) ?? null
}

export type MagicFact = Trace['hints']['magic'][number]

// Warnings for the whole Trace: a view word this app does not know, and a variable no Structure holds. `holds` says
// whether some Structure in the run is the comment's to force (see `appliesTo`).
export function magicWarnings(facts: readonly MagicFact[], holds: (fact: MagicFact) => boolean): string[] {
  const warnings: string[] = []
  for (const fact of facts) {
    const at = `Line ${fact.line}: "# viz: ${fact.var} as ${fact.view}"`
    if (viewNamed(fact.view) === null) warnings.push(`${at} names no View this app knows ("${fact.view}"), so it is ignored.`)
    if (!holds(fact)) {
      const where = fact.func === null ? 'in this run' : `in ${fact.func}`
      warnings.push(`${at} names "${fact.var}", which no Structure ${where} holds, so it is ignored.`)
    }
  }
  return warnings
}

// Whether a comment applies to a Structure (ticket 37). A comment in a function applies only to the Structures whose
// Label (local name) is a local of a Frame of that function; a module-level comment (func null) applies to every
// Structure with that Label in the run. `labels` are the bare names; `labelIn` the `labelKey(func, name)` pairs.
export function appliesTo(fact: MagicFact, labels: ReadonlySet<string>, labelIn: ReadonlySet<string>): boolean {
  return fact.func === null ? labels.has(fact.var) : labelIn.has(labelKey(fact.func, fact.var))
}

export function labelKey(func: string, name: string): string {
  return `${func}\u0000${name}`
}

// The warning for a comment that names a Structure but cannot force its View at every Step.
export function rejectedWarning(fact: MagicFact, why: 'lifetime' | 'overlay'): string {
  const reason =
    why === 'lifetime'
      ? 'it does not hold at every Step of this Structure'
      : 'no grid holds the pairs of this Structure at every Step'
  return `Line ${fact.line}: "# viz: ${fact.var} as ${fact.view}" is ignored, because ${reason}.`
}
