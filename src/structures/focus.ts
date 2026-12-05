// Which Cards a Step shows (DESIGN.md sections 5 and 10; ticket 79, D106). A Structure (an indexed string too) is touched at a
// Step in one of three ways, the strongest first:
//   - a change: it changes there (changes.ts): a heap delta on one of its objects, or its first appearance;
//   - on the line: the source line of the innermost Frame names a local of that Frame that refers to one of its members
//     (`for nxt in graph[node]` touches graph). The module Frame counts here too;
//   - a reference: the innermost Frame is a function's and one of its locals refers to one of its members. The module
//     Frame does not count here: the module refers to everything.
// The most recent touch is what ranks a Structure: the later Step first, then the stronger way, then the later appearance,
// then the higher index. A Structure drawn as an overlay on a grid (ticket 22) has no Card of its own: its touches count as
// touches of the grid's Card. The touches are cached once per Trace (like changes.ts), and a query is a binary search per
// Structure, so stepping never scans the Trace.
//
// The Cards drawn at a Step are those of the active and previous Cards and of the pinned ones; every other Card is folded
// into one row (Canvas.tsx) until the user shows all of them. A Card the user hid is skipped in the ranking; a Card that is
// gone (greyed) ranks below every live one. The Scene filters
// with focusedCanvasAt, so cards.ts (canvasAt) is not changed for this.
import type { Frame } from '../trace/types'
import type { TraceStore } from '../trace/traceStore'
import { canvasAt, NO_CANVAS, type CanvasScene, type CardPref, type CardPrefs, type CardScene } from './cards'
import { analysisOf, presentRoots, reachableOwners } from './analysis'
import { structureChanges } from './changes'
import { MODULE_FUNC } from './graphMarks'
import { stringRefKey, stringStateAt, stringStructuresOf, type StringStructure } from './strings'

// How a Structure is touched at a Step, from the weakest to the strongest (see the header).
const REFERENCE = 0
const ON_LINE = 1
const CHANGE = 2

// The Steps (ascending) at which one Structure is touched, and how it is touched at each.
interface Touches {
  readonly steps: readonly number[]
  readonly ranks: readonly number[]
}

// A Card that can be active or previous: a Structure that is not an overlay, with the overlays drawn on its Card.
interface Entry {
  readonly key: string
  readonly appearsAt: number
  readonly index: number
  readonly overlays: readonly string[]
}

export interface FocusTable {
  // The touches of every Structure, by key.
  readonly touches: ReadonlyMap<string, Touches>
  // The Cards: every Structure that is not an overlay.
  readonly entries: readonly Entry[]
  // Every Structure key, heap Structures and indexed strings alike.
  readonly keys: readonly string[]
  // The Card a Structure is drawn on, when it is an overlay (ticket 22): its grid's Card.
  readonly cardOf: ReadonlyMap<string, string>
}

// The active and the previous Card at a Step (null when there is none), after the hidden Cards are skipped.
export interface Focus {
  readonly active: string | null
  readonly previous: string | null
}

const cache = new WeakMap<TraceStore, FocusTable>()

// The focus table of a Trace, worked out on first use and kept for that Trace.
export function focusOf(store: TraceStore): FocusTable {
  let table = cache.get(store)
  if (!table) cache.set(store, (table = computeFocus(store)))
  return table
}

// The identifiers of a source line that a name can be: not inside a string or a comment, and not an attribute (after a dot).
function namesOf(line: string): string[] {
  const code = line.replace(/'[^']*'|"[^"]*"/g, ' ').replace(/#.*$/, '')
  return [...new Set(code.match(/(?<![\w.])[A-Za-z_]\w*/g) ?? [])]
}

