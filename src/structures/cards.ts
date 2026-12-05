// The Cards drawn at one Step (DESIGN.md sections 5 and 10; tickets 11 and 12). Pure: it reads the whole-Trace
// analysis (analysis.ts) and the Step's heap and Frames, and returns a plain, serialisable description for the views.
import { formatValue } from '../app/format'
import type { Frame, ForLoop, HeapObj, StaticHints, Value } from '../trace/types'
import type { TraceStore } from '../trace/traceStore'
import { DETECTORS, VIEW_LABEL, type ShapeContext, type ViewId } from './detect'
import { analysisOf, KEY_SKIPPED, presentRoots, reachableOwners } from './analysis'
import { clampContent, clampedAxes, maxSize, orderCards, type Size } from './layout'
import { isSequence } from './containers'
import { arrayMarks, NO_ROW_MARKS, refIn, type Band, type IndexLabel, type RowId, type RowMarks } from './labels'
import { gridMatrixAt, intKeyCells, pairItemsOf, type GridBody, type GridMatrix, type GridOverlay } from './grid'
import { gridMarksAt, type GridMarks } from './gridMarks'
import { chainNamesOf, handleTagsOf, layoutLinked, listHandlesOf, listNodeIdsOf, type LinkedEdge, type LinkedNode, type LinkedRoom } from './linkedList'
import { NO_STRUCTURE_ROOM, type StructureRoom } from './rooms'
import type { Box } from './tags'
import type { TagSide } from './graphLayout'
import { memberIdsOf, NO_GRAPH_MARKS, type GraphMarks } from './graphMarks'
import { layoutTree, PARENT, type Instance, type TreeContext, type TreeFacts, type TreeKind, type TreeNodePos, type TreeRoom } from './tree'
import { structureChanges } from './changes'
import { moduleFrameOf, previewedFrameOf, selectedFrameOf } from './frames'
import { chipTextAt, graphNodeText, inlineAt, inlineText, MAX_INLINE_DEPTH, nodeText, objectText, treeNodeText, type ChipText } from './inline'
import { indexBindingsOf, labelLinesOf, type IndexBinding } from './indexBindings'
import {
  edgeGeometry,
  graphEdgesOf,
  graphStepOf,
  graphWritesOf,
  SELF_LOOP_SIZE,
  selfLoopGeometry,
  weightPillOf,
  type GraphPlan,
  type GraphStep,
} from './graphLayout'
import { exploredEdgeOf } from './explored'
import { heapTreeOf, type HeapTreeScene } from './heap'
import { sortedCells } from './settled'
import { slideSources } from './sliding'
import { shownRun, stringCells, stringItems, stringRefKey, stringStateAt, stringStructuresOf, type StringRun } from './strings'

// What the user chose for a Structure, kept per identity key (D38): the View, and pin or hide.
export interface CardPref {
  readonly view?: ViewId
  readonly pinned?: boolean
  readonly hidden?: boolean
}

export type CardPrefs = Readonly<Record<string, CardPref>>

export interface ArrayRow {
  // A list's (or an int-keyed dict's, D59) Heap object id, or an indexed string's identity key (ticket 13).
  readonly id: RowId
  // The items drawn as cells, one per item, then a "…+N" marker when items were dropped.
  readonly cells: readonly string[]
  // For each item, the Heap id of the node it draws as a Chip (ticket 17), or null for a value drawn as text.
  readonly chipIds: readonly (number | null)[]
  // How many items there are; a ghost cell (D37) sits at index `count`, just past the last item.
  readonly count: number
  // Index Labels on this row's cells (or at its edges), and slice bands (ticket 12).
  readonly labels: readonly IndexLabel[]
  readonly bands: readonly Band[]
  // Cells the current line reads, and cells changed at this Step (ticket 12).
  readonly reads: readonly number[]
  readonly writes: readonly number[]
  // The Step this row is drawn at, and the Step before it (null at the first Step). `from[j]` is the cell of the Step
  // before that cell j came from, matched by value when the list was rearranged (ticket 20), or -1 for a new cell.
  readonly step: number
  readonly previous: number | null
  readonly from: readonly number[]
  // Cells that already hold their final value and never change again (ticket 20; the sorted region).
  readonly sorted: readonly number[]
  // The most Index Labels a cell can stack in this program (labelLinesOf, ticket 60): the room under each cell.
  readonly lines: number
}

// How a list's cells move from the Step before (ticket 20). Worked out per drawn list at each Step.
export interface Slide {
  readonly previous: number | null
  readonly from: readonly number[]
  readonly sorted: readonly number[]
}

export interface ArrayBody {
  readonly kind: 'array'
  readonly rows: readonly ArrayRow[]
}

// A heap (ticket 19): each heap's array row, and the same items as its mirrored tree (heap.ts).
export interface HeapBody {
  readonly kind: 'heap'
  readonly rows: readonly ArrayRow[]
  readonly trees: readonly HeapTreeScene[]
}

export interface RawBlock {
  readonly id: number
  readonly lines: readonly string[]
}

export interface RawBody {
  readonly kind: 'raw'
  readonly blocks: readonly RawBlock[]
}

// A value drawn inside a container View (ticket 14; D28): plain text, or a container drawn as a mini View. Level 1 is an
// item of the Card's own container, level 2 an item of that item, and deeper containers collapse to text.
export type Inline =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'seq'; readonly type: 'list' | 'deque' | 'set'; readonly items: readonly Inline[]; readonly more: number }
  | { readonly kind: 'map'; readonly entries: readonly HashEntry[]; readonly more: number }
  // A node (an instance) drawn as a Chip: its Heap id and its text (ticket 17).
  | { readonly kind: 'chip'; readonly id: number; readonly text: string }
  // A tuple that holds a reference, such as `(node, depth)`, with its items drawn inline (ticket 17).
  | { readonly kind: 'tuple'; readonly items: readonly Inline[]; readonly more: number }

export interface HashEntry {
  readonly key: string
  readonly value: Inline
}

// One stack, queue or set row per root container, in order. `more` counts the items dropped by the cap (DESIGN.md section 9).
export interface SeqRow {
  readonly id: number
  readonly items: readonly Inline[]
  readonly more: number
}

