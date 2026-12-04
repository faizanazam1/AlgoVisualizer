// The legend's marks (DESIGN.md section 10; ticket 62): which marks the page draws anywhere in a Trace, worked out once
// over the whole Trace (ADR-0001). The current line is marked whenever a Step runs without an exception; the cell marks
// are read from the Cards drawn, at the Steps that can add one, with the Views chosen by default (no user choices) and the innermost
// Frame selected, so the legend never changes while scrubbing or while the user changes a View. Pure.
import type { TraceStore } from '../trace/traceStore'
import { analysisOf } from './analysis'
import { canvasAt, type CardScene } from './cards'
import type { ViewId } from './detect'
import { stringStructuresOf } from './strings'
import { structureChanges } from './changes'
import { anyRearranged } from './settled'

export type LegendMark = 'current' | 'read' | 'write' | 'band' | 'sorted' | 'visited' | 'queued'

// The order the legend lists them in.
export const LEGEND_MARKS: readonly LegendMark[] = ['current', 'read', 'write', 'band', 'sorted', 'visited', 'queued']

// The Views that draw cell marks (a graph draws its vertices and edges as written or read, ticket 65).
const MARKED_VIEWS: ReadonlySet<ViewId | undefined> = new Set<ViewId>(['array', 'heap', 'grid', 'graph'])

const cache = new WeakMap<TraceStore, readonly LegendMark[]>()

function collect(body: CardScene['body'], found: Set<LegendMark>): void {
  switch (body.kind) {
    case 'array':
    case 'heap':
      for (const row of body.rows) {
        if (row.reads.length > 0) found.add('read')
        if (row.writes.length > 0) found.add('write')
        if (row.bands.length > 0) found.add('band')
        if (row.sorted.length > 0) found.add('sorted')
      }
      return
    case 'grid':
      if (body.reads.length > 0) found.add('read')
      if (body.writes.length > 0) found.add('write')
      for (const overlay of body.overlays) found.add(overlay.kind)
      return
    case 'graph':
      if (body.vertices.some((vertex) => vertex.read)) found.add('read')
      if (body.vertices.some((vertex) => vertex.written) || body.edges.some((edge) => edge.written)) found.add('write')
      for (const vertex of body.vertices) {
        if (vertex.visited) found.add('visited')
        if (vertex.queued) found.add('queued')
      }
      return
    default:
      return
  }
}

// The marks that occur in the Trace, in LEGEND_MARKS order; empty for a Trace with no Steps.
//
// Walking every Step through canvasAt costs seconds on a Trace at the Step cap, so the walk visits only the Steps that
// can add a mark, and stops once every mark the program can draw is found. A read or a band is drawn only on a line
// with a subscript (of the innermost Frame, which is selected by default); a write, a sorted cell, a visited or queued
// pair and a changed string only at a Step where its Structure changes (structureChanges). The cell marks need an array,
// heap or grid Card, or an indexed string; a sorted cell a list that some Step rearranges; a band needs a slice without a step;
// visited and queued need a grid overlay or a graph overlay (ticket 64), and a graph's marks also change when its vertices do.
export function legendMarksOf(store: TraceStore): readonly LegendMark[] {
  const cached = cache.get(store)
  if (cached) return cached
  const found = new Set<LegendMark>()
  for (let k = 0; k < store.length && !found.has('current'); k++) if (!store.step(k).exception) found.add('current')

  const analysis = analysisOf(store)
  const strings = stringStructuresOf(store)
  const marked = analysis.structures.filter((info) => MARKED_VIEWS.has(info.candidates[0]?.view) || info.overlayOn !== undefined)
  const subscripts = store.trace.hints.subscripts
  const possible = new Set<LegendMark>(found)
  if (marked.length > 0 || strings.length > 0) {
    possible.add('write')
    if (anyRearranged(store)) possible.add('sorted')
    if (subscripts.some((sub) => sub.kind === 'index')) possible.add('read')
    if (subscripts.some((sub) => sub.kind === 'slice' && !sub.stepped && sub.dim === undefined)) possible.add('band')
    for (const info of analysis.structures) {
      if (info.overlayOn !== undefined) possible.add(info.candidates[0]?.view === 'set' ? 'visited' : 'queued')
    }
  }
  // A graph overlay (ticket 64) marks its graph's vertices: visited for a set or dict, queued for a queue. It can be the only mark.
  const overlaid = analysis.structures.filter((info) => info.graphOn !== undefined)
  for (const info of overlaid) possible.add(info.candidates[0]?.view === 'queue' ? 'queued' : 'visited')

  const changes = structureChanges(store)
  const steps = new Set<number>()
  // A graph overlay's marks change with its Structure and with the graph's vertices (a vertex drawn later shows a mark).
  const changing = [...marked.map((info) => info.key), ...overlaid.flatMap((info) => [info.key, info.graphOn!]), ...strings.map((s) => s.key)]
  for (const key of changing) {
    for (const k of changes.get(key) ?? []) steps.add(k)
  }
  const lines = new Set(subscripts.map((sub) => `${sub.func}:${sub.line}`))
  for (let k = 0; k < store.length && found.size < possible.size; k++) {
    if (!steps.has(k)) {
      const stack = store.stackAt(k)
      const innermost = stack[stack.length - 1]
      if (innermost === undefined || !lines.has(`${innermost.func}:${store.step(k).line}`)) continue
    }
    for (const card of canvasAt(store, k, {}).cards) collect(card.body, found)
  }
  const marks = LEGEND_MARKS.filter((mark) => found.has(mark))
  cache.set(store, marks)
  return marks
}