function computeFocus(store: TraceStore): FocusTable {
  const analysis = analysisOf(store)
  const strings = stringStructuresOf(store)
  const changes = structureChanges(store)
  const code = store.trace.code.split('\n')

  // The Structure of a local of a Frame, by its key: a heap object, or an indexed string held by that (function, name).
  const keyOfIndex = new Map<number, string>()
  const cardOf = new Map<string, string>()
  const overlaysOf = new Map<string, string[]>()
  const meta = new Map<string, { appearsAt: number; index: number }>()
  for (const info of analysis.structures) {
    meta.set(info.key, { appearsAt: info.appearsAt, index: info.index })
    keyOfIndex.set(info.index, info.key)
    if (info.overlayOn !== undefined) {
      cardOf.set(info.key, info.overlayOn)
      overlaysOf.set(info.overlayOn, [...(overlaysOf.get(info.overlayOn) ?? []), info.key])
    }
  }
  const stringAt = new Map<string, StringStructure>()
  for (const structure of strings) {
    meta.set(structure.key, { appearsAt: structure.runs[0].from, index: structure.index })
    stringAt.set(stringRefKey(structure.func, structure.keyVar), structure)
  }
  const keyOfLocal = (frame: Frame, name: string): string | undefined => {
    const value = frame.locals[name]
    if (value === undefined) return undefined
    if (value.k === 'ref') {
      const index = analysis.structureOf.get(value.id)
      return index === undefined ? undefined : keyOfIndex.get(index)
    }
    if (value.k === 'prim' && typeof value.v === 'string') return stringAt.get(stringRefKey(frame.func, name))?.key
    return undefined
  }

  // The keys that change at each Step (changes.ts has them per key), and the names of each source line.
  const changedAt = new Map<number, string[]>()
  for (const [key, steps] of changes) {
    for (const k of steps) changedAt.set(k, [...(changedAt.get(k) ?? []), key])
  }
  const namesAt = new Map<number, string[]>()
  const namesOfLine = (line: number): string[] => {
    let names = namesAt.get(line)
    if (names === undefined) namesAt.set(line, (names = namesOf(code[line - 1] ?? '')))
    return names
  }

  const frames = new Map<number, Frame>()
  const found = new Map<string, { steps: number[]; ranks: number[] }>()
  store.trace.steps.forEach((step, k) => {
    for (const [key, frame] of Object.entries(step.frameDelta)) frames.set(Number(key), frame)
    // The strongest way each Structure is touched at this Step.
    const touched = new Map<string, number>()
    const touch = (key: string | undefined, rank: number) => {
      if (key !== undefined && rank > (touched.get(key) ?? -1)) touched.set(key, rank)
    }
    for (const key of changedAt.get(k) ?? []) touch(key, CHANGE)
    const inner = step.stack.length > 0 ? frames.get(step.stack[step.stack.length - 1]) : undefined
    if (inner !== undefined) {
      for (const name of namesOfLine(inner.line)) touch(keyOfLocal(inner, name), ON_LINE)
      if (inner.func !== MODULE_FUNC) {
        for (const name of Object.keys(inner.locals)) touch(keyOfLocal(inner, name), REFERENCE)
      }
    }
    for (const [key, rank] of touched) {
      const entry = found.get(key) ?? { steps: [], ranks: [] }
      entry.steps.push(k)
      entry.ranks.push(rank)
      found.set(key, entry)
    }
  })

  const entries: Entry[] = analysis.structures
    .filter((info) => info.overlayOn === undefined)
    .map((info) => ({ key: info.key, appearsAt: info.appearsAt, index: info.index, overlays: overlaysOf.get(info.key) ?? [] }))
  for (const structure of strings) {
    entries.push({ key: structure.key, appearsAt: structure.runs[0].from, index: structure.index, overlays: [] })
  }
  return { touches: found, entries, keys: [...meta.keys()], cardOf }
}

// The last touch of a Structure at or before Step k, or null before it is first touched.
function lastTouch(touches: Touches | undefined, k: number): { step: number; rank: number } | null {
  if (touches === undefined) return null
  let lo = 0
  let hi = touches.steps.length - 1
  let at = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (touches.steps[mid] <= k) {
      at = mid
      lo = mid + 1
    } else {
      hi = mid - 1
    }
  }
  return at < 0 ? null : { step: touches.steps[at], rank: touches.ranks[at] }
}

// The keys of the Structures that are gone at Step k: their Card is greyed (as cards.ts decides it), because nothing on the
// stack reaches them any more, or an indexed string's variable has left the stack.
function goneAt(store: TraceStore, k: number): Set<string> {
  const analysis = analysisOf(store)
  const heap = store.heapAt(k)
  const reached = reachableOwners(heap, store.stackAt(k))
  const gone = new Set<string>()
  for (const info of analysis.structures) {
    if (info.appearsAt > k) continue
    if (!presentRoots(info.members, heap).present.some((id) => reached.has(id))) gone.add(info.key)
  }
  for (const structure of stringStructuresOf(store)) {
    const state = stringStateAt(structure, k)
    if (state !== null && !state.present) gone.add(structure.key)
  }
  return gone
}