export interface SeqBody {
  readonly kind: 'stack' | 'queue' | 'set'
  readonly rows: readonly SeqRow[]
}

export interface HashMapBody {
  readonly kind: 'hashMap'
  readonly maps: readonly { readonly id: number; readonly entries: readonly HashEntry[]; readonly more: number }[]
}

export interface LinkedNodeScene extends LinkedNode {
  // The node's values that are not links, as text.
  readonly text: string
  // The Selected Frame's variables that point at this node (D27), in local order.
  readonly labels: readonly string[]
}

export interface LinkedBody {
  readonly kind: 'linked'
  // The content size of the drawing (not clamped: the Card scrolls inside it).
  readonly width: number
  readonly height: number
  readonly doubly: boolean
  readonly nodes: readonly LinkedNodeScene[]
  readonly edges: readonly LinkedEdge[]
  // What the list handles above the chain show, as the tree's caption does (`LinkedList (size=3)`); null without a handle (ticket 77).
  readonly caption: string | null
  // The room the layout reserved, for redrawing arrows while nodes move (linkedEdgePath, ticket 61).
  readonly room: LinkedRoom
}

export interface TreeNodeScene {
  readonly id: number
  readonly x: number
  readonly y: number
  // The node's values as text; a node with none shows its class (as a linked list node does).
  readonly text: string
  // The hover text: the text, and the parent's text when there is a parent (`parent` is never drawn, ticket 16).
  readonly title: string
  // The Selected Frame's variables that point at this node, or at a handle holding it (D27), in local order.
  readonly labels: readonly string[]
}

export interface TreeEdgeScene {
  readonly from: number
  readonly to: number
  readonly d: string
  // The edge label of a trie (the dict key), or null.
  readonly label: string | null
  readonly lx: number
  readonly ly: number
}

export interface TreeBody {
  readonly kind: 'tree'
  readonly shape: TreeKind
  readonly width: number
  readonly height: number
  // What holds the tree, e.g. "Trie" or "BST (size=3)"; null when no handle holds it.
  readonly caption: string | null
  readonly nodes: readonly TreeNodeScene[]
  readonly edges: readonly TreeEdgeScene[]
  // The height of a row's strip, for redrawing edges while nodes move (treeEdgeOf, ticket 61).
  readonly strip: number
}

// A graph (ticket 52): a vertex on its circle, drawn when it is present at this Step, and the arrows between the vertices.
export interface GraphVertexScene {
  // The vertex id (the key's text, the index, or the Heap id of a node: see graphLayout.ts).
  readonly id: string
  // The Heap id of a node graph's node (for the Chip hover highlight), or null for an adjacency dict or list.
  readonly node: number | null
  readonly x: number
  readonly y: number
  readonly text: string
  // The Labels on this vertex (ticket 52, D27, D37), in the order of the Selected Frame's locals.
  readonly labels: readonly string[]
  // The side its tags sit on, away from the circle's centre (ticket 60).
  readonly side: TagSide
  // Written at this Step: new since the Step before (ticket 65). Drawn in the write style.
  readonly written: boolean
  // Read on the current line: a subscript `graph[node]` through an Index binding names this vertex (ticket 65; D18, D37).
  readonly read: boolean
  // Ticket 64: the vertex is a member of a visited set or dict, or of a queue, that overlays this graph at this Step.
  readonly visited: boolean
  readonly queued: boolean
}

export interface GraphEdgeScene {
  // `from->to`, or `lo->hi` for a mutual edge (no arrowheads).
  readonly id: string
  readonly mutual: boolean
  readonly d: string
  // The weight of a weighted edge (`(v, w)` or an inner dict's value), or null.
  readonly weight: string | null
  // The weight's pill (ticket 67): its box in the Card, or null when there is no weight.
  readonly pill: Box | null
  // Written at this Step: new, or its weight changed (ticket 65). Drawn in the write style.
  readonly written: boolean
  // The edge the Selected Frame's loop is walking along (ticket 66, explored.ts): drawn in the accent colour, thicker.
  readonly explored: boolean
}

export interface GraphBody {
  readonly kind: 'graph'
  readonly width: number
  readonly height: number
  readonly vertices: readonly GraphVertexScene[]
  readonly edges: readonly GraphEdgeScene[]
}

export interface RecordTable {
  readonly id: number
  readonly cls: string
  readonly rows: readonly { readonly name: string; readonly value: Inline }[]
}

export interface RecordBody {
  readonly kind: 'record'
  readonly tables: readonly RecordTable[]
}

export interface CardScene {
  readonly key: string
  readonly index: number
  readonly appearsAt: number
  readonly title: string
  readonly view: ViewId
  // The valid Candidates, best first: the "View as" choices.
  readonly views: readonly { readonly view: ViewId; readonly label: string }[]
  // The "+ Add view" choices (ticket 43, D74): the Views that are not Candidates and hold at some Step. Empty for indexed strings.
  readonly added: readonly { readonly view: ViewId; readonly label: string }[]
  readonly greyed: boolean
  // Forced Views (`# viz:`, ticket 23) that cannot take effect on this Card, shown as small warnings.
  readonly warnings: readonly string[]
  readonly pinned: boolean
  // The node the pointer hovers, when this Structure holds it: its Card draws it highlighted (ticket 17), or null.
  readonly highlight: number | null
  // Whether the Structure changed at an earlier or a later Step: enables the "◀ change" and "change ▶" buttons (ticket 24).
  readonly changes: { readonly back: boolean; readonly forward: boolean }
  // The content size, clamped to the Card maximum (layout.ts); it is the same at every Step.
  readonly size: Size
  // Whether the unclamped content is over the Card maximum on each axis (ticket 57, D78): the Card scrolls on those axes.
  readonly clamped: { readonly width: boolean; readonly height: boolean }
  readonly body: ArrayBody | HeapBody | RawBody | SeqBody | HashMapBody | LinkedBody | TreeBody | RecordBody | GraphBody | GridBody
}

// A set, queue or stack drawn as the visited overlay on a grid Card (ticket 22). It has no Card of its own while it is
// drawn on the grid; this control sits under that grid's Card, with its View choice.
export interface OverlayControl {
  readonly key: string
  readonly title: string
  // The identity key of the grid Card it is drawn on.
  readonly onto: string
  readonly view: ViewId
  readonly views: readonly { readonly view: ViewId; readonly label: string }[]
}

