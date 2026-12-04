// TraceStore: the full heap and the Frames at any Step, rebuilt from a snapshot every 100 Steps plus deltas
// (DESIGN.md sections 3 and 4, D5, D54; ticket 08). Pure: it reads a Trace and never runs user code.
//
// A ref to a Heap object that was never delivered is representable: heapAt(k) simply lacks that id, and the UI
// shows it as "not recorded" (the per-Step heap cap, DESIGN.md section 9).
import type { Frame, HeapObj, Step, Trace } from './types'

export const SNAPSHOT_EVERY = 100

interface State {
  readonly heap: ReadonlyMap<number, HeapObj>
  readonly frames: ReadonlyMap<number, Frame>
}

function applyDeltas(heap: Map<number, HeapObj>, frames: Map<number, Frame>, step: Step): void {
  for (const [key, obj] of Object.entries(step.heapDelta)) heap.set(Number(key), obj)
  for (const [key, frame] of Object.entries(step.frameDelta)) frames.set(Number(key), frame)
}

export class TraceStore {
  readonly trace: Trace
  readonly length: number
  // True when some Step has a Frame for user code other than <module>: a user-defined function ran (ticket 10).
  readonly userFunctionCalled: boolean
  // snapshots[j] is the full state after Step j * SNAPSHOT_EVERY.
  private readonly snapshots: State[] = []
  // stdoutEnds[k] is the length of the stdout text shown after Step k (stdout up to and including Step k).
  private readonly stdoutEnds: number[] = []
  private readonly stdoutText: string
  private last: { index: number; state: State } | null = null

  constructor(trace: Trace) {
    this.trace = trace
    this.length = trace.steps.length
    const heap = new Map<number, HeapObj>()
    const frames = new Map<number, Frame>()
    let text = ''
    let called = false
    trace.steps.forEach((step, k) => {
      applyDeltas(heap, frames, step)
      if (!called) called = Object.values(step.frameDelta).some((frame) => frame.func !== '<module>')
      text += step.stdoutDelta ?? ''
      this.stdoutEnds.push(text.length)
      if (k % SNAPSHOT_EVERY === 0) this.snapshots.push({ heap: new Map(heap), frames: new Map(frames) })
    })
    this.stdoutText = text
    this.userFunctionCalled = called
  }

  step(k: number): Step {
    return this.trace.steps[this.checkIndex(k)]
  }

  // The Heap objects alive at Step k, by id. Callers must not mutate the map.
  heapAt(k: number): ReadonlyMap<number, HeapObj> {
    return this.stateAt(k).heap
  }

  // The Frames on the stack at Step k, outermost first (the `stack` ids of the Step, resolved to full Frames).
  stackAt(k: number): Frame[] {
    const { frames } = this.stateAt(k)
    return this.trace.steps[k].stack.map((id) => {
      const frame = frames.get(id)
      if (!frame) throw new Error(`Frame ${id} on the stack at Step ${k} was never delivered by a frameDelta`)
      return frame
    })
  }

  // The stdout shown at Step k: every stdoutDelta up to and including Step k (the tracer's truncation marker included).
  stdoutAt(k: number): string {
    return this.stdoutText.slice(0, this.stdoutEnds[this.checkIndex(k)])
  }

  private checkIndex(k: number): number {
    if (!Number.isInteger(k) || k < 0 || k >= this.length) {
      throw new RangeError(`Step ${k} is outside the Trace (it has ${this.length} Steps)`)
    }
    return k
  }

  private stateAt(k: number): State {
    this.checkIndex(k)
    if (this.last?.index === k) return this.last.state
    const base = Math.floor(k / SNAPSHOT_EVERY)
    const snapshot = this.snapshots[base]
    const heap = new Map(snapshot.heap)
    const frames = new Map(snapshot.frames)
    for (let i = base * SNAPSHOT_EVERY + 1; i <= k; i++) applyDeltas(heap, frames, this.trace.steps[i])
    const state = { heap, frames }
    this.last = { index: k, state }
    return state
  }
}
