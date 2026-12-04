import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Trace } from '../trace/types'
import { PythonRunner, type RunnerStatus, statusLabel } from './controller'
import type { WorkerRequest, WorkerResponse } from './protocol'

// A stand-in for the Worker: the test decides what it says and when it fails.
class FakeWorker {
  static instances: FakeWorker[] = []
  posted: WorkerRequest[] = []
  terminated = false
  onmessage: ((event: { data: WorkerResponse }) => void) | null = null
  onerror: ((event: { message: string }) => void) | null = null

  constructor() {
    FakeWorker.instances.push(this)
  }

  postMessage(message: WorkerRequest): void {
    this.posted.push(message)
  }

  terminate(): void {
    this.terminated = true
  }

  say(data: WorkerResponse): void {
    this.onmessage?.({ data })
  }

  fail(message: string): void {
    this.onerror?.({ message })
  }
}

const TRACE = { code: 'x = 1', steps: [], status: 'ok', hints: {} } as unknown as Trace
const TRACE_JSON = JSON.stringify(TRACE)

function newRunner(timeoutMs = 5000) {
  const createWorker = () => new FakeWorker() as unknown as Worker
  return new PythonRunner({ timeoutMs, createWorker })
}

const lastWorker = () => FakeWorker.instances[FakeWorker.instances.length - 1]!

// Starts a runner whose worker has finished loading.
function readyRunner(timeoutMs?: number) {
  const runner = newRunner(timeoutMs)
  lastWorker().say({ type: 'stage', stage: 'loading-pyodide' })
  lastWorker().say({ type: 'stage', stage: 'loading-tracer' })
  lastWorker().say({ type: 'ready' })
  return runner
}

describe('PythonRunner', () => {
  beforeEach(() => {
    FakeWorker.instances = []
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('reports the loading stages, then ready', () => {
    const runner = newRunner()
    const phases: string[] = []
    runner.subscribe((status: RunnerStatus) => phases.push(status.phase))
    lastWorker().say({ type: 'stage', stage: 'loading-pyodide' })
    lastWorker().say({ type: 'stage', stage: 'loading-tracer' })
    lastWorker().say({ type: 'ready' })
    expect(phases).toEqual(['loading-pyodide', 'loading-pyodide', 'loading-tracer', 'ready'])
  })

  it('holds a run until the worker is ready and starts the watchdog only when the run is posted', async () => {
    const runner = newRunner(5000)
    const outcome = runner.run('x = 1')
    vi.advanceTimersByTime(60_000) // still loading: no watchdog running
    expect(lastWorker().posted).toEqual([])
    lastWorker().say({ type: 'ready' })
    expect(lastWorker().posted).toEqual([{ type: 'run', code: 'x = 1', limits: undefined }])
    vi.advanceTimersByTime(4999)
    expect(lastWorker().terminated).toBe(false)
    vi.advanceTimersByTime(1)
    expect(await outcome).toEqual({ kind: 'timeout' })
  })

  it('resolves with the parsed Trace and returns to ready, reporting Steps while running', async () => {
    const runner = readyRunner()
    const outcome = runner.run('x = 1', { max_steps: 50 })
    expect(lastWorker().posted).toEqual([{ type: 'run', code: 'x = 1', limits: { max_steps: 50 } }])
    lastWorker().say({ type: 'progress', steps: 1000 })
    expect(runner.getStatus()).toEqual({ phase: 'running', steps: 1000, message: undefined })
    lastWorker().say({ type: 'done', traceJson: TRACE_JSON })
    expect(await outcome).toEqual({ kind: 'trace', trace: TRACE })
    expect(runner.getStatus().phase).toBe('ready')
  })

  it('on timeout terminates the worker, reports timeout and starts a fresh one in the background', async () => {
    const runner = readyRunner(5000)
    const first = lastWorker()
    const outcome = runner.run('sum(range(10**12))')
    vi.advanceTimersByTime(5000)
    expect(await outcome).toEqual({ kind: 'timeout' })
    expect(first.terminated).toBe(true)
    expect(FakeWorker.instances).toHaveLength(2)
    expect(runner.getStatus().phase).toBe('restarting')
    lastWorker().say({ type: 'ready' })
    expect(runner.getStatus().phase).toBe('ready')
  })

  it('a run that finishes just before the watchdog is not reported as a timeout', async () => {
    const runner = readyRunner(5000)
    const worker = lastWorker()
    const outcome = runner.run('x = 1')
    vi.advanceTimersByTime(4000)
    worker.say({ type: 'done', traceJson: TRACE_JSON })
    vi.advanceTimersByTime(10_000)
    expect(await outcome).toEqual({ kind: 'trace', trace: TRACE })
    expect(worker.terminated).toBe(false)
    expect(FakeWorker.instances).toHaveLength(1)
  })

  it('rejects a second run while one is in flight', async () => {
    const runner = readyRunner()
    const first = runner.run('x = 1')
    await expect(runner.run('x = 2')).rejects.toThrow(/already in progress/)
    lastWorker().say({ type: 'done', traceJson: TRACE_JSON })
    await expect(first).resolves.toEqual({ kind: 'trace', trace: TRACE })
  })

  it('a worker crash resolves crash, restarts the worker and does not wait for the watchdog', async () => {
    const runner = readyRunner()
    const first = lastWorker()
    const outcome = runner.run('def f(): f()\nf()')
    first.fail('Maximum call stack size exceeded')
    expect(await outcome).toEqual({ kind: 'crash', message: 'Maximum call stack size exceeded' })
    expect(first.terminated).toBe(true)
    expect(runner.getStatus().phase).toBe('restarting')
    expect(FakeWorker.instances).toHaveLength(2)
  })

  it('a failed load is reported, and the next run tries loading again', async () => {
    const runner = newRunner()
    const first = lastWorker()
    const queued = runner.run('x = 1')
    first.say({ type: 'failed', message: 'Failed to fetch pyodide.mjs' })
    expect(await queued).toEqual({ kind: 'crash', message: 'Python failed to load: Failed to fetch pyodide.mjs' })
    expect(runner.getStatus()).toMatchObject({ phase: 'failed', message: 'Failed to fetch pyodide.mjs' })
    const retry = runner.run('x = 1')
    expect(FakeWorker.instances).toHaveLength(2)
    expect(runner.getStatus().phase).toBe('restarting')
    lastWorker().say({ type: 'ready' })
    lastWorker().say({ type: 'done', traceJson: TRACE_JSON })
    expect(await retry).toEqual({ kind: 'trace', trace: TRACE })
  })

  it('a Trace that cannot be parsed is a crash', async () => {
    const runner = readyRunner()
    const outcome = runner.run('x = 1')
    lastWorker().say({ type: 'done', traceJson: '{not json' })
    expect((await outcome).kind).toBe('crash')
    expect(runner.getStatus().phase).toBe('restarting')
  })
})

describe('statusLabel', () => {
  it('gives the text the page shows for each phase', () => {
    expect(statusLabel({ phase: 'loading-pyodide', steps: 0 })).toBe('Loading Python…')
    expect(statusLabel({ phase: 'ready', steps: 0 })).toBe('Ready')
    expect(statusLabel({ phase: 'running', steps: 20000 })).toBe('Running… 20,000 Steps')
    expect(statusLabel({ phase: 'restarting', steps: 0 })).toBe('Restarting Python…')
  })
})