export interface CanvasScene {
  readonly cards: readonly CardScene[]
  readonly hidden: readonly { readonly key: string; readonly title: string }[]
  // The variables of the Selected Frame drawn at this Step, as Index Labels or as an indexed string's Card (ticket 13).
  // The Value strip that left them out is gone (ticket 78, D105); tests still read which names are drawn (D37).
  readonly labelled: readonly string[]
  readonly overlays: readonly OverlayControl[]
  // Warnings about `# viz:` comments for the whole Trace (ticket 23).
  readonly notes: readonly string[]
}

export const NO_CANVAS: CanvasScene = { cards: [], hidden: [], labelled: [], overlays: [], notes: [] }

// A Card's clamped content size, and which of its axes were clamped (ticket 57, D78): a clamped axis scrolls inside the Card.
function sizeOf(content: Size): Pick<CardScene, 'size' | 'clamped'> {
  return { size: clampContent(content), clamped: clampedAxes(content) }
}

function linkedBody(members: readonly number[], shape: ShapeContext, labelFrame: Frame | undefined, chip: ChipText, room: LinkedRoom): LinkedBody {
  const { heap } = shape
  // The chain is the members that are not list handles; a list handle is captioned above it and its attributes tag its nodes (ticket 77).
  const nodes = listNodeIdsOf(members, shape)
  const layout = layoutLinked(nodes, heap, room)
  const chains = chainNamesOf(nodes, heap)
  const drawn = new Set(layout.nodes.map((node) => node.id))
  // The Selected Frame's variables that point at a node are Labels on that node (D27, ticket 15), then the handles' tags.
  const labels = new Map<number, string[]>()
  for (const [name, value] of Object.entries(labelFrame?.locals ?? {})) {
    if (value.k !== 'ref' || !drawn.has(value.id)) continue
    labels.set(value.id, [...(labels.get(value.id) ?? []), name])
  }
  const handles = listHandlesOf(members, shape)
  for (const [id, names] of handleTagsOf(handles, shape)) {
    if (drawn.has(id)) labels.set(id, [...(labels.get(id) ?? []), ...names])
  }
  const captions = handles.map((handle) => captionOf(handle))
  return {
    kind: 'linked',
    width: layout.size.width,
    height: layout.size.height,
    doubly: layout.doubly,
    room,
    caption: captions.length > 0 ? captions.join('; ') : null,
    nodes: layout.nodes.map((node) => {
      const obj = heap.get(node.id)!
      return {
        ...node,
        text: nodeText(obj, heap, obj.t === 'instance' ? chains.get(obj.cls) : undefined, chip),
        labels: labels.get(node.id) ?? [],
      }
    }),
    edges: layout.edges,
  }
}

// What a handle shows above its tree: its class, and its plain attributes, as in `BST (size=3)`.
function captionOf(obj: Instance): string {
  const plain = Object.entries(obj.attrs).filter(([, value]) => value.k === 'prim' || value.k === 'big' || value.k === 'float')
  return plain.length === 0 ? obj.cls : `${obj.cls} (${plain.map(([name, value]) => `${name}=${formatValue(value)}`).join(', ')})`
}

// The binary, n-ary or trie drawing of the members at this Step (tickets 16; DESIGN.md section 7).
function treeBodyAt(
  view: TreeKind,
  members: readonly number[],
  heap: ReadonlyMap<number, HeapObj>,
  facts: TreeFacts,
  labelFrame: Frame | undefined,
  chip: ChipText,
  room: TreeRoom,
): TreeBody {
  const ctx: TreeContext = { heap, classes: facts.classes, handleClasses: facts.handleClasses }
  const layout = layoutTree(members, ctx, view, room)
  if (layout === null) return { kind: 'tree', shape: view, width: 0, height: 0, caption: null, nodes: [], edges: [], strip: 0 }
  const byId = new Map(layout.nodes.map((node) => [node.id, node]))
  // The Selected Frame's variables: a variable on a node labels it; one on a handle labels the nodes the handle holds (D27).
  const labels = new Map<number, string[]>()
  const handleNodes = new Map(layout.handles.map((handle) => [handle.id, handle.nodes.filter((id) => byId.has(id))]))
  for (const [name, value] of Object.entries(labelFrame?.locals ?? {})) {
    if (value.k !== 'ref') continue
    const targets = byId.has(value.id) ? [value.id] : (handleNodes.get(value.id) ?? [])
    for (const id of targets) labels.set(id, [...(labels.get(id) ?? []), name])
  }
  const textOf = (node: TreeNodePos) => treeNodeText(node.obj, node.slots, heap, chip)
  const nodes: TreeNodeScene[] = layout.nodes.map((node) => {
    const text = textOf(node)
    const parent = node.obj.attrs[PARENT] as Value | undefined
    const parentNode = parent?.k === 'ref' ? byId.get(parent.id) : undefined
    return {
      id: node.id,
      x: node.x,
      y: node.y,
      text,
      title: parentNode === undefined ? text : `${text} (parent ${textOf(parentNode)})`,
      labels: labels.get(node.id) ?? [],
    }
  })
  const captions = layout.handles.flatMap((handle) => {
    const obj = heap.get(handle.id)
    return obj?.t === 'instance' ? [captionOf(obj)] : []
  })
  return {
    kind: 'tree',
    shape: view,
    width: layout.size.width,
    height: layout.size.height,
    caption: captions.length > 0 ? captions.join('; ') : null,
    nodes,
    edges: layout.edges.map((edge) => ({ from: edge.from, to: edge.to, d: edge.d, label: edge.label, lx: edge.lx, ly: edge.ly })),
    strip: layout.strip,
  }
}

// The record View (ticket 16): one table per instance, its attributes as rows; containers are drawn inline (D28).
function recordBodyAt(members: readonly number[], heap: ReadonlyMap<number, HeapObj>, chip: ChipText): RecordBody {
  const tables = members.flatMap((id): RecordTable[] => {
    const obj = heap.get(id)
    if (obj?.t !== 'instance') return []
    const rows = Object.entries(obj.attrs).map(([name, value]) => ({ name, value: inlineAt(value, heap, 1, chip) }))
    return [{ id, cls: obj.cls, rows }]
  })
  return { kind: 'record', tables }
}