// The active and the previous Card at Step k (ticket 79, D106). A Card's last touch is the latest of its own and of the
// overlays drawn on it that the user has not hidden. A hidden Card is skipped, so the next two are chosen. A Card that is gone
// at k (greyed) ranks below every live one (decided in review), so a dead temporary never takes the place of a live
// Structure; it is still chosen when fewer than two live Cards have been touched, as at the end of a program.
export function focusAt(store: TraceStore, k: number, prefs: CardPrefs): Focus {
  const table = focusOf(store)
  const gone = goneAt(store, k)
  let best: Ranked | null = null
  let second: Ranked | null = null
  for (const entry of table.entries) {
    if (prefs[entry.key]?.hidden === true) continue
    let touch = lastTouch(table.touches.get(entry.key), k)
    for (const overlay of entry.overlays) {
      if (prefs[overlay]?.hidden === true) continue
      const other = lastTouch(table.touches.get(overlay), k)
      if (other !== null && (touch === null || other.step > touch.step || (other.step === touch.step && other.rank > touch.rank))) {
        touch = other
      }
    }
    if (touch === null) continue
    const ranked: Ranked = { key: entry.key, live: !gone.has(entry.key), step: touch.step, rank: touch.rank, appearsAt: entry.appearsAt, index: entry.index }
    if (best === null || ranksAbove(ranked, best)) {
      second = best
      best = ranked
    } else if (second === null || ranksAbove(ranked, second)) {
      second = ranked
    }
  }
  return { active: best?.key ?? null, previous: second?.key ?? null }
}

interface Ranked {
  readonly key: string
  // Not gone at the Step: a live Card ranks above every gone one.
  readonly live: boolean
  readonly step: number
  readonly rank: number
  readonly appearsAt: number
  readonly index: number
}

// Whether `a` ranks above `b`: live before gone, then a later Step, then a stronger touch, then the later appearance, then the
// higher index.
function ranksAbove(a: Ranked, b: Ranked): boolean {
  if (a.live !== b.live) return a.live
  if (a.step !== b.step) return a.step > b.step
  if (a.rank !== b.rank) return a.rank > b.rank
  if (a.appearsAt !== b.appearsAt) return a.appearsAt > b.appearsAt
  return a.index > b.index
}

export interface FoldedCards {
  // True when every Card is shown ("Show fewer" is offered); false when the others are folded ("+ N more").
  readonly open: boolean
  // The Cards the row stands for, in the order they are drawn (for their titles).
  readonly cards: readonly { readonly key: string; readonly title: string }[]
}

// The canvas the Scene draws: the Cards of the Step after folding, and the folded row (null when there is none).
export type FocusedCanvas = CanvasScene & { readonly folded: FoldedCards | null }

export const NO_FOCUSED_CANVAS: FocusedCanvas = { ...NO_CANVAS, folded: null }

// The keys of the Cards that stay drawn at Step k: the Cards of the active and previous Structures, and of the pinned ones.
function shownCardKeys(store: TraceStore, k: number, prefs: CardPrefs): Set<string> {
  const table = focusOf(store)
  const { active, previous } = focusAt(store, k, prefs)
  const pinned = table.keys.filter((key) => prefs[key]?.pinned === true)
  return new Set([active, previous, ...pinned].flatMap((key) => (key === null ? [] : [table.cardOf.get(key) ?? key])))
}

