// Messages between the main thread (controller.ts) and the Python worker (worker.ts). Typed both ways.
// The finished Trace travels as one JSON string (worker: json.dumps; controller: JSON.parse), so the
// structured clone does not walk up to 20 MB of objects (ticket 07).

// Python field names of tracer Limits (tracer/algoviz_tracer/limits.py). Only overrides are sent.
export const LIMIT_KEYS = [
  'max_lines',
  'max_chars',
  'max_steps',
  'max_items',
  'max_heap_objects_per_step',
  'max_string',
  'max_trace_bytes',
  'recursion_limit',
  'max_stdout_bytes',
] as const

export type LimitKey = (typeof LIMIT_KEYS)[number]
export type LimitOverrides = Partial<Record<LimitKey, number>>

// Pyodide load stages, reported in order. 'ready' means the tracer is importable.
export type LoadStage = 'loading-pyodide' | 'loading-tracer'

export type WorkerRequest = { type: 'run'; code: string; limits?: LimitOverrides }

export type WorkerResponse =
  | { type: 'stage'; stage: LoadStage }
  | { type: 'ready' }
  | { type: 'failed'; message: string }          // Pyodide or the tracer could not be loaded
  | { type: 'progress'; steps: number }          // Steps committed so far, every 1,000 Steps
  | { type: 'done'; traceJson: string }          // the finished Trace, as JSON text
  | { type: 'error'; message: string }           // an internal error while running (the run is lost)