// The graph View at this Step (ticket 52; D16): the vertices present, on the places of the layout worked out over the whole
// Trace, and the arrows between them. A node graph labels a vertex with the Selected Frame's variables that point at its node
// (D27). An adjacency dict or list labels the vertex whose key is the value of a Selected Frame variable that subscripts the
// graph (`graph[node]`, an Index binding, D57); those names count as labelled, as index Labels do (D37).
// Returns the names drawn that way, for the caller. The edge the Selected Frame's loop walks along is explored (ticket 66).
function graphBodyAt(
  plan: GraphPlan,
  roots: readonly number[],
  present: readonly number[],
  heap: ReadonlyMap<number, HeapObj>,
  facts: TreeFacts,
  labelFrame: Frame | undefined,
  moduleFrame: Frame | undefined,
  bindings: readonly IndexBinding[],
  before: GraphStep | null,
  hints: StaticHints,
  marks: GraphMarks,
  selected: Frame,
  loops: readonly ForLoop[],
): { body: GraphBody; labelled: string[] } {
  const step = graphStepOf(plan.kind, roots.map((id) => heap.get(id)!), present, heap)
  const reads = plan.kind === 'node' || labelFrame === undefined ? new Set<string>() : graphReadsOf(labelFrame, roots, heap, moduleFrame, bindings, hints)
  const places = new Map(plan.layout.places.map((p) => [p.id, p] as const))
  const order = new Map(plan.layout.places.map((p, i) => [p.id, i] as const))
  const edgeList = graphEdgesOf(step, order)
  const exploredId = exploredEdgeOf({ kind: plan.kind, selected, moduleFrame, loops, heap, roots, edges: edgeList })
  const vertexIds = step.vertices.filter((id) => places.has(id))
  const drawn = new Set(vertexIds)
  const presentSet = new Set(present)
  const locals = Object.entries(labelFrame?.locals ?? {})
  const labels = new Map<string, string[]>()
  const labelled: string[] = []
  const label = (id: string, name: string) => labels.set(id, [...(labels.get(id) ?? []), name])
  if (plan.kind === 'node') {
    for (const [name, value] of locals) {
      if (value.k === 'ref' && presentSet.has(value.id) && drawn.has(String(value.id))) label(String(value.id), name)
    }
  } else if (labelFrame !== undefined) {
    // A binding's array points at this graph when it resolves (local first, then global, D77) to a member of it.
    const points = (array: string) => {
      const id = refIn(labelFrame, array, heap, moduleFrame)
      return id !== null && presentSet.has(id)
    }
    for (const [name, value] of locals) {
      if (value.k !== 'prim') continue
      const id = inlineText(value, heap, 1)
      if (!drawn.has(id)) continue
      const subscripts = bindings.some((b) => b.func === labelFrame.func && b.index === name && b.dim === undefined && points(b.array))
      if (!subscripts) continue
      label(id, name)
      labelled.push(name)
    }
  }
  const writes = graphWritesOf(before, step, edgeList)
  const vertices: GraphVertexScene[] = vertexIds.map((id) => {
    const place = places.get(id)!
    const node = plan.kind === 'node' ? Number(id) : null
    const obj = node === null ? undefined : heap.get(node)
    const text = obj === undefined ? id : graphNodeText(obj, heap, facts)
    return {
      id,
      node,
      x: place.x,
      y: place.y,
      side: place.side,
      text,
      labels: labels.get(id) ?? [],
      written: writes.vertices.has(id),
      read: reads.has(id),
      visited: marks.visited.has(id),
      queued: marks.queued.has(id),
    }
  })
  const edges: GraphEdgeScene[] = edgeList.map((edge) => {
    const geometry =
      edge.from === edge.to
        ? selfLoopGeometry(places.get(edge.from)!, plan.layout.loops.get(edge.from) ?? SELF_LOOP_SIZE)
        : edgeGeometry(places.get(edge.from)!, places.get(edge.to)!, plan.layout.bends.get(edge.id))
    const pill = edge.weight === null ? null : weightPillOf(plan.layout, edge.from, edge.to, edge.weight)
    return {
      id: edge.id,
      mutual: edge.mutual,
      d: geometry.d,
      weight: edge.weight,
      pill,
      written: writes.edges.has(edge.id),
      explored: edge.id === exploredId,
    }
  })
  return { body: { kind: 'graph', width: plan.layout.size.width, height: plan.layout.size.height, vertices, edges }, labelled }
}

// The vertices the current line reads (ticket 65; D18, D37): a subscript `graph[node]` on the Selected Frame's line, where
// `graph` is the adjacency container of the graph (one of its roots) and `node` is an Index binding of that container. The
// vertex whose key is node's value is read. The key comes from the Frame's locals, as Index Labels do, so no user code runs.
// Returns the vertex ids (the same text as graphStepOf's ids).
function graphReadsOf(
  frame: Frame,
  roots: readonly number[],
  heap: ReadonlyMap<number, HeapObj>,
  moduleFrame: Frame | undefined,
  bindings: readonly IndexBinding[],
  hints: StaticHints,
): Set<string> {
  const reads = new Set<string>()
  const onGraph = (array: string) => {
    const id = refIn(frame, array, heap, moduleFrame)
    return id !== null && roots.includes(id)
  }
  for (const sub of hints.subscripts) {
    if (sub.kind !== 'index' || sub.dim !== undefined || sub.func !== frame.func || sub.line !== frame.line) continue
    if (sub.index?.k !== 'name' || !onGraph(sub.array)) continue
    const name = sub.index.id
    const value = frame.locals[name]
    if (value === undefined) continue
    if (!bindings.some((b) => b.func === frame.func && b.index === name && b.dim === undefined && onGraph(b.array))) continue
    reads.add(inlineText(value, heap, 1))
  }
  return reads
}

