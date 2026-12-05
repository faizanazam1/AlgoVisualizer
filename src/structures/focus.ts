// Which Cards a Step shows (DESIGN.md sections 5 and 10; ticket 79, D106). A Structure (an indexed string too) is touched at
// a Step when it changes there (changes.ts), or when the innermost Frame is a function's and one of its locals refers to one
// of its members (a string: holds the string in its variable). Module locals do not touch anything: the module refers to
// everything. The Structures are ranked by their last touch: the most recent is active, the one before it previous. The
// ranking is worked out once per Trace (cached by TraceStore like changes.ts), so stepping never scans the Trace.
//
// The Cards drawn at a Step are those of the active and previous Structures and of the pinned ones; every other Card is
// folded into one row (Canvas.tsx) until the user shows all of them. The Scene filters with focusedCanvasAt, so cards.ts
// (canvasAt) is never changed for this.
import type { Frame } from '../trace/types'
import type { TraceStore } from '../trace/traceStore'
import { canvasAt, NO_CANVAS, type CanvasScene, type CardPref, type CardPrefs, type CardScene } from './cards'
import { analysisOf } from './analysis'
import { structureChanges } from './changes'
import { MODULE_FUNC } from './graphMarks'
import { stringRefKey, stringStructuresOf, type StringStructure } from './strings'

// The last touch of a Structure: the Step, and whether it was a change (a change beats a reference at the same Step).
interface Touch {
  readonly step: number
  readonly change: boolean
}

export interface FocusTable {
  // Per Step: the key of the active Structure and of the previous one, or null.
  readonly active: readonly (string | null)[]
  readonly previous: readonly (string | null)[]
  // Every Structure key, heap Structures and indexed strings alike.
  readonly keys: readonly string[]
  // The Card a Structure is drawn on, when it is not a Card of its own: an overlay (ticket 22) is drawn on its grid's Card.
  readonly cardOf: ReadonlyMap<string, string>
}

const cache = new WeakMap<TraceStore, FocusTable>()

// The focus table of a Trace, worked out on first use and kept for that Trace.
export function focusOf(store: TraceStore): FocusTable {
  let table = cache.get(store)
  if (!table) cache.set(store, (table = computeFocus(store)))
  return table
}

function computeFocus(store: TraceStore): FocusTable {
  const analysis = analysisOf(store)
  const strings = stringStructuresOf(store)
  const changes = structureChanges(store)

  // Where each Structure appears, and its index (the tie-break of a rank), by key.
  const meta = new Map<string, { appearsAt: number; index: number }>()
  const keyOfIndex = new Map<number, string>()
  const cardOf = new Map<string, string>()
  for (const info of analysis.structures) {
    meta.set(info.key, { appearsAt: info.appearsAt, index: info.index })
    keyOfIndex.set(info.index, info.key)
    if (info.overlayOn !== undefined) cardOf.set(info.key, info.overlayOn)
  }
  const stringAt = new Map<string, StringStructure>()
  for (const structure of strings) {
    meta.set(structure.key, { appearsAt: structure.runs[0].from, index: structure.index })
    stringAt.set(stringRefKey(structure.func, structure.keyVar), structure)
  }

  // The keys that change at each Step (changes.ts has them per key).
  const changedAt = new Map<number, string[]>()
  for (const [key, steps] of changes) {
    for (const k of steps) changedAt.set(k, [...(changedAt.get(k) ?? []), key])
  }

  const frames = new Map<number, Frame>()
  const last = new Map<string, Touch>()
  const active: (string | null)[] = []
  const previous: (string | null)[] = []
  store.trace.steps.forEach((step, k) => {
    for (const [key, frame] of Object.entries(step.frameDelta)) frames.set(Number(key), frame)
    // The Structures touched at this Step: `true` for a change, `false` for a reference. A change is recorded first.
    const touched = new Map<string, boolean>()
    for (const key of changedAt.get(k) ?? []) touched.set(key, true)
    const inner = step.stack.length > 0 ? frames.get(step.stack[step.stack.length - 1]) : undefined
    if (inner !== undefined && inner.func !== MODULE_FUNC) {
      for (const [name, value] of Object.entries(inner.locals)) {
        if (value.k === 'ref') {
          const index = analysis.structureOf.get(value.id)
          const key = index === undefined ? undefined : keyOfIndex.get(index)
          if (key !== undefined && !touched.has(key)) touched.set(key, false)
        } else if (value.k === 'prim' && typeof value.v === 'string') {
          const structure = stringAt.get(stringRefKey(inner.func, name))
          if (structure !== undefined && !touched.has(structure.key)) touched.set(structure.key, false)
        }
      }
    }
    for (const [key, change] of touched) last.set(key, { step: k, change })

    // The two most recent Structures: a later Step first, then a change, then the later appearance, then the higher index.
    let best: string | null = null
    let second: string | null = null
    for (const [key, touch] of last) {
      if (best === null || ranksAbove(key, touch, best, last.get(best)!, meta)) {
        second = best
        best = key
      } else if (second === null || ranksAbove(key, touch, second, last.get(second)!, meta)) {
        second = key
      }
    }
    active.push(best)
    previous.push(second)
  })
  return { active, previous, keys: [...meta.keys()], cardOf }
}

function ranksAbove(a: string, at: Touch, b: string, bt: Touch, meta: ReadonlyMap<string, { appearsAt: number; index: number }>): boolean {
  if (at.step !== bt.step) return at.step > bt.step
  if (at.change !== bt.change) return at.change
  const ma = meta.get(a)!
  const mb = meta.get(b)!
  if (ma.appearsAt !== mb.appearsAt) return ma.appearsAt > mb.appearsAt
  return ma.index > mb.index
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
  const structures = [table.active[k], table.previous[k], ...table.keys.filter((key) => prefs[key]?.pinned === true)]
  return new Set(structures.flatMap((key) => (key === null ? [] : [table.cardOf.get(key) ?? key])))
}

// The Card key a Structure is drawn on (its own key, or its grid's for an overlay). The Scene uses it for the Value strip.
export function cardKeyOf(store: TraceStore, key: string): string {
  return focusOf(store).cardOf.get(key) ?? key
}

// The Cards drawn at Step k (canvasAt), after folding. `open` is the user's "Show all" choice: then every Card is drawn and the
// row offers "Show fewer". Otherwise the Cards that are neither active, previous nor pinned are folded: they are given hidden
// for this one canvasAt call, so their Labels, overlays and Value strip entries follow them, as for a Card the user hid.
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
    const folded = canvas.cards.filter((card) => !shown.has(card.key)).map(cardRef)
    return { ...canvas, folded: folded.length === 0 ? null : { open: true, cards: folded } }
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
  return {
    ...canvas,
    hidden: userHidden,
    folded: folded.length === 0 ? null : { open: false, cards: folded.map((h) => ({ key: h.key, title: h.title })) },
  }
}

function cardRef(card: CardScene): { key: string; title: string } {
  return { key: card.key, title: card.title }
}
