// The room each Structure's drawing reserves for its tags over the whole Trace (ticket 60, D83; D26: Cards never resize
// while scrubbing). Pure, and worked out once per Trace with the analysis (ADR-0001), never per Step.
//
// Labels follow the Selected Frame (D27), which can be any Frame on the stack, so a node's tags at a Step are counted in
// every Frame of that Step and the largest stack is kept. A variable on a tree's handle labels every node the handle holds,
// as the tree View draws it (cards.ts), so trees count those too; linked lists and graphs count only variables on a node.
// A list handle's `.attr` tags on its nodes count too, in every Frame (ticket 77), and its caption keeps room over the chain.
import type { Frame, HeapObj, Step } from '../trace/types'
import { extraLinkCount, handleTagsOf, isListHandle, NO_LINKED_ROOM, type LinkedContext, type LinkedRoom } from './linkedList'
import { maxRoom, NO_ROOM, roomOf, tagWidth, type LabelRoom } from './tags'
import { edgeLabelOf, nodeSlotsOf, NO_TREE_ROOM, type Instance, type TreeContext, type TreeFacts, type TreeRoom } from './tree'

export interface StructureRoom {
  readonly linked: LinkedRoom
  readonly tree: TreeRoom
  // The tags on a node graph's vertices (ticket 52).
  readonly graph: LabelRoom
}

export const NO_STRUCTURE_ROOM: StructureRoom = { linked: NO_LINKED_ROOM, tree: NO_TREE_ROOM, graph: NO_ROOM }

interface Working {
  direct: LabelRoom
  held: LabelRoom
  fan: number
  edgeLabel: number
  // Whether a list handle is a member at some Step (ticket 77): the chain keeps room for its caption.
  caption: boolean
}

// The Trace-wide facts the room needs: the tree facts, and the list node and list handle classes (ticket 77).
export interface RoomFacts extends TreeFacts {
  readonly nodeClasses: ReadonlySet<string>
  readonly listHandleClasses: ReadonlySet<string>
}

// The room of every Structure, by Structure index.
export function roomsOf(steps: readonly Step[], structureOf: ReadonlyMap<number, number>, count: number, facts: RoomFacts): StructureRoom[] {
  const work: Working[] = Array.from({ length: count }, () => ({ direct: NO_ROOM, held: NO_ROOM, fan: 0, edgeLabel: 0, caption: false }))
  const heap = new Map<number, HeapObj>()
  const frames = new Map<number, Frame>()
  const ctx: TreeContext = { heap, classes: facts.classes, handleClasses: facts.handleClasses }
  const listCtx: LinkedContext = { heap, nodeClasses: facts.nodeClasses, listHandleClasses: facts.listHandleClasses }
  // The list handles seen so far (ticket 77). Their tags depend on the nodes they refer to, which change without the handle
  // changing, so every handle seen is looked at again at each Step.
  const handleIds = new Set<number>()
  // Frames already counted whose names hold no handle: a Frame object is replaced when its locals change, and without a
  // handle its tags do not depend on the Heap, so counting it again would change nothing.
  const settled = new WeakSet<Frame>()
  for (const step of steps) {
    for (const [key, obj] of Object.entries(step.heapDelta)) heap.set(Number(key), obj)
    for (const [key, frame] of Object.entries(step.frameDelta)) frames.set(Number(key), frame)
    // What a Heap object itself needs (it changes only when the object does): its extra arrows, its edge labels, and whether
    // it is a list handle.
    for (const [key, obj] of Object.entries(step.heapDelta)) {
      const s = structureOf.get(Number(key))
      if (s === undefined) continue
      const w = work[s]
      w.fan = Math.max(w.fan, extraLinkCount(obj, heap))
      if (obj.t === 'dict') for (const [k] of obj.entries) w.edgeLabel = Math.max(w.edgeLabel, tagWidth(edgeLabelOf(k)))
      if (isListHandle(obj, listCtx)) {
        handleIds.add(Number(key))
        w.caption = true
      } else {
        handleIds.delete(Number(key))
      }
    }
    // The tags of the list handles at this Step (ticket 77), on the nodes of their Structures. They are drawn whichever Frame
    // is Selected, so they count in every Frame, and on their own below.
    const listHandles: Instance[] = []
    for (const id of handleIds) {
      const obj = heap.get(id)
      if (obj === undefined || !isListHandle(obj, listCtx)) {
        handleIds.delete(id)
        continue
      }
      listHandles.push(obj)
    }
    const tagged = new Map([...handleTagsOf(listHandles, listCtx)].filter(([at]) => structureOf.has(at)))
    for (const id of step.stack) {
      const frame = frames.get(id)
      if (frame === undefined || (settled.has(frame) && tagged.size === 0)) continue
      let handles = false
      const direct = new Map<number, string[]>()
      const held = new Map<number, string[]>()
      const add = (to: Map<number, string[]>, at: number, name: string) => to.set(at, [...(to.get(at) ?? []), name])
      for (const [at, names] of tagged) for (const name of names) add(direct, at, name)
      for (const [name, value] of Object.entries(frame.locals)) {
        if (value.k !== 'ref') continue
        const obj = heap.get(value.id)
        if (obj === undefined || !structureOf.has(value.id)) continue
        add(direct, value.id, name)
        add(held, value.id, name)
        // A handle labels the nodes it holds.
        if (obj.t !== 'instance' || nodeSlotsOf(obj, ctx) !== null) continue
        handles = true
        for (const attr of Object.values(obj.attrs)) {
          if (attr.k !== 'ref' || attr.id === value.id) continue
          const target = heap.get(attr.id)
          if (target !== undefined && nodeSlotsOf(target, ctx) !== null) add(held, attr.id, name)
        }
      }
      for (const [at, names] of direct) {
        const w = work[structureOf.get(at)!]
        w.direct = maxRoom(w.direct, roomOf(names))
      }
      for (const [at, names] of held) {
        const w = work[structureOf.get(at)!]
        w.held = maxRoom(w.held, roomOf(names))
      }
      if (!handles && tagged.size === 0) settled.add(frame)
    }
    // The handle tags count even when no Frame holds their nodes.
    for (const [at, names] of tagged) {
      const w = work[structureOf.get(at)!]
      w.direct = maxRoom(w.direct, roomOf(names))
    }
  }
  return work.map((w) => ({
    linked: { labels: w.direct, fan: w.fan, caption: w.caption },
    tree: { labels: w.held, edgeLabel: w.edgeLabel },
    graph: w.direct,
  }))
}