// The graph at the Step before Step k (ticket 65), or null when no member of the Structure was in the Heap then, so that its
// first Step writes nothing. Worked out from the same members and roots as the Step itself.
function graphBeforeAt(store: TraceStore, k: number, members: readonly number[], kind: GraphPlan['kind']): GraphStep | null {
  if (k === 0) return null
  const heap = store.heapAt(k - 1)
  const { present, roots } = presentRoots(members, heap)
  if (present.length === 0) return null
  return graphStepOf(kind, roots.map((id) => heap.get(id)!), present, heap)
}

// The Heap id of the node a cell draws as a Chip (ticket 17), or null for a value drawn as text.
function chipIdOf(value: Value, heap: ReadonlyMap<number, HeapObj>): number | null {
  return value.k === 'ref' && heap.get(value.id)?.t === 'instance' ? value.id : null
}

// The array rows of the lists and int-keyed dicts among `roots` at Step k (tickets 11 to 13, 20 and 22; D59). The array
// and heap Views share them.
function arrayRowsAt(
  roots: readonly number[],
  heap: ReadonlyMap<number, HeapObj>,
  marks: ReadonlyMap<RowId, RowMarks>,
  slides: ReadonlyMap<number, Slide>,
  k: number,
  chip: ChipText,
  lines: number,
): ArrayRow[] {
  const rows: ArrayRow[] = []
  for (const id of roots) {
    const obj = heap.get(id)!
    // A dict with int keys is drawn as an array of its values (D59); it has no Labels, reads or slides of its own.
    if (obj.t === 'dict') {
      rows.push(intKeyRow(id, obj, heap, k, chip, lines))
      continue
    }
    if (obj.t !== 'list') continue
    const cells = obj.items.map((v) => inlineText(v, heap, 0, chip))
    if (obj.truncated !== undefined) cells.push(`…+${obj.truncated}`)
    const chipIds = obj.items.map((v) => chipIdOf(v, heap))
    const row = marks.get(id) ?? NO_ROW_MARKS
    const slide = slides.get(id) ?? { previous: null, from: [], sorted: [] }
    rows.push({
      id,
      cells,
      chipIds,
      count: obj.items.length,
      labels: row.labels,
      bands: row.bands,
      reads: row.reads,
      writes: row.writes,
      step: k,
      previous: slide.previous,
      from: slide.from,
      sorted: slide.sorted,
      lines,
    })
  }
  return rows
}

// A dict with int keys drawn as an array (D59): cell i is the value of key i, and an empty cell where the key is missing.
function intKeyRow(id: number, obj: HeapObj & { t: 'dict' }, heap: ReadonlyMap<number, HeapObj>, k: number, chip: ChipText, lines: number): ArrayRow {
  const count = intKeyCells(obj) ?? 0
  const cells = Array.from({ length: count }, () => '')
  const chipIds: (number | null)[] = Array.from({ length: count }, () => null)
  for (const [key, value] of obj.entries) {
    if (key.k === 'prim' && typeof key.v === 'number') {
      cells[key.v] = inlineText(value, heap, 0, chip)
      chipIds[key.v] = chipIdOf(value, heap)
    }
  }
  return {
    id,
    cells,
    chipIds,
    count,
    labels: [],
    bands: [],
    reads: [],
    writes: [],
    step: k,
    previous: null,
    from: [],
    sorted: [],
    lines,
  }
}

// The body of a grid Card (tickets 21 and 22): each cell's text, the Labels, the highlights and the overlay cells. A grid
// cell is never a node (gridFits takes primitives only), so its text is the value's text; `chip` keeps the node rule of
// the other Views if one ever is. `grid` is undefined only when the Structure is not a grid at this Step.
function gridBodyAt(
  grid: GridMatrix | undefined,
  marks: GridMarks | undefined,
  overlays: readonly GridOverlay[],
  heap: ReadonlyMap<number, HeapObj>,
  chip: ChipText,
): GridBody {
  const cells = (grid?.cells ?? []).map((row) => row.map((value) => (value === undefined ? '' : inlineText(value, heap, 0, chip))))
  const inside = (labels: readonly IndexLabel[] = []) =>
    labels.flatMap((label) => (label.edge === undefined ? [{ at: label.cell ?? 0, text: label.text }] : []))
  const edges = [...(marks?.rows ?? []), ...(marks?.cols ?? [])].flatMap((label) => (label.edge === undefined ? [] : [label.text]))
  return {
    kind: 'grid',
    rowCount: cells.length,
    colCount: grid?.cols ?? 0,
    cells,
    rowLabels: inside(marks?.rows),
    colLabels: inside(marks?.cols),
    edges,
    reads: marks?.reads ?? [],
    writes: marks?.writes ?? [],
    overlays,
  }
}

// Whether an added View (ticket 43) holds at one Step: one of its detectors fits the Structure's present members, the check
// the analysis makes at every Step (analysis.ts). A Step where it does not hold draws the raw value (D74).
function addedHoldsAt(
  view: ViewId,
  present: readonly number[],
  roots: readonly number[],
  heap: ReadonlyMap<number, HeapObj>,
  ctx: ShapeContext,
): boolean {
  const shape = { ids: present, members: present.map((id) => heap.get(id)!), roots: roots.map((id) => heap.get(id)!), ctx }
  return DETECTORS.some((detector) => detector.view === view && detector.fits(shape))
}