// The Cards drawn at Step k (canvasAt), after folding. `open` is the user's "View all" choice: then every Card is drawn, the
// active, previous and pinned ones first and the others below them in order of appearance (ticket 84, D111), and the row
// offers "Show fewer". Otherwise the Cards that are neither active, previous nor pinned are folded: they are given hidden
// for this one canvasAt call, so their Labels and overlays follow them, as for a Card the user hid.
export function focusedCanvasAt(
  store: TraceStore,
  k: number,
  prefs: CardPrefs,
  open: boolean,
  hovered: number | null = null,
  selectedId: number | null = null,
  previewId: number | null = null,
): FocusedCanvas {
  const table = focusOf(store)
  const shown = shownCardKeys(store, k, prefs)
  if (open) {
    const canvas = canvasAt(store, k, prefs, hovered, selectedId, previewId)
    const rest = canvas.cards.filter((card) => !shown.has(card.key))
    const cards = activeFirst([...canvas.cards.filter((card) => shown.has(card.key)), ...rest], store, k, prefs)
    return numbered({ ...canvas, cards, folded: rest.length === 0 ? null : { open: true, cards: rest.map(cardRef) } }, table)
  }
  const folding: Record<string, CardPref> = { ...prefs }
  for (const key of table.keys) {
    if (prefs[key]?.hidden === true || shown.has(table.cardOf.get(key) ?? key)) continue
    folding[key] = { ...prefs[key], hidden: true }
  }
  const canvas = canvasAt(store, k, folding, hovered, selectedId, previewId)
  // canvasAt lists the folded Structures with the hidden ones; the folded row lists the Cards among them (an overlay is not a
  // Card of its own), and the hidden row keeps only the Cards the user hid.
  const folded = canvas.hidden.filter((h) => prefs[h.key]?.hidden !== true && !table.cardOf.has(h.key))
  const userHidden = canvas.hidden.filter((h) => prefs[h.key]?.hidden === true)
  return numbered(
    {
      ...canvas,
      cards: activeFirst(canvas.cards, store, k, prefs),
      hidden: userHidden,
      folded: folded.length === 0 ? null : { open: false, cards: folded.map((h) => ({ key: h.key, title: h.title })) },
    },
    table,
  )
}

// The active Card on top, the previous one second (ticket 87, D114), then the others in the order they had (pinned ones first,
// then by appearance, D26). An inactive Card above the active one read as the one to watch. The sort is stable.
function activeFirst(cards: readonly CardScene[], store: TraceStore, k: number, prefs: CardPrefs): CardScene[] {
  const table = focusOf(store)
  const { active, previous } = focusAt(store, k, prefs)
  const cardKey = (key: string | null) => (key === null ? null : (table.cardOf.get(key) ?? key))
  const first = cardKey(active)
  const second = cardKey(previous)
  const rank = (card: CardScene) => (card.key === first ? 0 : card.key === second ? 1 : 2)
  return [...cards].sort((a, b) => rank(a) - rank(b))
}

// Repeated titles numbered by creation order (ticket 82, D109): when Cards drawn, folded or hidden at this Step share a title,
// each becomes `arr (1)`, `arr (2)`, … in order of first appearance, then of index; a unique title stays as it is. The Card
// headers and the hidden-Cards menu use the same numbers (ticket 85), so a hidden `arr (3)` is the Card titled `arr (3)` once shown.
function numbered(canvas: FocusedCanvas, table: FocusTable): FocusedCanvas {
  const order = new Map(table.entries.map((entry) => [entry.key, entry]))
  // Each Card once: with every Card shown, the folded row lists Cards that are also drawn.
  const all = new Map([...canvas.cards.map(cardRef), ...(canvas.folded?.cards ?? []), ...canvas.hidden].map((card) => [card.key, card.title]))
  const byTitle = new Map<string, string[]>()
  for (const [key, title] of all) byTitle.set(title, [...(byTitle.get(title) ?? []), key])
  const renamed = new Map<string, string>()
  for (const [title, keys] of byTitle) {
    if (keys.length < 2) continue
    const sorted = [...keys].sort((a, b) => {
      const x = order.get(a)
      const y = order.get(b)
      return (x?.appearsAt ?? 0) - (y?.appearsAt ?? 0) || (x?.index ?? 0) - (y?.index ?? 0)
    })
    sorted.forEach((key, i) => renamed.set(key, `${title} (${i + 1})`))
  }
  if (renamed.size === 0) return canvas
  const rename = <T extends { key: string; title: string }>(item: T): T => (renamed.has(item.key) ? { ...item, title: renamed.get(item.key)! } : item)
  return {
    ...canvas,
    cards: canvas.cards.map(rename),
    folded: canvas.folded === null ? null : { ...canvas.folded, cards: canvas.folded.cards.map(rename) },
    hidden: canvas.hidden.map(rename),
  }
}

function cardRef(card: CardScene): { key: string; title: string } {
  return { key: card.key, title: card.title }
}