function bodyAt(
  view: ViewId,
  members: readonly number[],
  roots: readonly number[],
  heap: ReadonlyMap<number, HeapObj>,
  marks: ReadonlyMap<RowId, RowMarks>,
  labelFrame: Frame | undefined,
  shape: ShapeContext,
  k: number,
  slides: ReadonlyMap<number, Slide>,
  chip: ChipText,
  room: StructureRoom,
  lines: number,
): CardScene['body'] {
  if (view === 'linked') return linkedBody(members, shape, labelFrame, chip, room.linked)
  if (view === 'binary' || view === 'nary' || view === 'trie') return treeBodyAt(view, members, heap, shape, labelFrame, chip, room.tree)
  if (view === 'record') return recordBodyAt(members, heap, chip)
  if (view === 'stack' || view === 'queue' || view === 'set') {
    const rows = roots.flatMap((id): SeqRow[] => {
      const obj = heap.get(id)!
      const holds = view === 'set' ? obj.t === 'set' : isSequence(obj)
      if (!holds || obj.t === 'instance' || obj.t === 'dict') return []
      return [{ id, items: obj.items.map((v) => inlineAt(v, heap, 1, chip)), more: obj.truncated ?? 0 }]
    })
    return { kind: view, rows }
  }
  if (view === 'hashMap') {
    const maps = roots.flatMap((id) => {
      const obj = heap.get(id)!
      if (obj.t !== 'dict') return []
      const entries = obj.entries.map(([k, v]) => ({
        key: inlineText(k, heap, MAX_INLINE_DEPTH, chip),
        value: inlineAt(v, heap, 1, chip),
      }))
      return [{ id, entries, more: obj.truncated ?? 0 }]
    })
    return { kind: 'hashMap', maps }
  }
  if (view === 'array') return { kind: 'array', rows: arrayRowsAt(roots, heap, marks, slides, k, chip, lines) }
  if (view === 'heap') {
    // A heap is never shaded as sorted: heappush and heappop reorder it, and it is not a sorted list (ticket 19).
    const rows = arrayRowsAt(roots, heap, marks, slides, k, chip, lines).map((row) => ({ ...row, sorted: [] }))
    return { kind: 'heap', rows, trees: rows.map(heapTreeOf) }
  }
  const blocks = members.map((id) => {
    const obj = heap.get(id)!
    if (obj.t !== 'instance') return { id, lines: [objectText(obj, heap, 0, chip)] }
    const attrs = Object.entries(obj.attrs).map(([name, v]) => `${name} = ${inlineText(v, heap, 1, chip)}`)
    return { id, lines: [obj.cls, ...attrs] }
  })
  return { kind: 'raw', blocks }
}

// Whether a sorted list of change Steps has a change before and after Step k (its first and last entries decide).
function changesAround(steps: readonly number[], k: number): { back: boolean; forward: boolean } {
  return { back: steps.length > 0 && steps[0] < k, forward: steps.length > 0 && steps[steps.length - 1] > k }
}

// The cell movement of a list drawn at Step k: value-matched sources and the sorted region (ticket 20). A list that did
// not change at this Step keeps its cells in place.
function slideOf(store: TraceStore, k: number, id: number, items: readonly Value[]): Slide {
  const previous = k > 0 ? k - 1 : null
  const sorted = sortedCells(store, id, k, items.length)
  // An unchanged list keeps its cells; only a changed one is matched against the Step before.
  if (!(String(id) in store.step(k).heapDelta)) return { previous, from: items.map((_, j) => j), sorted }
  const before = previous === null ? undefined : store.heapAt(previous).get(id)
  const prior = before?.t === 'list' ? before.items : null
  return { previous, from: prior === null ? items.map(() => -1) : slideSources(prior, items), sorted }
}

// Where a container of the Frame holds one of `roots`, as Python would write it: `tasks[0]`, `queue[1]`, `by_name['x']`, `clones[1]`
// (ticket 71). The first local (in order, skipping `self` and `cls`) whose list, deque or dict holds a
// root directly; null when none does.
function heldAt(frame: Frame | undefined, roots: ReadonlySet<number>, heap: ReadonlyMap<number, HeapObj>, chip: ChipText): string | null {
  if (frame === undefined) return null
  for (const [name, value] of Object.entries(frame.locals)) {
    if (KEY_SKIPPED.has(name) || value.k !== 'ref') continue
    const obj = heap.get(value.id)
    if (obj === undefined) continue
    if (obj.t === 'list' || obj.t === 'deque') {
      const index = obj.items.findIndex((item) => item.k === 'ref' && roots.has(item.id))
      if (index >= 0) return `${name}[${index}]`
    } else if (obj.t === 'dict') {
      const entry = obj.entries.find(([, item]) => item.k === 'ref' && roots.has(item.id))
      if (entry === undefined) continue
      // A key that is an object is named by its Chip text (`clones[1]` for a node whose value is 1).
      const key = entry[0]
      const keyObj = key.k === 'ref' ? heap.get(key.id) : undefined
      return `${name}[${key.k === 'ref' && keyObj?.t === 'instance' ? chip(key.id, keyObj) : inlineText(key, heap, 1)}]`
    }
  }
  return null
}

// The Cards at Step k, in the order they are drawn, and the hidden ones that can be shown again.
// `hovered` is the node the pointer is on (a Chip elsewhere, ticket 17): the Card holding it draws it highlighted.
// `selectedId` is the Selected Frame (ticket 18; the innermost Frame when null or when it is not on the stack). Titles
// follow it. The Labels follow `previewId` instead while the pointer is on another Frame on the stack, and
// the Scene fades them (D61).
export function canvasAt(
  store: TraceStore,
  k: number,
  prefs: CardPrefs,
  hovered: number | null = null,
  selectedId: number | null = null,
  previewId: number | null = null,
): CanvasScene {
  const analysis = analysisOf(store)
  const heap = store.heapAt(k)
  const chip = chipTextAt(heap, { ...analysis.trees, linkClasses: analysis.linkClasses, graphClasses: analysis.graphClasses })
  const shapeCtx: ShapeContext = { heap, nodeClasses: analysis.linkClasses, listHandleClasses: analysis.listHandleClasses, ...analysis.trees }
  const stack = store.stackAt(k)
  const selected = selectedFrameOf(stack, selectedId)
  // The Frame whose Labels are drawn: the Selected Frame, or the one previewed in its place.
  const labelFrame = previewedFrameOf(stack, selected, previewId) ?? selected
  const moduleFrame = moduleFrameOf(stack)
  const reached = reachableOwners(heap, stack)

  // First pass: which Cards are drawn and how (their bodies need the Index Labels of the array rows below).
  const pending: Omit<CardScene, 'body'>[] = []
  // The View each Card is drawn in at this Step, when it differs from its chosen View: an added View that does not hold here is
  // drawn raw (ticket 43). Not set for a Card drawn as its chosen View.
  const drawnAs = new Map<string, ViewId>()
  const roots = new Map<string, readonly number[]>()
  const members = new Map<string, readonly number[]>()
  const hidden: { key: string; title: string }[] = []
  for (const info of analysis.structures) {
    if (info.appearsAt > k) continue
    const { present, roots: rootIds } = presentRoots(info.members, heap)
    const rootSet = new Set(rootIds)
    // The Selected Frame's names for it, skipping `self` and `cls` (ticket 30); with none left, the key variable.
    const names = selected
      ? Object.entries(selected.locals)
          .filter(([name, v]) => !KEY_SKIPPED.has(name) && v.k === 'ref' && rootSet.has(v.id))
          .map(([name]) => name)
      : []
    // With none, where a Selected Frame container holds it (`tasks[0]`, ticket 71), so a Card is never titled after a variable
    // that does not hold it yet; then a global variable on a root (ticket 81, D108: `original` inside merge_sort, not the key
    // variable `result` from to_list), then where a global container holds it, as Python resolves names (D77); else the key
    // variable.
    const globals = moduleFrame && moduleFrame !== selected
      ? Object.entries(moduleFrame.locals)
          .filter(([name, v]) => !KEY_SKIPPED.has(name) && v.k === 'ref' && rootSet.has(v.id))
          .map(([name]) => name)
      : []
    const title =
      names.length > 0
        ? names.join(' = ')
        : (heldAt(selected, rootSet, heap, chip) ?? (globals.length > 0 ? globals.join(' = ') : null) ?? heldAt(moduleFrame, rootSet, heap, chip) ?? info.keyVar)
    const pref = prefs[info.key] ?? {}
    if (pref.hidden) {
      hidden.push({ key: info.key, title })
      continue
    }
    const view =
      pref.view !== undefined && (info.candidates.some((c) => c.view === pref.view) || info.added.includes(pref.view))
        ? pref.view
        : info.candidates[0].view
    // An added View that does not hold at every Step (ticket 43, D74) warns on its Card, and is drawn raw at the Steps it does
    // not hold. Its size is the largest of its View and the raw value, so it is the same at every Step.
    const partial = info.partial.includes(view)
    if (partial && !addedHoldsAt(view, present, rootIds, heap, shapeCtx)) drawnAs.set(info.key, 'raw')
    pending.push({
      key: info.key,
      index: info.index,
      appearsAt: info.appearsAt,
      title,
      view,
      highlight: hovered !== null && present.includes(hovered) ? hovered : null,
      views: info.candidates.map((c) => ({ view: c.view, label: VIEW_LABEL[c.view] })),
      added: info.added.map((added) => ({ view: added, label: VIEW_LABEL[added] })),
      greyed: !present.some((id) => reached.has(id)),
      warnings: partial ? [...info.warnings, `"${VIEW_LABEL[view]}" does not fit this Structure at every Step: those Steps show the raw value.`] : info.warnings,
      pinned: pref.pinned === true,
      changes: changesAround(structureChanges(store).get(info.key) ?? [], k),
      ...sizeOf(partial ? maxSize(info.size[view], info.size.raw) : info.size[view]),
    })
    roots.set(info.key, rootIds)
    members.set(info.key, present)
  }

  // Indexed strings (ticket 13): one array Card per string variable, drawn while a run of it is current or after it has
  // left the stack (greyed, with the text it last held).
  const strings = new Map<string, { run: StringRun; present: boolean }>()
  for (const structure of stringStructuresOf(store)) {
    const state = stringStateAt(structure, k)
    if (state === null) continue
    const pref = prefs[structure.key] ?? {}
    if (pref.hidden) {
      hidden.push({ key: structure.key, title: structure.keyVar })
      continue
    }
    strings.set(structure.key, { run: shownRun(structure, state.run, labelFrame), present: state.present })
    pending.push({
      key: structure.key,
      index: structure.index,
      appearsAt: structure.runs[0].from,
      title: structure.keyVar,
      view: 'array',
      highlight: null,
      views: [{ view: 'array', label: VIEW_LABEL.array }],
      added: [],
      greyed: !state.present,
      warnings: [],
      pinned: pref.pinned === true,
      changes: changesAround(structureChanges(store).get(structure.key) ?? [], k),
      ...sizeOf(structure.size),
    })
  }
  const stringOf = new Map(stringStructuresOf(store).map((s) => [s.key, s]))

  // Ticket 22: a set, queue or stack of int pairs is drawn as the visited overlay on a grid Card that holds all its pairs
  // (analysis.ts), unless its View is chosen otherwise. Overlaid, it has no Card: the control under the grid offers the
  // overlay and its own View. Not overlaid, its Card offers the overlay among its Views.
  const pendingByKey = new Map(pending.map((card) => [card.key, card]))
  const overlays: OverlayControl[] = []
  const overlayCells = new Map<string, GridOverlay[]>()
  const option = { view: 'overlay' as const, label: VIEW_LABEL.overlay }
  for (const info of analysis.structures) {
    const target = info.overlayOn === undefined ? undefined : pendingByKey.get(info.overlayOn)
    const own = pendingByKey.get(info.key)
    if (!target || target.view !== 'grid' || !own) continue
    const pref = prefs[info.key] ?? {}
    const index = pending.indexOf(own)
    if (pref.view !== undefined && pref.view !== 'overlay') {
      pending[index] = { ...own, views: [...own.views, option] }
      continue
    }
    pending.splice(index, 1)
    const natural = info.candidates[0].view
    overlays.push({
      key: info.key,
      title: own.title,
      onto: target.key,
      view: 'overlay',
      views: [option, { view: natural, label: VIEW_LABEL[natural] }],
    })
    // Visited cells (a set) are shaded; a queue's or stack's cells are numbered in their order.
    const kind = natural === 'set' ? 'visited' : 'queued'
    const cells = overlayCells.get(target.key) ?? []
    for (const id of presentRoots(info.members, heap).present) {
      ;(pairItemsOf(heap.get(id)!) ?? []).forEach(([row, col], i) => cells.push({ row, col, kind, order: i + 1, key: info.key }))
    }
    overlayCells.set(target.key, cells)
  }

  // The lists drawn in the array View at this Step, with their items: the rows that Labels and highlights attach to.
  const rows = new Map<RowId, readonly Value[]>()
  const slides = new Map<number, Slide>()
  const stringKeys = new Map<string, string>()
  for (const card of pending) {
    const drawn = drawnAs.get(card.key) ?? card.view
    if (drawn !== 'array' && drawn !== 'heap') continue
    const string = strings.get(card.key)
    if (string) {
      rows.set(card.key, stringItems(string.run))
      const structure = stringOf.get(card.key)!
      if (string.present) stringKeys.set(stringRefKey(structure.func, structure.keyVar), card.key)
      continue
    }
    for (const id of roots.get(card.key)!) {
      const obj = heap.get(id)!
      if (obj.t === 'list') {
        rows.set(id, obj.items)
        slides.set(id, slideOf(store, k, id, obj.items))
      }
    }
  }
  const marks = arrayMarks(store, k, labelFrame, rows, stringKeys)

  // The grids drawn at this Step, by root id (ticket 21), and their Labels, highlights and writes.
  const grids = new Map<number, GridMatrix>()
  for (const card of pending) {
    if ((drawnAs.get(card.key) ?? card.view) !== 'grid') continue
    const ids = roots.get(card.key)!
    const matrix = gridMatrixAt(ids, heap)
    if (matrix !== null) grids.set(ids[0], matrix)
  }
  const gridMarks = gridMarksAt(store, k, labelFrame, grids)

  const infoOf = new Map(analysis.structures.map((info) => [info.key, info] as const))
  const lines = labelLinesOf(store.trace.hints)
  const bindings = indexBindingsOf(store.trace.hints)
  // Ticket 64: the vertices a graph draws as visited or queued at this Step, from the Structures that overlay it. Each keeps its
  // own Card, drawn as its natural View (a View chosen by the user is not an overlay), and marks its graph only while the graph
  // is drawn as one.
  const graphMarksOf = new Map<string, { visited: Set<string>; queued: Set<string> }>()
  for (const info of analysis.structures) {
    if (info.graphOn === undefined) continue
    const own = pendingByKey.get(info.key)
    const ids = roots.get(info.key)
    const target = pendingByKey.get(info.graphOn)
    const plan = infoOf.get(info.graphOn)?.graph
    if (!own || !ids || !target || !plan || own.view !== info.candidates[0].view) continue
    if ((drawnAs.get(info.graphOn) ?? target.view) !== 'graph') continue
    const marks = graphMarksOf.get(info.graphOn) ?? { visited: new Set<string>(), queued: new Set<string>() }
    const into = info.candidates[0].view === 'queue' ? marks.queued : marks.visited
    for (const id of ids) {
      const obj = heap.get(id)
      if (obj === undefined) continue
      for (const member of memberIdsOf(obj, plan.kind, heap) ?? []) if (member !== null) into.add(member)
    }
    graphMarksOf.set(info.graphOn, marks)
  }
  const forLoops = store.trace.hints.forLoops ?? []
  const graphLabelled: string[] = []
  const cards: CardScene[] = pending.map((card) => {
    const string = strings.get(card.key)
    if (string) return { ...card, body: stringBodyAt(card.key, string.run, k, marks.rows, lines) }
    const drawn = drawnAs.get(card.key) ?? card.view
    if (drawn === 'grid') {
      const rootId = roots.get(card.key)![0]
      const body = gridBodyAt(grids.get(rootId), gridMarks.marks.get(rootId), overlayCells.get(card.key) ?? [], heap, chip)
      return { ...card, body }
    }
    if (drawn === 'graph') {
      const info = infoOf.get(card.key)
      const plan = info?.graph
      if (info === undefined || plan === undefined) return { ...card, body: { kind: 'graph', width: 0, height: 0, vertices: [], edges: [] } }
      const before = graphBeforeAt(store, k, info.members, plan.kind)
      const drawn = graphBodyAt(
        plan,
        roots.get(card.key)!,
        members.get(card.key)!,
        heap,
        analysis.trees,
        labelFrame,
        moduleFrame,
        bindings,
        before,
        store.trace.hints,
        graphMarksOf.get(card.key) ?? NO_GRAPH_MARKS,
        selected,
        forLoops,
      )
      graphLabelled.push(...drawn.labelled)
      return { ...card, body: drawn.body }
    }
    const room = infoOf.get(card.key)?.room ?? NO_STRUCTURE_ROOM
    return {
      ...card,
      body: bodyAt(drawn, members.get(card.key)!, roots.get(card.key)!, heap, marks.rows, labelFrame, shapeCtx, k, slides, chip, room, lines),
    }
  })
  // A drawn indexed string's variable is shown in its Card, so it counts as labelled (ticket 13). So does a graph
  // vertex's index name (ticket 52).
  const labelled = new Set([...marks.labelled, ...gridMarks.labelled, ...graphLabelled])
  for (const card of cards) {
    const structure = stringOf.get(card.key)
    if (structure && strings.get(card.key)?.present && holdsString(labelFrame, structure.func, structure.keyVar)) labelled.add(structure.keyVar)
  }
  return { cards: orderCards(cards), hidden, labelled: [...labelled].sort(), overlays, notes: analysis.magicNotes }
}

// Whether the Selected Frame itself holds a string in `name` (ticket 13): an outer Frame of the same function may hold
// one that the Selected Frame does not.
function holdsString(selected: Frame | undefined, func: string, name: string): boolean {
  const value = selected?.locals[name]
  return selected?.func === func && value?.k === 'prim' && typeof value.v === 'string'
}

// The body of an indexed string's Card: one array row of characters (ticket 13).
function stringBodyAt(key: string, run: StringRun, k: number, marks: ReadonlyMap<RowId, RowMarks>, lines: number): ArrayBody {
  const row = marks.get(key) ?? NO_ROW_MARKS
  const count = Array.from(run.text).length
  return {
    kind: 'array',
    rows: [
      {
        id: key,
        cells: stringCells(run),
        chipIds: Array.from({ length: count }, () => null),
        count,
        labels: row.labels,
        bands: row.bands,
        reads: row.reads,
        writes: row.writes,
        step: k,
        previous: k > 0 ? k - 1 : null,
        // A string is rebound, not rearranged, so its cells keep their positions (ticket 20).
        from: Array.from({ length: count }, (_, j) => j),
        sorted: [],
        lines,
      },
    ],
  }
}
